# backend/services/agents/risk_report_agent.py
from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node, extract_pdf_content_from_initial_message
import slide_review_prompts

async def risk_report_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60); print("⚠️ RISK REPORT AGENT - Starting..."); print("="*60)

    messages = state["messages"]
    pdf_content = state.get("pdf_content") or extract_pdf_content_from_initial_message(messages)
    if not pdf_content:
        raise ValueError("Missing raw VLM extract for Risk Report")

    # SG có thể chưa có (RR chạy độc lập từ VLM), nhưng nếu có thì truyền vào
    sg_msg = next((m for m in messages if getattr(m,"name",None)=="StudyGuide"), None)
    sg_part = f"\n[SG_JSON]\n{sg_msg.content}" if sg_msg else ""

    user_msg = HumanMessage(content=f"{slide_review_prompts.RISK_REPORT_PROMPT}\n\n[RAW_VLM_EXTRACT]\n{pdf_content}{sg_part}")
    result = await run_agent_node(state={**state, "messages":[user_msg]}, agent=agent, name="RiskReport")

    print("⚠️ RISK REPORT AGENT - Completed!")
    return result
