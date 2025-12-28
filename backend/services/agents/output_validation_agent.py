"""
Output Validation Agent for checking QuestionCreator results
"""
from langchain_core.messages import AIMessage
from services.agent_state import AgentState

def output_validation_node(state: AgentState) -> AgentState:
    """
    Validation node that checks QuestionCreator output for special phrases
    and creates notification messages with name='Formatter'
    """
    print("\n" + "="*60)
    print("🔍 OUTPUT VALIDATION NODE - Processing creator output...")
    print("="*60)
    
    # Get the last message (should be from QuestionCreator)
    messages = state.get("messages", [])
    if not messages:
        print("❌ No messages found in state")
        return state
    
    last_message = messages[-1]
    creator_content = last_message.content if hasattr(last_message, 'content') else str(last_message)
    
    print(f"📝 Creator content preview: {creator_content[:100]}...")
    
    # Special phrases to check for
    special_phrases = [
        "KHÔNG THỂ XUẤT ĐỦ SỐ CÂU",
        "KHÔNG THỂ TẠO CÂU HỎI"
    ]
    
    # Check if content contains any special phrases
    contains_special_phrase = any(phrase in creator_content for phrase in special_phrases)
    
    if contains_special_phrase:
        print("📢 Found special phrase - Creating notification message")
        
        # Create notification message with name='Formatter' for frontend
        notification_message = AIMessage(
            content=creator_content,
            name="Formatter"
        )
        
        # Add notification message to state
        updated_messages = messages + [notification_message]
        updated_state = state.copy()
        updated_state["messages"] = updated_messages
        updated_state["validation_result"] = "notification"
        
        print(f"✅ Added notification message (total messages: {len(updated_messages)})")
        return updated_state
    else:
        print("✅ No special phrases found - Output is valid")
        updated_state = state.copy()
        updated_state["validation_result"] = "continue"
        return updated_state

def output_validation_router(state: AgentState) -> str:
    """
    Router that determines next step based on validation result
    """
    validation_result = state.get("validation_result", "continue")
    print(f"🔍 ROUTER DEBUG: validation_result = '{validation_result}'")
    
    # Double check: Kiểm tra xem có message nào với name="Formatter" không
    messages = state.get("messages", [])
    has_formatter_message = any(getattr(msg, 'name', None) == "Formatter" for msg in messages)
    print(f"🔍 ROUTER DEBUG: has_formatter_message = {has_formatter_message}")
    
    if validation_result == "notification" or has_formatter_message:
        print("--- 📢 Routing to END (Notification created) ---")
        return "END"
    else:
        print("--- ✅ Routing to QuestionAnalysis (Valid output) ---")
        return "QuestionAnalysis"