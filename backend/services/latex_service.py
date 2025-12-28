import asyncio
import json
import os
import re
from typing import Dict, Any
from services.llm_utils import OpenRouterLLM, create_agent_with_prompt
from services.agents.latex_formatter_agent import latex_formatter_node, clean_latex_content
from services.agent_state import AgentState
from services.latex_cache import latex_cache
from services.config import AI_CONFIG
from langchain_core.messages import AIMessage, HumanMessage
import prompts

def truncate_header_text(text: str, max_length: int = 40) -> str:
    """Truncate header text to prevent overlap in PDF."""
    if len(text) <= max_length:
        return text
    return text[:max_length-3] + "..."

def post_process_latex_headers(latex_content: str) -> str:
    """Post-process LaTeX to fix header text overlap issues."""
    import re
    
    # Find and fix left header (institution name)
    left_pattern = r'\\fancyhead\[L\]\{\\footnotesize\\textbf\{([^}]+)\}\}'
    left_match = re.search(left_pattern, latex_content)
    if left_match:
        original_text = left_match.group(1)
        truncated_text = truncate_header_text(original_text, 40)
        latex_content = latex_content.replace(left_match.group(0), 
            f'\\fancyhead[L]{{\\footnotesize\\textbf{{{truncated_text}}}}}')
    
    # Find and fix right header (subject name)
    right_pattern = r'\\fancyhead\[R\]\{\\footnotesize\\textbf\{ĐỀ KIỂM TRA: ([^}]+)\}\}'
    right_match = re.search(right_pattern, latex_content)
    if right_match:
        original_text = right_match.group(1)
        truncated_text = truncate_header_text(original_text, 30)  # Shorter because of prefix
        latex_content = latex_content.replace(right_match.group(0), 
            f'\\fancyhead[R]{{\\footnotesize\\textbf{{ĐỀ KIỂM TRA: {truncated_text}}}}}')
    
    return latex_content

async def generate_latex_from_markdown(markdown_content: str, use_cache: bool = True) -> Dict[str, Any]:
    """
    Chuyển đổi markdown content thành LaTeX sử dụng LaTeX Formatter Agent.
    Note: Cache is now handled at exam-specific level, not here.
    
    Args:
        markdown_content: Content markdown cần chuyển đổi
        use_cache: Ignored - cache is handled at exam level
    
    Returns:
        Dict chứa success status và latex_content hoặc error message
    """
    try:
        print("Generating new LaTeX content using LaTeX Formatter Agent")
        
        # Sử dụng API key từ environment variables
        used_api_key = os.getenv("OPENROUTER_API_KEY")
        
        if not used_api_key:
            return {
                "success": False,
                "error": "OPENROUTER_API_KEY not found in environment variables"
            }
        
        # Khởi tạo LLM - sử dụng OpenRouter với model mới cho LaTeX formatter
        llm = OpenRouterLLM(
            api_key=AI_CONFIG["API_KEY"],
            model_name=AI_CONFIG["LATEX_FORMATTER_MODEL"],
            temperature=AI_CONFIG["LATEX_FORMATTER_TEMPERATURE"],
            reasoning={"effort": "low", "exclude": True},
            site_url=AI_CONFIG.get("SITE_URL", "http://localhost:3000"),
            site_name=AI_CONFIG.get("SITE_NAME", "QuestGen-AI"),
            max_tokens=AI_CONFIG["LATEX_FORMATTER_MAX_TOKENS"]
        )
        
        # Tạo LaTeX formatter agent
        latex_formatter_agent = create_agent_with_prompt(llm, prompts.LATEX_FORMATTER_AGENT_PROMPT)
        
        # Tạo state với formatted content như từ Formatter agent
        state = {
            "messages": [AIMessage(content=markdown_content, name="Formatter")],
            "iteration_count": 0,
            "extracted_requirements": {},
            "questions": "",
            "analysis": "",
            "formatted_output": "",
            "question_header": "",
            "question_description": "",
            "file_urls": []
        }
        
        # Sử dụng latex_formatter_node
        result_state = await latex_formatter_node(state, latex_formatter_agent)
        
        # Lấy LaTeX content từ kết quả
        latex_message = None
        for msg in reversed(result_state['messages']):
            if hasattr(msg, 'name') and msg.name == "LaTeXFormatter":
                latex_message = msg
                break
        
        if latex_message and hasattr(latex_message, 'content'):
            latex_content = latex_message.content
            
            # Clean the LaTeX content first
            latex_content = clean_latex_content(latex_content)
            
            # More accurate validation - check if it's actually LaTeX
            if latex_content.strip().startswith('\\documentclass') and '\\begin{document}' in latex_content and '\\end{document}' in latex_content:
                # This looks like valid LaTeX
                print(f"✅ Generated valid LaTeX content ({len(latex_content)} characters)")
                
                # Post-process to ensure proper header formatting
                latex_content = post_process_latex_headers(latex_content)
                
                # Note: LaTeX caching is now handled at the exam-specific level
                # Individual hash-based caching is no longer used to avoid confusion

                return {
                    "success": True,
                    "latex_content": latex_content,
                    "from_cache": False
                }
            else:
                # This doesn't look like valid LaTeX - it might be an error message
                print(f"❌ ERROR: Generated content does not appear to be valid LaTeX")
                print(f"❌ Content preview: {latex_content[:500]}...")
                return {
                    "success": False,
                    "error": f"Generated content does not appear to be valid LaTeX. Content: {latex_content[:200]}..."
                }
        else:
            return {
                "success": False,
                "error": "LaTeX Formatter agent did not produce valid output"
            }
            
    except Exception as e:
        print(f"ERROR in generate_latex_from_markdown: {e}")
        return {
            "success": False,
            "error": str(e)
        }
