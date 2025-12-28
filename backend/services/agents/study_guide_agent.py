# backend/services/agents/study_guide_agent.py
from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node, extract_pdf_content_from_initial_message
from services.config import AI_CONFIG
import slide_review_prompts

async def study_guide_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60); print("📘 STUDY GUIDE AGENT - Starting..."); print("="*60)

    messages = state["messages"]
    pdf_content = state.get("pdf_content") or extract_pdf_content_from_initial_message(messages)
    if not pdf_content:
        raise ValueError("Missing raw VLM extract for Study Guide")

    user_msg = HumanMessage(
        content=f"{slide_review_prompts.STUDY_GUIDE_PROMPT}\n\n[RAW_VLM_EXTRACT]\n{pdf_content}"
    )
    result = await run_agent_node(state={**state, "messages":[user_msg]}, agent=agent, name="StudyGuide")

    print("📘 STUDY GUIDE AGENT - Completed!")
    return result
