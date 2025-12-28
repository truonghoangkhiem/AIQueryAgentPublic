# backend/services/agents/flashcards_agent.py
from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node
import json, slide_review_prompts

async def flashcards_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60); print("🃏 FLASHCARDS AGENT - Starting..."); print("="*60)

    # SG phải có trong messages trước đó (từ StudyGuide)
    sg_msg = next((m for m in state["messages"] if getattr(m,"name",None)=="StudyGuide"), None)
    if not sg_msg:
        raise ValueError("Study Guide JSON not found in state messages")

    sg_json = str(sg_msg.content)
    user_msg = HumanMessage(content=f"{slide_review_prompts.FLASHCARDS_PROMPT}\n\n[SG_JSON]\n{sg_json}")
    result = await run_agent_node(state={**state, "messages":[user_msg]}, agent=agent, name="Flashcards")

    print("🃏 FLASHCARDS AGENT - Completed!")
    return result
