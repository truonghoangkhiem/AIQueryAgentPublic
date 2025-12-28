from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node
import prompts

async def formatter_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60)
    print("📄 FORMATTER AGENT - Starting...")
    print("="*60)
    
    # Kiểm tra nếu đây là notification thay vì questions thực tế
    if state.get('is_notification', False):
        print("📢 Processing notification message for frontend...")
        messages = state['messages']
        creator_message = next((msg for msg in reversed(messages) if msg.name == "QuestionCreator"), None)
        
        if creator_message:
            notification_content = str(creator_message.content)
            print(f"📋 Notification content: {notification_content}")
            
            # Trả về thông báo trực tiếp mà không qua LLM
            from langchain_core.messages import AIMessage
            result_message = AIMessage(content=notification_content, name="Formatter")
            
            print("🎉 FORMATTER AGENT - Completed (notification)!")
            print("="*60)
            
            return {
                "messages": state["messages"] + [result_message],
                "iteration_count": state.get('iteration_count', 0),
                "is_notification": True
            }
    
    messages = state['messages']
    creator_message = next((msg for msg in reversed(messages) if msg.name == "QuestionCreator"), None)
    extractor_message = next((msg for msg in messages if msg.name == "Extractor"), None)

    agent_input_messages = []
    if creator_message and extractor_message:
        creator_content = str(creator_message.content)
        extractor_content = str(extractor_message.content)
        
        print(f"📝 Final questions to format:\n{creator_content}")
        print("-" * 80)
        print(f"📋 Using requirements:\n{extractor_content}")
        print("-" * 80)
        
        dynamic_prompt = prompts.create_formatter_agent_prompt(creator_content, extractor_content)
        agent_input_messages.append(HumanMessage(content=dynamic_prompt))
        
    elif creator_message and 'extracted_keywords' in state and state['extracted_keywords']:
        # Handle case where we skipped extractor but have extracted data
        creator_content = str(creator_message.content)
        extracted_data = state['extracted_keywords']
        
        print(f"📝 Final questions to format:\n{creator_content}")
        print("-" * 80)
        print(f"📋 Using pre-extracted requirements:")
        for key, value in extracted_data.items():
            print(f"  {key}: {value}")
        print("-" * 80)
        
        # Convert extracted_data dict to formatted string like extractor would produce
        extractor_content = "Based on the provided requirements and content analysis:\n\n"
        for key, value in extracted_data.items():
            extractor_content += f"{key}: {value}\n"
        
        dynamic_prompt = prompts.create_formatter_agent_prompt(creator_content, extractor_content)
        agent_input_messages.append(HumanMessage(content=dynamic_prompt))
        
    else:
        print("❌ Creator message not found or neither Extractor message nor extracted_keywords available for FormatterAgent.")
        # Create a fallback message if needed
        if creator_message:
            agent_input_messages.append(HumanMessage(content=f"Please format these questions: {str(creator_message.content)}"))
        else:
            raise ValueError("No valid input found for Formatter Agent")

    print("🤖 Calling Formatter Agent...")
    updated_state = {**state, "messages": agent_input_messages}
    result = await run_agent_node(state=updated_state, agent=agent, name="Formatter")

    # Show full formatted exam
    if result['messages']:
        content = str(result['messages'][0].content)
        print(f"📋 FULL FORMATTED EXAM:\n{content}")
        print("-" * 80)
    
    print("🎉 FORMATTER AGENT - Completed!")
    print("🏁 Question generation process completed!")
    print("="*60)
    
    return {
        **result,
        "iteration_count": state.get('iteration_count', 0)
    }