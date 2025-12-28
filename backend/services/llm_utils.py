import os
import json
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder, SystemMessagePromptTemplate
from langchain_core.messages import SystemMessage
from langchain_core.runnables import Runnable, RunnableConfig
from langchain_core.messages import BaseMessage, AIMessage, HumanMessage
from langchain_core.outputs import ChatResult

from services.agent_state import AgentState
from services.config import AI_CONFIG

OPENROUTER_API_BASE = os.getenv("OPENROUTER_API_BASE")

class OpenRouterLLM(ChatOpenAI):
    """Lớp tùy chỉnh để kết nối với OpenRouter, đã được cập nhật để xử lý tham số đúng cách."""
    def __init__(self, api_key: str, model_name: str, temperature: float, site_url: str = None, site_name: str = None, reasoning: dict = None, max_tokens: int = None, response_format: dict = None, provider: dict = None):
        
        if not api_key:
            raise ValueError("API key must be provided to OpenRouterLLM.")

        final_site_url = site_url or os.getenv("NEXT_PUBLIC_OPENROUTER_SITE_URL", "http://localhost:3000")
        final_site_name = site_name or "QuestGen-AI"

        # ===== BẮT ĐẦU THAY ĐỔI =====
        # Tạo một dictionary để chứa các tham số khởi tạo
        init_args = {
            "model": model_name,
            "temperature": temperature,
            "api_key": api_key,
            "openai_api_base": os.getenv("OPENROUTER_API_BASE"), 
            "default_headers": {
                "HTTP-Referer": final_site_url,
                "X-Title": final_site_name,
            }
        }

        # Add max_tokens if specified
        if max_tokens:
            init_args["max_tokens"] = max_tokens

        # Add response_format if specified
        if response_format:
            init_args["response_format"] = response_format

        # Build extra_body for additional parameters
        extra_body = {}
        if reasoning:
            extra_body["reasoning"] = reasoning
        if provider:
            extra_body["provider"] = provider
        
        if extra_body:
            init_args["extra_body"] = extra_body

        super().__init__(**init_args)

def create_agent_with_prompt(llm: ChatOpenAI, system_message: str) -> Runnable:
    """
    Tạo agent với prompt an toàn cho content có curly braces
    Sử dụng SystemMessage để tránh template parsing cho content chính
    """
    prompt = ChatPromptTemplate.from_messages([
        SystemMessage(content=system_message),  # KHÔNG parse {}, an toàn cho LaTeX/JSON/Math
        MessagesPlaceholder(variable_name="messages"),
    ])
    return prompt | llm

def create_agent_with_prompt_and_variables(llm: ChatOpenAI, base_system: str, template_vars: str = "") -> Runnable:
    """
    Tạo agent với prompt có cả content cố định và template variables
    base_system: content cố định (có thể chứa {} mà không bị parse)
    template_vars: phần template có variables thực sự cần parse
    """
    messages = [SystemMessage(content=base_system)]
    
    # Thêm template variables nếu có
    if template_vars.strip():
        messages.append(SystemMessagePromptTemplate.from_template(template_vars))
    
    messages.append(MessagesPlaceholder(variable_name="messages"))
    
    prompt = ChatPromptTemplate.from_messages(messages)
    return prompt | llm

async def run_agent_node(state: AgentState, agent: Runnable, name: str):
    print(f"DEBUG: 🤖 Agent Node Starting: {name}")
    agent_input = {"messages": state['messages']}
    result: AIMessage = await agent.ainvoke(agent_input)
    content_preview = str(result.content)[:150] + "..." if len(str(result.content)) > 150 else str(result.content)
    print(f"DEBUG: 🤖 {name} - Raw Result Content Preview: {content_preview}")
    ai_message = AIMessage(content=result.content, name=name)
    print(f"DEBUG: 🤖 {name} - Prepared AIMessage for next step.")
    print(f"DEBUG: ✅ Agent Node Completed: {name}")
    return {"messages": [ai_message], "sender": name}

def extract_pdf_content_from_initial_message(messages: list[BaseMessage]) -> str | None:
    try:
        initial_human_message = next(
            msg for msg in messages if isinstance(msg, HumanMessage) and msg.name is None
        )
        if isinstance(initial_human_message.content, str):
            content_marker = "Content to generate questions from:"
            marker_index = initial_human_message.content.find(content_marker)
            if marker_index != -1:
                content = initial_human_message.content[marker_index + len(content_marker):].strip()
                # Không cần escape nữa vì dùng string literal
                return content
    except StopIteration:
        pass
    except Exception as e:
        print(f"Error extracting PDF content: {e}")
    print("Could not find or parse PDF content from the initial HumanMessage.")
    return None