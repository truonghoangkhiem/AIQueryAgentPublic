import os
import uuid
import asyncio
import httpx 

from langchain_core.messages import HumanMessage
from services.workflow_builder import create_pdf_extraction_workflow, create_question_generation_from_edited_data_workflow

from services.pdf_processor import process_multiple_files_and_describe_images
from services.ppt_converter import is_powerpoint_file, get_content_type_for_file
from services.config import AI_CONFIG
from services.agent_state import AgentState
from services.latex_service import generate_latex_from_markdown
from services.vlm_cache import vlm_file_cache  # Import VLM file cache

async def generate_questions(
    question_header: str,
    question_description: str,
    file_urls: list[str] = [],
    site_url: str = "http://localhost:3000",
    site_name: str = "QuestGen",
    provider: str = "openrouter"  
):
    print("🚀 Starting question generation process with streaming and VLM.")

    used_api_key = AI_CONFIG["API_KEY"]
    default_model_name = AI_CONFIG["DEFAULT_MODEL"]
    analysis_model_name = AI_CONFIG["ANALYSIS_MODEL"]

    if not used_api_key:
        return {"success": False, "error": "Server configuration error: OPENROUTER_API_KEY is not set in environment variables."}

    try:
        file_text = ""
        if file_urls:
            # === LOGIC MỚI: TẢI VÀ XỬ LÝ TẤT CẢ CÁC FILE ===
            print(f"⬇️ Fetching {len(file_urls)} PDF(s) concurrently...")
            
            async def fetch_file(url: str):
                """Hàm nội bộ để tải một file bằng httpx."""
                async with httpx.AsyncClient(timeout=60.0) as client:
                    response = await client.get(url)
                    response.raise_for_status()
                    return response.content

            # Tạo các tác vụ tải file và chạy chúng song song
            fetch_tasks = [fetch_file(url) for url in file_urls]
            pdf_blobs = await asyncio.gather(*fetch_tasks)
            
            print(f"✅ All {len(pdf_blobs)} PDF(s) downloaded.")
            
            # Gọi hàm xử lý nhiều file, hàm này đã có logic caching cho từng file
            # Chuyển đổi từ pdf_blobs sang file_data format với filename giả định
            file_data = [(blob, f"document_{i+1}.pdf") for i, blob in enumerate(pdf_blobs)]
            file_text = await process_multiple_files_and_describe_images(file_data)
            print(f"📄 Combined and described content has {len(file_text)} characters.")

        input_prompt = (
            f"Question Header: {question_header}\n"
            f"Question Description: {question_description}\n\n"
            f"Content to generate questions from:\n{file_text}"
        )

        print("🔄 Creating PDF extraction workflow")
        workflow = await create_pdf_extraction_workflow(
            api_key=used_api_key,
            default_model_name=default_model_name,
            analysis_model_name=analysis_model_name,
            site_url=site_url,
            site_name=site_name,
            provider=provider
        )

        initial_state: AgentState = {
            "messages": [HumanMessage(content=input_prompt)],
            "iteration_count": 0,
            "extracted_keywords": {},
            "question_content": "",
            "analysis_result": "",
            "pdf_content": file_text,
            "is_completed": False,
            "sender": "user",
        }

        config = {"configurable": {"thread_id": f"stream_events_v{uuid.uuid4()}"}}

        print("🚀 Invoking multi-agent workflow with streaming")
        return {"success": True, "stream": workflow.astream_events(initial_state, config, version="v2")}

    except Exception as e:
        print(f"❌ Generation Error: {e}")
        return {"success": False, "error": f"Failed to generate questions: {str(e)}"}

async def get_pdf_content(file_urls: list[str]):
    """Get PDF content for extraction phase"""
    if not file_urls:
        return ""
    
    try:
        print(f"⬇️ Fetching {len(file_urls)} PDF(s) for extraction...")
        
        async def fetch_file(url: str):
            """Fetch a single file using httpx."""
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.get(url)
                response.raise_for_status()
                return response.content

        # Download all files concurrently
        fetch_tasks = [fetch_file(url) for url in file_urls]
        pdf_blobs = await asyncio.gather(*fetch_tasks)
        
        print(f"✅ All {len(pdf_blobs)} PDF(s) downloaded for extraction.")
        
        # Process PDFs and extract content
        file_data = [(blob, f"document_{i+1}.pdf") for i, blob in enumerate(pdf_blobs)]
        file_text = await process_multiple_files_and_describe_images(file_data)
        print(f"📄 Extracted content has {len(file_text)} characters.")
        
        return file_text
        
    except Exception as e:
        print(f"❌ Error fetching PDF content: {e}")
        raise

async def extract_requirements_only(
    combined_requirements: str,
    pdf_content: str,
    provider: str = "openrouter"
):
    """Run only the extractor agent to extract requirements"""
    print("🔍 Starting requirements extraction phase...")
    
    used_api_key = AI_CONFIG["API_KEY"]
    default_model_name = AI_CONFIG["DEFAULT_MODEL"]
    
    if not used_api_key:
        raise ValueError("OPENROUTER_API_KEY is not set in environment variables")

    try:
        from services.llm_utils import OpenRouterLLM, create_agent_with_prompt
        from services.agents.extractor_agent import extractor_node
        import prompts
        import json
        
        # Create extractor agent
        extractor_llm = OpenRouterLLM(
            api_key=used_api_key,
            model_name=default_model_name,
            temperature=AI_CONFIG["EXTRACTOR_TEMPERATURE"],
            site_url="http://localhost:3000",
            site_name="QuestGen"
        )
        
        extractor_agent = create_agent_with_prompt(extractor_llm, prompts.EXTRACTOR_AGENT_PROMPT)

        # Create input
        input_prompt = (
            f"{combined_requirements}\n\n"
            f"Content to generate questions from:\n{pdf_content}"
        )

        # Create state for extractor
        initial_state: AgentState = {
            "messages": [HumanMessage(content=input_prompt)],
            "iteration_count": 0,
            "extracted_keywords": {},
            "question_content": "",
            "analysis_result": "",
            "pdf_content": pdf_content,
            "is_completed": False,
            "sender": "user",
        }

        # Run extractor
        print("🔍 Running extractor agent...")
        result = await extractor_node(initial_state, extractor_agent)
        
        # Extract the JSON from the result
        extracted_data = result.get('extracted_keywords', {})
        
        print(f"✅ Extraction completed. Keys found: {list(extracted_data.keys())}")
        return extracted_data
        
    except Exception as e:
        print(f"❌ Extraction Error: {e}")
        raise

async def generate_questions_with_extracted_data(
    requirements: str,
    pdf_content: str,
    extracted_data: dict,
    provider: str = "openrouter"
):
    """Continue question generation with user-edited extraction data"""
    print("🚀 Starting question generation with edited extraction data...")
    
    used_api_key = AI_CONFIG["API_KEY"]
    default_model_name = AI_CONFIG["DEFAULT_MODEL"]
    analysis_model_name = AI_CONFIG["ANALYSIS_MODEL"]
    
    if not used_api_key:
        raise ValueError("OPENROUTER_API_KEY is not set in environment variables")

    try:
        # Create question generation workflow from edited data
        workflow = await create_question_generation_from_edited_data_workflow(
            api_key=used_api_key,
            default_model_name=default_model_name,
            analysis_model_name=analysis_model_name,
            site_url="http://localhost:3000",
            site_name="QuestGen",
            provider=provider
        )

        # Create initial state with extracted data already populated
        input_prompt = (
            f"{requirements}\n\n"
            f"Content to generate questions from:\n{pdf_content}"
        )

        initial_state: AgentState = {
            "messages": [HumanMessage(content=input_prompt)],
            "iteration_count": 0,
            "extracted_keywords": extracted_data,  # Pre-populated
            "question_content": "",
            "analysis_result": "",
            "pdf_content": pdf_content,
            "is_completed": False,
            "sender": "user",
        }

        config = {"configurable": {"thread_id": f"continue_extraction_{uuid.uuid4()}"}}

        print("🚀 Running question generation workflow from edited data")
        
        # Return the stream directly for streaming response
        return {
            "success": True,
            "stream": workflow.astream_events(initial_state, config, version="v2")
        }
        
    except Exception as e:
        print(f"❌ Generation Error with extracted data: {e}")
        return {
            "success": False,
            "error": f"Failed to generate questions with extracted data: {str(e)}"
        }