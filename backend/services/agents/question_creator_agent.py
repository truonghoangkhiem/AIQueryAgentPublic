from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node, extract_pdf_content_from_initial_message
import prompts

async def question_creator_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60)
    print("📝 QUESTION CREATOR AGENT - Starting...")
    print("="*60)
    
    messages = state['messages']
    extractor_message = next((msg for msg in messages if msg.name == "Extractor"), None)
    analysis_message = next((msg for msg in reversed(messages) if msg.name == "QuestionAnalysis"), None)

    pdf_content = state.get('pdf_content') or extract_pdf_content_from_initial_message(messages)
    
    if pdf_content:
        print(f"📄 PDF content available: {len(pdf_content)} characters")
    else:
        print("⚠️ No PDF content found")

    if extractor_message:
        extractor_content = str(extractor_message.content)
        analysis_feedback = str(analysis_message.content) if analysis_message else None

        print(f"📋 Using extracted requirements:\n{extractor_content}")
        print("-" * 80)
        
        if analysis_feedback:
            print(f"🔄 Analysis feedback:\n{analysis_feedback}")
            print("-" * 80)
        else:
            print("🆕 Creating new questions (no feedback)")

        dynamic_prompt_content = prompts.create_question_creator_agent_prompt(
             extractor_content=extractor_content,
            analysis_feedback=analysis_feedback,
            pdf_content_for_generation=pdf_content
        )
        agent_input_messages = [HumanMessage(content=dynamic_prompt_content)]

    elif 'extracted_keywords' in state and state['extracted_keywords']:
        # Handle case where we skipped extractor but have extracted data
        extracted_data = state['extracted_keywords']
        analysis_feedback = str(analysis_message.content) if analysis_message else None
        
        print(f"📋 Using pre-extracted data from state:")
        for key, value in extracted_data.items():
            print(f"  {key}: {value}")
        print("-" * 80)
        
        if analysis_feedback:
            print(f"🔄 Analysis feedback:\n{analysis_feedback}")
            print("-" * 80)
        else:
            print("🆕 Creating new questions (no feedback)")

        # Convert extracted_data dict to formatted string like extractor would produce
        extractor_content = "Based on the provided requirements and content analysis:\n\n"
        for key, value in extracted_data.items():
            extractor_content += f"{key}: {value}\n"
        
        dynamic_prompt_content = prompts.create_question_creator_agent_prompt(
            extractor_content=extractor_content,
            analysis_feedback=analysis_feedback,
            pdf_content_for_generation=pdf_content
        )
        agent_input_messages = [HumanMessage(content=dynamic_prompt_content)]

    else:
        print("❌ Neither Extractor message nor extracted_keywords found for QuestionCreatorAgent.")
        # Create a fallback message using original input
        original_human_message = next((msg for msg in messages if isinstance(msg, HumanMessage) and msg.name is None), None)
        if original_human_message:
            agent_input_messages = [original_human_message]
        else:
            raise ValueError("No valid input found for Question Creator Agent")

    print("🤖 Calling Question Creator Agent...")
    updated_state = {**state, "messages": agent_input_messages}
    result = await run_agent_node(state=updated_state, agent=agent, name="QuestionCreator")

    # Show full generated questions
    if result['messages']:
        content = str(result['messages'][0].content)
        print(f"✅ FULL GENERATED QUESTIONS:\n{content}")
        print("-" * 80)
    
    print("📝 QUESTION CREATOR AGENT - Completed!")
    print("="*60)

    return {
        **result,
        "question_content": result['messages'][0].content,
        "iteration_count": state.get('iteration_count', 0)
    }