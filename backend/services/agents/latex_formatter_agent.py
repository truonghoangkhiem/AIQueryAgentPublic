from services.agent_state import AgentState
from langchain_core.messages import HumanMessage, AIMessage
import prompts
import re
import asyncio
import json

def clean_latex_content(latex_content: str) -> str:
    """Clean LaTeX content by removing markdown code block wrappers if present."""
    # Remove markdown code block syntax
    latex_content = re.sub(r'^```latex\s*\n', '', latex_content, flags=re.MULTILINE)
    latex_content = re.sub(r'^```\s*$', '', latex_content, flags=re.MULTILINE)
    latex_content = re.sub(r'```latex', '', latex_content)
    latex_content = re.sub(r'```', '', latex_content)
    
    # Clean up extra whitespace
    latex_content = latex_content.strip()
    
    return latex_content

async def latex_formatter_node(state: AgentState, agent):
    """
    Agent chuyển đổi câu hỏi đã được format từ Formatter Agent thành LaTeX code.
    """
    print("DEBUG: LATEX FORMATTER AGENT - Started")
    
    messages = state['messages']
    
    # Lấy nội dung đã được format từ Formatter Agent
    formatter_message = None
    for msg in reversed(messages):
        if hasattr(msg, 'name') and msg.name == "Formatter":
            formatter_message = msg
            break
    
    if not formatter_message:
        error_message = "No formatted content found from Formatter Agent"
        print(f"ERROR: {error_message}")
        state['messages'].append(AIMessage(content=error_message, name="LaTeXFormatter"))
        return state
    
    formatted_content = formatter_message.content
    
    # Sử dụng hàm create prompt từ file prompts.py
    full_prompt = prompts.create_latex_formatter_agent_prompt(formatted_content)
    
    try:
        # Gọi agent để tạo LaTeX code với retry chống JSONDecodeError/HTTP glitch
        print(f"DEBUG: LATEX FORMATTER AGENT - Sending prompt to LLM (length: {len(full_prompt)} chars)")

        max_retries = 3
        last_err: Exception | None = None
        for attempt in range(1, max_retries + 1):
            try:
                response = await agent.ainvoke({
                    "messages": [HumanMessage(content=full_prompt)]
                })

                latex_content = response.content
                print(f"DEBUG: LATEX FORMATTER AGENT - Successfully generated LaTeX (length: {len(latex_content)} chars)")
                print(f"DEBUG: LATEX FORMATTER AGENT - Response preview: {latex_content[:200]}...")

                # Clean LaTeX content (same as latex_service)
                latex_content = clean_latex_content(latex_content)

                # Thêm message với LaTeX content
                state['messages'].append(AIMessage(content=latex_content, name="LaTeXFormatter"))
                break

            except Exception as e:
                msg = str(e)
                transient = (
                    isinstance(e, json.JSONDecodeError)
                    or "JSONDecodeError" in msg
                    or "Expecting value" in msg
                    or "Bad Gateway" in msg
                    or "502" in msg
                    or "503" in msg
                    or "504" in msg
                    or "rate limit" in msg.lower()
                )
                last_err = e
                if attempt < max_retries and transient:
                    delay = 1.5 * attempt
                    print(f"WARN: LATEX FORMATTER AGENT - transient error, retrying in {delay:.1f}s (attempt {attempt}/{max_retries}) -> {type(e).__name__}: {msg}")
                    await asyncio.sleep(delay)
                    continue
                else:
                    raise

    except Exception as e:
        error_message = f"Error generating LaTeX: {str(e)}"
        print(f"ERROR: LATEX FORMATTER AGENT - {error_message}")
        print(f"ERROR: LATEX FORMATTER AGENT - Exception type: {type(e).__name__}")
        print(f"ERROR: LATEX FORMATTER AGENT - Full error details: {repr(e)}")
        state['messages'].append(AIMessage(content=error_message, name="LaTeXFormatter"))
    
    return state
