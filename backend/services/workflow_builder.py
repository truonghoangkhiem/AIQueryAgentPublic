from functools import partial
from langgraph.graph import StateGraph, END, START
from langchain_core.messages import AIMessage
from langchain_openai import ChatOpenAI
from services.agent_state import AgentState
from services.llm_utils import OpenRouterLLM, create_agent_with_prompt
from services.config import AI_CONFIG
from services.agents.extractor_agent import extractor_node
from services.agents.question_creator_agent import question_creator_node
from services.agents.question_analysis_agent import question_analysis_node
from services.agents.formatter_agent import formatter_node
from services.agents.output_validation_agent import output_validation_node, output_validation_router
import prompts

from services.agents.study_guide_agent import study_guide_node
from services.agents.flashcards_agent import flashcards_node
from services.agents.practice_test_agent import practice_test_node
from services.agents.risk_report_agent import risk_report_node

def create_slide_review_workflow(
    api_key: str,
    default_model_name: str,
    site_url: str,
    site_name: str,
    provider: str = "openrouter",
):
    r"""
    Workflow: START -> StudyGuide -> Flashcards -> PracticeTest -> END
                              \-> RiskReport (song song sau SG)
    """
    # 4 LLM instance riêng biệt cho mỗi tác vụ
    sg_agent = OpenRouterLLM(model=AI_CONFIG["DEFAULT_MODEL"], openai_api_key=api_key)
    fc_agent = OpenRouterLLM(model=AI_CONFIG["DEFAULT_MODEL"], openai_api_key=api_key)
    pt_agent = OpenRouterLLM(model=AI_CONFIG["DEFAULT_MODEL"], openai_api_key=api_key)
    rr_agent = OpenRouterLLM(model=AI_CONFIG["ANALYSIS_MODEL"], openai_api_key=api_key)

    # Lập đồ thị state
    graph = StateGraph(AgentState)

    graph.add_node("StudyGuide", partial(study_guide_node, agent=sg_agent))
    graph.add_node("Flashcards", partial(flashcards_node, agent=fc_agent))
    graph.add_node("PracticeTest", partial(practice_test_node, agent=pt_agent))
    graph.add_node("RiskReport", partial(risk_report_node, agent=rr_agent))

    graph.add_edge(START, "StudyGuide")
    graph.add_edge("StudyGuide", "Flashcards")
    graph.add_edge("Flashcards", "PracticeTest")
    graph.add_edge("StudyGuide", "RiskReport")
    graph.add_edge("PracticeTest", END)

    app = graph.compile()
    return app

def create_llm_instances(api_key: str, default_model_name: str, analysis_model_name: str, site_url: str, site_name: str, provider: str):
    """Helper function to create LLM instances - all using OpenRouter now."""
    import os
    
    # OpenRouter for most agents with max tokens
    default_llm = OpenRouterLLM(
        api_key=api_key,
        model_name=default_model_name,
        temperature=AI_CONFIG["DEFAULT_TEMPERATURE"],
        site_url=site_url,
        site_name=site_name,
        max_tokens=AI_CONFIG["DEFAULT_MAX_TOKENS"]
    )

    creator_llm = OpenRouterLLM(
        api_key=api_key,
        model_name=AI_CONFIG.get("CREATOR_MODEL", default_model_name),
        temperature=AI_CONFIG["CREATOR_TEMPERATURE"],
        site_url=site_url,
        site_name=site_name,
        reasoning={
            "effort": "low"
        },
        max_tokens=AI_CONFIG.get("QUESTION_CREATOR_MAX_TOKENS", AI_CONFIG["DEFAULT_MAX_TOKENS"])
    )
    
    # Analysis agent with reasoning and max tokens
    analysis_llm = OpenRouterLLM(
        api_key=api_key,
        model_name=AI_CONFIG.get("ANALYSIS_MODEL", analysis_model_name),
        temperature=AI_CONFIG["ANALYSIS_TEMPERATURE"],
        max_tokens=AI_CONFIG["ANALYSIS_MAX_TOKENS"],
        reasoning={
            "effort": "high"
        }
    )
    
    # Formatter agent with higher token limit
    formatter_llm = OpenRouterLLM(
        api_key=api_key,
        model_name=AI_CONFIG["FORMATTER_MODEL"],
        temperature=AI_CONFIG["FORMATTER_TEMPERATURE"],
        site_url=site_url,
        site_name=site_name,
        reasoning={"effort": "low", "exclude": True},
        max_tokens=AI_CONFIG["FORMATTER_MAX_TOKENS"]
    )

    

    return default_llm, analysis_llm, formatter_llm, creator_llm

async def create_extraction_only_workflow(api_key: str, default_model_name: str, site_url: str, site_name: str, provider: str = "openrouter"):
    """Create workflow for PDF extraction phase only - just Extractor Agent."""
    
    # Create LLM instance for extraction (always OpenRouter now) with max tokens
    extractor_llm = OpenRouterLLM(
        api_key=api_key,
        model_name=default_model_name,
        temperature=AI_CONFIG["EXTRACTOR_TEMPERATURE"],
        site_url=site_url,
        site_name=site_name,
        max_tokens=AI_CONFIG["EXTRACTOR_MAX_TOKENS"]
    )
    
    # Create only extractor agent
    extractor_agent = create_agent_with_prompt(extractor_llm, prompts.EXTRACTOR_AGENT_PROMPT)

    # Build simple extraction workflow
    workflow = StateGraph(AgentState)
    
    # Add only extractor node
    workflow.add_node("Extractor", partial(extractor_node, agent=extractor_agent))
    
    # Simple flow: START -> Extractor -> END
    workflow.add_edge(START, "Extractor")
    workflow.add_edge("Extractor", END)

    return workflow.compile()

def increment_iteration_node(state: AgentState):
    """
    Node chuyên dụng để tăng biến đếm iteration_count.
    Đây là cách làm đúng chuẩn và đáng tin cậy trong LangGraph.
    """
    iteration_count = state.get('iteration_count', 0)
    iteration_count += 1
    print(f"--- ⚙️ State Update: Incremented iteration_count to {iteration_count} ---")
    return {"iteration_count": iteration_count}

async def create_questions_from_extracted_data_workflow(api_key: str, default_model_name: str, analysis_model_name: str, site_url: str, site_name: str, provider: str = "openrouter"):
    """Create workflow for generating questions from extracted data - QuestionCreator, Analysis, Decider, Formatter."""
    
    # Create LLM instances (reuse helper function)
    default_llm, analysis_llm, formatter_llm, creator_llm = create_llm_instances(
        api_key, default_model_name, analysis_model_name, site_url, site_name, provider
    )
    
    # Create agents with new model assignments
    agents = {
        "question_creator": create_agent_with_prompt(creator_llm, prompts.CREATOR_AGENT_PROMPT),
        "question_analysis": create_agent_with_prompt(analysis_llm, prompts.ANALYSIS_AGENT_PROMPT),
        "formatter": create_agent_with_prompt(formatter_llm, prompts.FORMATTER_AGENT_PROMPT)
    }

    # Router function for generation workflow
    def generation_router(state):
        """Router function decides where to go after analysis."""
        analysis_result = state.get('analysis_result', {})
        iteration_count = state.get('iteration_count', 0)
        max_iterations = AI_CONFIG.get("MAX_ITERATIONS", 1)

        # Parse the analysis_result if it's a string
        if isinstance(analysis_result, str):
            try:
                clean_json = analysis_result.replace('```json', '').replace('```', '').strip()
                import json
                analysis_result = json.loads(clean_json)
            except json.JSONDecodeError:
                print("⚠️ Warning: Could not parse analysis result as JSON. Treating as needs_revision.")
                analysis_result = {"overall_status": "needs_revision"}

        overall_status = analysis_result.get('overall_status', 'needs_revision')

        print(f"--- 🚦 Router Decision: Iteration {iteration_count}/{max_iterations}. Decision is '{overall_status}'. ---")

        # If needs_revision AND we have not reached the max number of iterations, loop back.
        if overall_status == "needs_revision" and iteration_count < max_iterations:
            print(f"--- ➡️ Routing to IncrementIteration to continue loop. ---")
            return "IncrementIteration"
        else:
            # If perfect OR we have reached the max number of iterations, go to the formatter.
            if overall_status != "needs_revision":
                print(f"--- ✅ Routing to Formatter (Analysis is PERFECT). ---")
            else:
                print(f"--- ⛔ Routing to Formatter (MAX iterations reached). ---")
            return "Formatter"

    # Build workflow
    workflow = StateGraph(AgentState)

    # Add nodes
    workflow.add_node("QuestionCreator", partial(question_creator_node, agent=agents["question_creator"]))
    workflow.add_node("OutputValidation", output_validation_node)  # <-- Thêm validation node
    workflow.add_node("QuestionAnalysis", partial(question_analysis_node, agent=agents["question_analysis"]))
    workflow.add_node("Formatter", partial(formatter_node, agent=agents["formatter"]))
    workflow.add_node("IncrementIteration", increment_iteration_node)  # <-- Thêm node mới

    # Set up edges
    workflow.add_edge(START, "QuestionCreator")
    
    # QuestionCreator -> OutputValidation node -> router -> QuestionAnalysis hoặc END
    workflow.add_edge("QuestionCreator", "OutputValidation")
    workflow.add_conditional_edges(
        "OutputValidation",
        output_validation_router,
        {
            "QuestionAnalysis": "QuestionAnalysis",  # Nếu validation pass
            "END": END  # Nếu có thông báo - END với message đã được tạo trong node
        }
    )

    # After analysis, the router decides whether to loop or to format
    workflow.add_conditional_edges(
        "QuestionAnalysis",
        generation_router,
        {
            "IncrementIteration": "IncrementIteration",  # <-- Nếu cần lặp, đi đến node tăng biến đếm
            "Formatter": "Formatter"                   # <-- Nếu xong, đi đến Formatter
        }
    )

    # After incrementing, always go back to the creator
    workflow.add_edge("IncrementIteration", "QuestionCreator")

    # The formatter is the final step
    workflow.add_edge("Formatter", END)

    return workflow.compile()

async def create_pdf_extraction_workflow(api_key: str, default_model_name: str, analysis_model_name: str, site_url: str, site_name: str, provider: str = "openrouter"):
    """
    Extract requirements and information from uploaded PDF files.
    This workflow only contains the Extractor Agent for parsing PDF content.
    """
    return await create_extraction_only_workflow(api_key, default_model_name, site_url, site_name, provider)

async def create_question_generation_from_edited_data_workflow(api_key: str, default_model_name: str, analysis_model_name: str, site_url: str, site_name: str, provider: str = "openrouter"):
    """
    Generate questions from user-edited extracted data.
    Contains QuestionCreator, QuestionAnalysis, Decider, and Formatter agents.
    """
    return await create_questions_from_extracted_data_workflow(api_key, default_model_name, analysis_model_name, site_url, site_name, provider)