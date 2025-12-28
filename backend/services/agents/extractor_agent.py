import json
import re
from typing import cast
from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node
import prompts

def clean_json_response(response_text: str) -> str:
    """Clean and extract JSON from model response."""
    # Remove markdown code blocks
    response_text = re.sub(r'```json\s*', '', response_text)
    response_text = re.sub(r'```\s*$', '', response_text)
    response_text = re.sub(r'```', '', response_text)
    
    # Convert double braces {{}} to single braces {} for proper JSON (fallback)
    response_text = response_text.replace('{{', '{').replace('}}', '}')
    
    # Find JSON object between { and }
    json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
    if json_match:
        return json_match.group(0).strip()
    
    return response_text.strip()

async def extractor_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60)
    print("🔍 EXTRACTOR AGENT - Starting...")
    print("="*60)
    
    messages = state['messages']
    user_message = next((msg for msg in messages if isinstance(msg, HumanMessage)), None)

    if user_message and isinstance(user_message.content, str):
        # CHỈ lấy phần user requirements - không cần escape nữa
        user_requirements = user_message.content.split("Content to generate questions from:")[0]
        print(f"📝 User requirements:\n{user_requirements}")
        print("-" * 80)
        
        dynamic_prompt_content = prompts.create_extractor_agent_prompt(user_requirements)
        agent_input_state = {**state, 'messages': [HumanMessage(content=dynamic_prompt_content)]}
    else:
        print("❌ No user message found")
        return state

    print("🤖 Calling Extractor Agent...")
    result = await run_agent_node(state=agent_input_state, agent=agent, name="Extractor")

    # Parse JSON requirements
    extracted_keywords_data = {}
    try:
        result_content = result['messages'][0].content
        if isinstance(result_content, str):
            # Clean the response to extract JSON
            cleaned_content = clean_json_response(result_content)
            print(f"🧹 Cleaned response: {cleaned_content[:200]}...")
            
            extracted_keywords_data = json.loads(cleaned_content)
            print("✅ Successfully parsed extraction results:")
            print(f"📄 FULL EXTRACTION RESULT:\n{json.dumps(extracted_keywords_data, indent=2, ensure_ascii=False)}")
            print("-" * 80)
    except (json.JSONDecodeError, IndexError) as e:
        print(f"❌ Failed to parse requirements JSON: {e}")
        print(f"🔍 Raw content was: {result_content[:500]}...")
        print(f"🧹 Cleaned content was: {cleaned_content[:500] if 'cleaned_content' in locals() else 'N/A'}...")
        
        # Fallback - try to create basic structure
        extracted_keywords_data = {
            "InstitutionName": "Not Specified",
            "SubjectName": "Not Specified", 
            "ExamDuration": "Not Specified",
            "TotalQuestions": 2,
            "NumMCQ": 0,
            "NumEssayQuestions": 2,
            "NumShortAnswerQuestions": 0,
            "ExamFocusDescription": "Not Specified",
            "ExamType": "Not Specified",
            "TotalMarks": 10,
            "DifficultyLevels": "medium",
            "SpecificTopics": []
        }

    print("🔍 EXTRACTOR AGENT - Completed!")
    print("="*60)

    return {
        **result,
        "iteration_count": state.get('iteration_count', 0),
        "extracted_keywords": extracted_keywords_data
    }