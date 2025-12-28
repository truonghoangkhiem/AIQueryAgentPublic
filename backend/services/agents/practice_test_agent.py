# backend/services/agents/practice_test_agent.py
from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node
import slide_review_prompts

async def practice_test_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60); print("🧪 PRACTICE TEST AGENT - Starting..."); print("="*60)

    sg_msg = next((m for m in state["messages"] if getattr(m,"name",None)=="StudyGuide"), None)
    if not sg_msg:
        raise ValueError("Study Guide JSON not found")

    user_msg = HumanMessage(content=f"{slide_review_prompts.PRACTICE_TEST_PROMPT}\n\n[SG_JSON]\n{sg_msg.content}")
    result = await run_agent_node(state={**state, "messages":[user_msg]}, agent=agent, name="PracticeTest")

    print("🧪 PRACTICE TEST AGENT - Completed!")
    return result
