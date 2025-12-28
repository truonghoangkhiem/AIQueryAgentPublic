from langchain_core.messages import HumanMessage
from langchain_core.runnables import Runnable
from services.agent_state import AgentState
from services.llm_utils import run_agent_node, extract_pdf_content_from_initial_message
import prompts

async def question_analysis_node(state: AgentState, agent: Runnable):
    print("\n" + "="*60)
    iteration = state.get('iteration_count', 0)
    print(f"🔍 QUESTION ANALYSIS AGENT - Starting... (Iteration {iteration + 1})")
    print("="*60)
    
    messages = state['messages']
    creator_message = next((msg for msg in reversed(messages) if msg.name == "QuestionCreator"), None)
    extractor_message = next((msg for msg in messages if msg.name == "Extractor"), None)
    pdf_content = state.get('pdf_content') or extract_pdf_content_from_initial_message(messages)

    if creator_message and extractor_message:
        creator_content = str(creator_message.content)
        extractor_content = str(extractor_message.content)
        
        print(f"📋 Analyzing questions from Creator:\n{creator_content}")
        print("-" * 80)
        print(f"📋 Against requirements:\n{extractor_content}")
        print("-" * 80)
        
        if pdf_content:
            print(f"📄 PDF content available: {len(pdf_content)} characters")
        
        dynamic_prompt_content = prompts.create_question_analysis_agent_prompt(
            creator_content, extractor_content, pdf_content or ""
        )
        agent_input_messages = [HumanMessage(content=dynamic_prompt_content)]

    elif creator_message and 'extracted_keywords' in state and state['extracted_keywords']:
        # Handle case where we skipped extractor but have extracted data
        creator_content = str(creator_message.content)
        extracted_data = state['extracted_keywords']
        
        print(f"📋 Analyzing questions from Creator:\n{creator_content}")
        print("-" * 80)
        print(f"📋 Against pre-extracted requirements:")
        for key, value in extracted_data.items():
            print(f"  {key}: {value}")
        print("-" * 80)
        
        if pdf_content:
            print(f"📄 PDF content available: {len(pdf_content)} characters")
        
        # Convert extracted_data dict to formatted string like extractor would produce
        extractor_content = "Based on the provided requirements and content analysis:\n\n"
        for key, value in extracted_data.items():
            extractor_content += f"{key}: {value}\n"
        
        dynamic_prompt_content = prompts.create_question_analysis_agent_prompt(
            creator_content, extractor_content, pdf_content or ""
        )
        agent_input_messages = [HumanMessage(content=dynamic_prompt_content)]

    else:
        print("❌ Creator message not found or neither Extractor message nor extracted_keywords available for QuestionAnalysisAgent.")
        # Create a fallback message if needed
        if creator_message:
            agent_input_messages = [HumanMessage(content=f"Please analyze these questions: {str(creator_message.content)}")]
        else:
            raise ValueError("No valid input found for Question Analysis Agent")

    print("🤖 Calling Question Analysis Agent...")
    
    try:
        # If PDF content is too large, truncate it to prevent token overflow
        if pdf_content and len(pdf_content) > 20000:  # Adjust this threshold as needed
            print("⚠️ PDF content too large, truncating to prevent token overflow...")
            pdf_content = pdf_content[:20000] + "\n...(truncated for length)..."
            # Regenerate prompt with truncated content
            dynamic_prompt_content = prompts.create_question_analysis_agent_prompt(
                creator_content, extractor_content, pdf_content
            )
            agent_input_messages = [HumanMessage(content=dynamic_prompt_content)]
        
        updated_state = {**state, "messages": agent_input_messages}
        result = await run_agent_node(state=updated_state, agent=agent, name="QuestionAnalysis")

        # Show full analysis result
        if result.get('messages'):
            content = str(result['messages'][0].content)
            print(f"📊 FULL ANALYSIS RESULT:\n{content}")
            print("-" * 80)
            
            # Try to parse and clean up the result
            try:
                import json
                # Clean up the content if it contains markdown code blocks
                if isinstance(content, str):
                    # Remove markdown code blocks if present
                    clean_content = content.replace('```json', '').replace('```', '').strip()
                    analysis_result = json.loads(clean_content)
                else:
                    analysis_result = content

                if not isinstance(analysis_result, dict) or 'questions' not in analysis_result:
                    raise ValueError("Invalid analysis result format")
                
                # Store the cleaned and validated JSON
                content = json.dumps(analysis_result)
                
            except (json.JSONDecodeError, ValueError) as e:
                print(f"⚠️ Warning: Analysis result not in expected JSON format: {str(e)}")
                # Provide a valid fallback response
                content = json.dumps({
                    "questions": [],
                    "passed_count": 0,
                    "failed_count": 1,
                    "final_decision": "NOT PERFECT",
                    "final_feedback": [f"Error parsing analysis result: {str(e)}"]
                })
        
        print("🔍 QUESTION ANALYSIS AGENT - Completed!")
        print("="*60)

        return {
            **result,
            "analysis_result": content,  # This is now guaranteed to be clean JSON
            "iteration_count": state.get('iteration_count', 0),
            "question_content": state.get('question_content')
        }
        
    except Exception as e:
        print(f"❌ Error in Question Analysis Agent: {str(e)}")
        # Return a structured error response
        return {
            "success": False,
            "error": str(e),
            "messages": [],
            "analysis_result": {
                "questions": [],
                "passed_count": 0,
                "failed_count": 0,
                "final_decision": "NOT PERFECT",
                "final_feedback": [f"Error occurred during analysis: {str(e)}"]
            },
            "iteration_count": state.get('iteration_count', 0),
            "question_content": state.get('question_content')
        }