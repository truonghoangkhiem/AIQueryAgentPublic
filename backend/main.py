import asyncio
import os
import json
import re
import subprocess
import tempfile
from urllib.parse import quote
import requests
from docx import Document
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from io import BytesIO
from typing import List, Dict
from services.pdf_processor import process_multiple_files_and_describe_images
from services.ppt_converter import get_content_type_for_file
from filename_utils import get_smart_filename_for_header
from services.latex_service import generate_latex_from_markdown
from services.latex_cache import latex_cache
from services.markdown_cache import markdown_cache
from fastapi import FastAPI, Request, UploadFile, File, HTTPException, Form
from fastapi.responses import Response, HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse
import logging, sys

from convex import ConvexClient
from dotenv import load_dotenv

import services
from app.api.extract_requirements import router as extract_router
from app.api.slide_review import router as slide_review_router

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s | %(name)s | %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)

# Disable noisy loggers
logging.getLogger("watchfiles").setLevel(logging.ERROR)
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
logging.getLogger("httpx").setLevel(logging.WARNING)

# Load environment variables
load_dotenv()

# Simple in-memory store for PDF content during session
pdf_content_store: Dict[str, str] = {}

app = FastAPI()

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include extraction router
app.include_router(extract_router, prefix="/api")
app.include_router(slide_review_router, prefix="/api")

# Convex client setup
CONVEX_URL = os.getenv("NEXT_PUBLIC_CONVEX_URL")
if not CONVEX_URL:
    raise RuntimeError("NEXT_PUBLIC_CONVEX_URL environment variable not set.")
convex_client = ConvexClient(CONVEX_URL)

# Import Convex exam service
from services.convex_exam_service import ConvexExamService
convex_exam_service = ConvexExamService(convex_client)

class DocxRequest(BaseModel):
    markdownContent: str
    questionHeader: str

class LatexToPdfRequest(BaseModel):
    latexContent: str
    questionHeader: str

class MarkdownToLatexRequest(BaseModel):
    markdownContent: str

class ProviderRequest(BaseModel):
    provider: str = "openrouter"  # Default to OpenRouter

def add_horizontal_line(paragraph):
    """Hàm chuyên dụng để vẽ một đường kẻ ngang trong file DOCX."""
    p_format = paragraph.paragraph_format
    p_borders = OxmlElement('w:pBdr')
    bottom_border = OxmlElement('w:bottom')
    bottom_border.set(qn('w:val'), 'single')
    bottom_border.set(qn('w:sz'), '6') # Kích thước đường kẻ
    bottom_border.set(qn('w:space'), '1')
    bottom_border.set(qn('w:color'), 'auto')
    p_borders.append(bottom_border)
    paragraph._p.get_or_add_pPr().append(p_borders)

@app.post("/api/upload-files")
async def upload_files_for_generation(files: List[UploadFile] = File(...)):
    uploaded_file_ids = []
    for file in files:
        try:
            # Xác định content type dựa trên tên file
            content_type = get_content_type_for_file(file.filename) if file.filename else (file.content_type or "application/octet-stream")
            
            upload_url = convex_client.mutation("files:generateUploadUrl", {
                "filename": file.filename, 
                "contentType": content_type
            })
            content = await file.read()
            response = requests.post(upload_url, headers={'Content-Type': content_type}, data=content)
            response.raise_for_status()
            
            storage_id_raw = response.text
            storage_id = storage_id_raw
            if storage_id_raw.startswith("{") and "storageId" in storage_id_raw:
                try:
                    storage_id = json.loads(storage_id_raw)["storageId"]
                except json.JSONDecodeError:
                    pass

            file_id = convex_client.mutation("files:saveStorageId", {
                "storageId": storage_id, 
                "filename": file.filename, 
                "contentType": content_type
            })
            uploaded_file_ids.append(file_id)
            
            # Log file type for debugging
            file_type = "PowerPoint" if file.filename and (file.filename.lower().endswith('.ppt') or file.filename.lower().endswith('.pptx')) else "PDF"
            print(f"✅ Uploaded {file_type} file: {file.filename}")
            
        except Exception as e:
            print(f"ERROR uploading file {file.filename}: {e}")
            raise HTTPException(status_code=500, detail=f"Failed to upload {file.filename}: {e}")

    return {"uploadedFiles": uploaded_file_ids}

@app.get("/api/test-sse-simple")
async def test_sse_simple():
    """Ultra simple SSE test without delays"""
    async def simple_generator():
        print("🧪 Simple generator started")
        yield {"event": "start", "data": json.dumps({"message": "Generator started"})}
        print("🧪 Start event yielded")
        
        yield {"event": "middle", "data": json.dumps({"message": "Middle message"})}
        print("🧪 Middle event yielded")
        
        yield {"event": "end", "data": json.dumps({"message": "Generator ended"})}
        print("🧪 End event yielded")
    
    print("🧪 Returning simple EventSourceResponse")
    return EventSourceResponse(simple_generator())

@app.get("/debug", response_class=HTMLResponse)
async def serve_debug_page():
    """Serve the debug HTML page from backend to avoid CORS issues"""
    try:
        with open("test_sse_debug.html", "r", encoding="utf-8") as f:
            html_content = f.read()
        return HTMLResponse(content=html_content)
    except FileNotFoundError:
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>SSE Test Debug</title>
</head>
<body>
    <h1>SSE Test Debug</h1>
    <div id="messages"></div>
    <button onclick="testSSE()">Test Simple SSE</button>
    <button onclick="testUnifiedExtract()">Test Unified Extract</button>

    <script>
        function log(message) {
            const div = document.getElementById('messages');
            div.innerHTML += '<div>' + new Date().toLocaleTimeString() + ': ' + message + '</div>';
            console.log(message);
        }

        function testSSE() {
            log('🧪 Testing simple SSE...');
            const eventSource = new EventSource('/api/test-sse-simple');
            
            eventSource.onopen = function() {
                log('✅ SSE connection opened');
            };
            
            eventSource.onmessage = function(event) {
                log('📥 Message: ' + event.data);
            };
            
            eventSource.addEventListener('start', function(event) {
                log('🎯 Start event: ' + event.data);
            });
            
            eventSource.addEventListener('middle', function(event) {
                log('🎯 Middle event: ' + event.data);
            });
            
            eventSource.addEventListener('end', function(event) {
                log('🎯 End event: ' + event.data);
                eventSource.close();
            });
            
            eventSource.onerror = function(event) {
                log('❌ SSE Error: ' + JSON.stringify(event));
            };
        }

        async function testUnifiedExtract() {
            log('🔍 Testing unified extract with fetch...');
            
            try {
                const formData = new FormData();
                // Create a dummy file for testing
                const dummyFile = new Blob(['dummy content'], { type: 'application/pdf' });
                formData.append('files', dummyFile, 'test.pdf');
                formData.append('institution_name', 'Test University');
                formData.append('subject_name', 'Test Subject');
                formData.append('exam_duration', '120 minutes');
                formData.append('exam_type', 'Final');
                formData.append('total_questions', '10');
                formData.append('step', 'extract');

                const response = await fetch('/api/generate-questions-unified', {
                    method: 'POST',
                    body: formData
                });

                if (!response.ok) {
                    throw new Error('Response not ok: ' + response.status);
                }

                log('✅ Request successful, reading stream...');
                
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        log('✅ Stream completed');
                        break;
                    }

                    const chunk = decoder.decode(value, { stream: true });
                    log('📥 Raw chunk: ' + JSON.stringify(chunk));
                    buffer += chunk;
                    const lines = buffer.split('\\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        log('🔍 Processing line: ' + JSON.stringify(line));
                        if (line.startsWith('data: ')) {
                            try {
                                const jsonStr = line.substring(6);
                                log('🔍 JSON string: ' + jsonStr);
                                const eventData = JSON.parse(jsonStr);
                                log('🎯 Event: ' + eventData.event + ', Data: ' + JSON.stringify(eventData.data));
                            } catch (e) {
                                log('❌ Parse error: ' + e.message);
                            }
                        }
                    }
                }
            } catch (error) {
                log('❌ Test error: ' + error.message);
            }
        }
    </script>
</body>
</html>
        """)

@app.post("/api/generate-questions-unified")
async def unified_generate_questions(
    institution_name: str = Form(...),
    subject_name: str = Form(...),
    exam_duration: str = Form(...), 
    exam_type: str = Form(...),
    total_questions: str = Form(...),
    num_essay_questions: str = Form("0"),
    num_mcq_questions: str = Form("0"),
    num_short_answer_questions: str = Form("0"),
    exam_focus_description: str = Form(""),
    files: List[UploadFile] = File(None),  # Optional for backward compatibility  
    file_urls: List[str] = Form(None),  # New parameter for Convex file URLs
    step: str = Form("extract"),  # "extract" or "generate"
    extracted_data: str = Form(None)  # JSON string of edited extraction data
):
    """
    Unified endpoint that handles both extraction and generation
    Step 1: step="extract" - Extract requirements and return for review
    Step 2: step="generate" - Generate questions with edited extracted data
    """
    
    # Read and store file contents BEFORE creating the generator to avoid I/O issues
    try:
        file_data = []
        
        # Handle both direct file uploads and Convex file URLs
        if file_urls:
            # Process files from Convex URLs
            print(f"📡 Processing {len(file_urls)} files from Convex URLs...")
            import httpx
            async with httpx.AsyncClient() as client:
                for url in file_urls:
                    try:
                        response = await client.get(url)
                        response.raise_for_status()
                        content = response.content
                        # Extract filename from URL or use default
                        filename = url.split('/')[-1] if '/' in url else "convex_file"
                        file_data.append((content, filename))
                        
                        # Log file info
                        file_type = "PowerPoint" if (filename.lower().endswith('.ppt') or filename.lower().endswith('.pptx')) else "PDF"
                        print(f"📁 Processing {file_type} file from Convex: {filename} ({len(content)} bytes)")
                    except Exception as e:
                        print(f"❌ Error downloading file from {url}: {e}")
                        raise HTTPException(status_code=500, detail=f"Error downloading file from Convex: {str(e)}")
        
        elif files:
            # Process direct file uploads (backward compatibility)
            print(f"📁 Processing {len(files)} direct file uploads...")
            for file in files:
                content = await file.read()
                filename = file.filename or "unknown_file"
                file_data.append((content, filename))
                
                # Log file info
                file_type = "PowerPoint" if (filename.lower().endswith('.ppt') or filename.lower().endswith('.pptx')) else "PDF"
                print(f"📁 Processing {file_type} file: {filename} ({len(content)} bytes)")
        else:
            raise HTTPException(status_code=400, detail="Either files or file_urls must be provided")
        
        # Process all files (including PowerPoint conversion if needed)
        pdf_content = await process_multiple_files_and_describe_images(file_data)
        print(f"✅ All files processed: {len(pdf_content)} characters")
        
        # Generate a session ID and store the PDF content
        import hashlib
        import time
        session_id = hashlib.md5(f"{time.time()}_{len(pdf_content)}".encode()).hexdigest()[:8]
        pdf_content_store[session_id] = pdf_content
        print(f"📦 Stored PDF content with session ID: {session_id}")
        
    except Exception as e:
        print(f"❌ Error reading/processing files: {e}")
        raise HTTPException(status_code=500, detail=f"Error processing uploaded files: {str(e)}")
    
    async def event_generator():
        print(f"🎯 EVENT GENERATOR STARTED - step: {step}")
        
        # Make session_id available inside the generator
        nonlocal session_id
        
        # First, yield a simple test event to ensure SSE is working
        try:
            event_payload = {"event": "debug", "data": json.dumps({"message": f"Generator started for step: {step}"})}
            yield {"event": "message", "data": json.dumps(event_payload)}
            print("🎯 Debug event yielded successfully")
        except Exception as e:
            print(f"❌ Error yielding debug event: {e}")
            import traceback
            traceback.print_exc()
        
        try:
            if step == "extract":
                # EXTRACTION PHASE
                print("🔍 Starting unified extraction phase...")
                
                # Use cached PDF content instead of processing again
                # pdf_content already available from above
                
                # Build combined requirements string
                requirements_parts = []
                if institution_name:
                    requirements_parts.append(f"Institution Name: {institution_name}")
                if subject_name:
                    requirements_parts.append(f"Subject: {subject_name}")
                if exam_type:
                    requirements_parts.append(f"Exam Type: {exam_type}")
                if exam_duration:
                    requirements_parts.append(f"Exam Duration: {exam_duration}")
                
                description_parts = []
                if total_questions:
                    description_parts.append(f"Total Questions: {total_questions}")
                if num_essay_questions and int(num_essay_questions) > 0:
                    description_parts.append(f"Essay Questions: {num_essay_questions}")
                if num_mcq_questions and int(num_mcq_questions) > 0:
                    description_parts.append(f"MCQ Questions: {num_mcq_questions}")
                if num_short_answer_questions and int(num_short_answer_questions) > 0:
                    description_parts.append(f"Short Answer Questions: {num_short_answer_questions}")
                if exam_focus_description:
                    description_parts.append(f"Description: {exam_focus_description}")
                
                effective_header = " - ".join(requirements_parts) or "Exam Details"
                effective_description = "\n".join(description_parts)
                combined_requirements = f"{effective_header}\n{effective_description}"
                
                # Extract requirements using only extractor agent
                print("🔍 About to call extract_requirements_only...")
                extracted_requirements = await services.extract_requirements_only(
                    combined_requirements=combined_requirements,
                    pdf_content=pdf_content,
                    provider="openrouter"
                )
                print(f"✅ Extract requirements completed! Result: {type(extracted_requirements)}")
                print(f"✅ Extracted data keys: {list(extracted_requirements.keys()) if isinstance(extracted_requirements, dict) else 'Not a dict'}")
                
                # Send extraction results for user review
                print("📤 About to yield extraction_complete event...")
                
                # Test with minimal data first
                event_data = {
                    'extracted_data': extracted_requirements,
                    'session_id': session_id,
                    'success': True,
                    'message': 'Extraction completed successfully'
                }
                
                try:
                    json_data = json.dumps(event_data)
                    print(f"📋 Event data size: {len(json_data)} characters")
                    event_payload = {"event": "extraction_complete", "data": json_data}
                    yield {"event": "message", "data": json.dumps(event_payload)}
                    print("✅ extraction_complete event yielded successfully!")
                except Exception as e:
                    print(f"❌ Error serializing event data: {e}")
                    # Send a minimal event if serialization fails
                    minimal_data = {
                        'success': True, 
                        'session_id': session_id,
                        'message': 'Extraction completed - use session API for full data'
                    }
                    minimal_payload = {"event": "extraction_complete", "data": json.dumps(minimal_data)}
                    yield {"event": "message", "data": json.dumps(minimal_payload)}
                    print("✅ Minimal extraction_complete event yielded!")
                
            elif step == "generate":
                # GENERATION PHASE
                print("🚀 Starting unified generation phase...")

                if not extracted_data:
                    error_payload = {"event": "error", "data": json.dumps({'message': 'No extracted data provided for generation'})}
                    yield {"event": "message", "data": json.dumps(error_payload)}
                    return
                    
                # Parse the edited extracted data
                import json as json_lib
                edited_extraction = json_lib.loads(extracted_data)
                
                # Get the session ID to retrieve PDF content
                session_id = edited_extraction.get('session_id')
                if not session_id or session_id not in pdf_content_store:
                    # Fallback: use the current PDF content if no session ID
                    generation_pdf_content = pdf_content
                    print("⚠️ No valid session ID found, using current PDF content")
                else:
                    generation_pdf_content = pdf_content_store[session_id]
                    print(f"✅ Retrieved PDF content from session: {session_id}")
                
                # Get original requirements
                original_requirements = f"{institution_name} - {subject_name} - {exam_type} - {exam_duration}\n{total_questions} questions"
                
                # Generate questions with edited extracted data
                result_stream = await services.generate_questions_with_extracted_data(
                    requirements=original_requirements,
                    pdf_content=generation_pdf_content,  # Use the retrieved PDF content
                    extracted_data=edited_extraction,
                    provider="openrouter"
                )
                
                if not result_stream.get("success"):
                    error_payload = {"event": "error", "data": json.dumps({'message': result_stream.get('error', 'Unknown error')})}
                    yield {"event": "message", "data": json.dumps(error_payload)}
                    return

                # Stream the generation process
                final_state = None
                async for event in result_stream["stream"]:
                    if event.get("event") == "on_chain_start" and event.get("name") not in ["__start__", "__end__", "LangGraph"]:
                        agent_payload = {"event": "agent_update", "data": json.dumps({'agent': event['name']})}
                        yield {"event": "message", "data": json.dumps(agent_payload)}
                    
                    if event.get("event") == "on_chain_end" and event.get("name") == "LangGraph":
                        final_state = event["data"].get("output")
                
                if final_state:
                    print(f"🔍 DEBUG: Final state messages count: {len(final_state.get('messages', []))}")
                    for i, msg in enumerate(final_state.get('messages', [])):
                        print(f"🔍 DEBUG: Message {i}: name='{getattr(msg, 'name', None)}', content_preview='{str(msg.content)[:100]}...'")
                    
                    # Tìm message cuối cùng từ Formatter hoặc từ validation notification
                    formatter_message = next((msg for msg in reversed(final_state.get('messages', [])) if getattr(msg, 'name', None) == "Formatter"), None)
                    
                    if formatter_message:
                        final_markdown = formatter_message.content
                        
                        # Kiểm tra xem có phải là thông báo từ validation không
                        is_notification = (
                            "KHÔNG THỂ TẠO CÂU HỎI:" in final_markdown or 
                            "KHÔNG THỂ XUẤT ĐỦ SỐ CÂU:" in final_markdown
                        )
                        
                        # Chỉ save vào cache nếu không phải là thông báo lỗi
                        if not is_notification:
                            try:
                                exam_info = {
                                    'institution_name': institution_name,
                                    'subject_name': subject_name,
                                    'exam_type': exam_type,
                                    'exam_duration': exam_duration,
                                    'total_questions': total_questions,
                                    'num_essay_questions': num_essay_questions,
                                    'num_mcq_questions': num_mcq_questions,
                                    'num_short_answer_questions': num_short_answer_questions,
                                    'exam_focus_description': exam_focus_description
                                }
                                saved_filename = convex_exam_service.save_exam_markdown(exam_info, final_markdown)
                                if saved_filename:
                                    print(f"✅ Markdown saved to cache: {saved_filename}")
                                else:
                                    print("⚠️ Failed to save markdown to cache")
                            except Exception as cache_error:
                                print(f"❌ Error saving markdown to cache: {cache_error}")
                        else:
                            print(f"📢 Sending notification to frontend: {final_markdown}")
                        
                        # Gửi kết quả cuối cùng cho frontend (bao gồm cả thông báo)
                        markdown_payload = {"event": "final_markdown", "data": json.dumps({'markdown': final_markdown})}
                        yield {"event": "message", "data": json.dumps(markdown_payload)}
                    else:
                        error_payload = {"event": "error", "data": json.dumps({'message': 'Formatter agent did not produce an output.'})}
                        yield {"event": "message", "data": json.dumps(error_payload)}
                else:
                        error_payload = {"event": "error", "data": json.dumps({'message': 'The generation stream ended without a final result.'})}
                        yield {"event": "message", "data": json.dumps(error_payload)}
                        
            print("🎯 About to yield generation_complete...")
            complete_payload = {"event": "generation_complete", "data": json.dumps({'message': 'Process completed.'})}
            yield {"event": "message", "data": json.dumps(complete_payload)}
            print("✅ generation_complete event yielded!")
            
        except Exception as e:
            print(f"❌ Error in unified endpoint: {e}")
            import traceback
            traceback.print_exc()
            error_payload = {"event": "error", "data": json.dumps({'message': f'An unexpected error occurred: {e}'})}
            yield {"event": "message", "data": json.dumps(error_payload)}

    print("🎯 About to return EventSourceResponse...")
    try:
        response = EventSourceResponse(event_generator())
        print("✅ EventSourceResponse created successfully")
        return response
    except Exception as e:
        print(f"❌ Error creating EventSourceResponse: {e}")
        import traceback
        traceback.print_exc()
        raise

@app.get("/api/test-sse")
async def test_sse():
    """Simple test endpoint for SSE functionality"""
    async def test_generator():
        print("🧪 Test SSE generator started")
        yield {"event": "test", "data": json.dumps({"message": "Hello from SSE!", "timestamp": "start"})}
        print("🧪 Test event yielded")
        
        await asyncio.sleep(1)  # Small delay to simulate processing
        
        yield {"event": "test", "data": json.dumps({"message": "Processing...", "timestamp": "middle"})}
        print("🧪 Processing event yielded")
        
        await asyncio.sleep(1)  # Another delay
        
        yield {"event": "complete", "data": json.dumps({"message": "Test completed", "timestamp": "end"})}
        print("🧪 Complete event yielded")
    
    print("🧪 Returning test EventSourceResponse")
    return EventSourceResponse(test_generator())

@app.get("/api/get-session-data/{session_id}")
async def get_session_data(session_id: str):
    """Get PDF content and other session data by session ID"""
    if session_id not in pdf_content_store:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return {
        "pdf_content": pdf_content_store[session_id],
        "session_id": session_id
    }

@app.get("/api/generate-questions-with-extracted")
async def stream_generate_questions_with_extracted(request: Request):
    """Stream question generation with pre-extracted and edited data"""
    params = request.query_params
    
    try:
        # Get parameters
        requirements = params.get('requirements', '')
        pdf_content = params.get('pdfContent', '')
        extracted_data_json = params.get('extractedData', '{}')
        
        # Parse extracted data
        import json
        try:
            extracted_data = json.loads(extracted_data_json)
        except json.JSONDecodeError:
            extracted_data = {}
    
        async def event_generator():
            try:
                print(f"🚀 Starting question generation with extracted data...")
                
                # Use the new service function for generation with extracted data
                result_stream = await services.generate_questions_with_extracted_data(
                    requirements=requirements,
                    pdf_content=pdf_content,
                    extracted_data=extracted_data,
                    provider="openrouter"
                )
                
                if result_stream.get("success"):
                    # Stream the events from the workflow
                    async for event in result_stream["stream"]:
                        event_kind = event.get("event")
                        
                        if event_kind == "on_chain_start":
                            node_name = event.get("name", "").replace("_node", "").replace("_", " ").title()
                            if node_name in ["QuestionCreator", "QuestionAnalysis", "Formatter"]:
                                yield {
                                    "event": "agent_update",
                                    "data": json.dumps({
                                        "agent": node_name,
                                        "status": "running"
                                    })
                                }
                        
                        elif event_kind == "on_chain_end":
                            node_name = event.get("name", "").replace("_node", "").replace("_", " ").title()
                            if node_name in ["QuestionCreator", "QuestionAnalysis", "Formatter"]:
                                # Get the result content
                                data = event.get("data", {})
                                output = data.get("output", {})
                                messages = output.get("messages", [])
                                
                                if messages:
                                    last_message = messages[-1]
                                    content = getattr(last_message, 'content', '')
                                    
                                    # Send content update for streaming display
                                    if node_name == "Formatter":
                                        yield {
                                            "event": "content_update", 
                                            "data": json.dumps({"content": str(content)})
                                        }
                                
                                yield {
                                    "event": "agent_update",
                                    "data": json.dumps({
                                        "agent": node_name,
                                        "status": "completed"
                                    })
                                }
                    
                    # Send final completion event
                    yield {"event": "generation_complete", "data": json.dumps({"message": "Generation completed"})}
                
                else:
                    yield {"event": "error", "data": json.dumps({"message": result_stream.get("error", "Unknown error")})}
                    
            except Exception as e:
                print(f"❌ Error in event_generator: {e}")
                yield {"event": "error", "data": json.dumps({"message": f"An unexpected error occurred: {e}"})}

        return EventSourceResponse(event_generator())
        
    except Exception as e:
        print(f"❌ Error in generate-questions-with-extracted: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/convert-markdown-to-latex")
async def convert_markdown_to_latex(data: MarkdownToLatexRequest):
    """
    Convert markdown content to LaTeX using LaTeX Formatter Agent.
    Uses caching to avoid regenerating LaTeX for same content.
    """
    try:
        markdown_content = data.markdownContent
        
        # Generate LaTeX from markdown with caching enabled
        result = await generate_latex_from_markdown(markdown_content, use_cache=True)
        
        if result["success"]:
            response_data = {"latex": result["latex_content"]}
            # Include cache information in response
            if "from_cache" in result:
                response_data["from_cache"] = result["from_cache"]
            return response_data
        else:
            raise HTTPException(status_code=500, detail=result["error"])
            
    except Exception as e:
        print(f"ERROR in convert_markdown_to_latex: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/convert-to-pdf")
async def convert_latex_to_pdf(data: LatexToPdfRequest):
    """
    Convert LaTeX content to PDF using pdflatex.
    Requires LaTeX installation on the system.
    """
    try:
        latex_content = data.latexContent
        question_header = data.questionHeader
        
        # Create a temporary directory for LaTeX compilation
        with tempfile.TemporaryDirectory() as temp_dir:
            # Create LaTeX file
            tex_file_path = os.path.join(temp_dir, "exam.tex")
            pdf_file_path = os.path.join(temp_dir, "exam.pdf")
            
            # Write LaTeX content to file
            with open(tex_file_path, 'w', encoding='utf-8') as f:
                f.write(latex_content)
            
            # Compile LaTeX to PDF using pdflatex
            try:
                # First pass
                result = subprocess.run([
                    'pdflatex', 
                    '-interaction=nonstopmode',
                    '-output-directory', temp_dir,
                    'exam.tex'  # SỬA ĐỔI: Chỉ dùng tên file vì đã có cwd
                ], capture_output=True, text=True, cwd=temp_dir, check=False)
                
                # Log compilation output for debugging
                print(f"LaTeX compilation returncode: {result.returncode}")
                if result.stdout:
                    print(f"LaTeX stdout: {result.stdout}")
                if result.stderr:
                    print(f"LaTeX stderr: {result.stderr}")
                
                # Second pass (for proper cross-references)
                result2 = subprocess.run([
                    'pdflatex', 
                    '-interaction=nonstopmode',
                    '-output-directory', temp_dir,
                    'exam.tex'  # SỬA ĐỔI: Chỉ dùng tên file vì đã có cwd
                ], capture_output=True, text=True, cwd=temp_dir, check=False)
                
                # Check if PDF was created (this is the real success indicator)
                if not os.path.exists(pdf_file_path):
                    # Only fail if PDF was not created, regardless of return code
                    error_msg = "PDF file was not generated"
                    print(f"❌ LaTeX compilation failed. PDF file not found at: {pdf_file_path}")
                    print(f"❌ First pass return code: {result.returncode}")
                    print(f"❌ Second pass return code: {result2.returncode}")
                    if result.stdout:
                        print(f"❌ First pass stdout: {result.stdout}")
                    if result.stderr:
                        print(f"❌ First pass stderr: {result.stderr}")
                    if result2.stdout:
                        print(f"❌ Second pass stdout: {result2.stdout}")
                    if result2.stderr:
                        print(f"❌ Second pass stderr: {result2.stderr}")
                    
                    # List files in temp directory for debugging
                    try:
                        files_in_temp = os.listdir(temp_dir)
                        print(f"❌ Files in temp directory: {files_in_temp}")
                    except:
                        print("❌ Could not list files in temp directory")
                    
                    if result.stderr:
                        error_msg += f". LaTeX errors: {result.stderr}"
                    if result2.stderr:
                        error_msg += f". Second pass errors: {result2.stderr}"
                    raise HTTPException(status_code=500, detail=error_msg)
                
                # Read PDF content
                with open(pdf_file_path, 'rb') as pdf_file:
                    pdf_content = pdf_file.read()
                
                # Generate smart filename
                smart_filename = get_smart_filename_for_header(question_header, 'pdf')
                encoded_filename = quote(smart_filename)
                
                headers = {'Content-Disposition': f'attachment; filename*=UTF-8\'\'{encoded_filename}'}
                
                return Response(
                    content=pdf_content, 
                    media_type='application/pdf', 
                    headers=headers
                )
                
            except FileNotFoundError:
                raise HTTPException(
                    status_code=500, 
                    detail="pdflatex not found. Please install LaTeX (e.g., TeX Live, MiKTeX) on the system."
                )
                
    except Exception as e:
        print(f"ERROR in convert_latex_to_pdf: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/convert-to-docx")
async def convert_to_docx(data: DocxRequest):
    try:
        markdown_content = data.markdownContent
        question_header = data.questionHeader 
        document = Document()

        # Dọn dẹp các dấu ngăn cách '---' bị lặp lại không cần thiết
        cleaned_content = re.sub(r'(---\s*){2,}', '---', markdown_content)

        # **FIXED**: Logic chuyển đổi Markdown sang DOCX được viết lại hoàn toàn để xử lý đúng định dạng
        lines = cleaned_content.split('\n')
        for line in lines:
            stripped_line = line.strip()

            if not stripped_line:
                # Bỏ qua các dòng trống để tránh tạo khoảng trắng thừa
                continue

            if stripped_line.startswith('# '):
                document.add_heading(stripped_line.lstrip('# ').strip(), level=1)
            elif stripped_line.startswith('## '):
                document.add_heading(stripped_line.lstrip('## ').strip(), level=2)
            elif stripped_line.startswith('### '):
                document.add_heading(stripped_line.lstrip('### ').strip(), level=3)
            elif stripped_line == '---':
                # Xử lý đúng dấu ngăn cách, vẽ một đường kẻ ngang
                add_horizontal_line(document.add_paragraph())
            elif stripped_line.startswith(('* ', '- ')):
                p = document.add_paragraph(style='List Bullet')
                p.add_run(line.lstrip('*- ').strip())
            elif re.match(r'^\d+\.\s', stripped_line):
                 p = document.add_paragraph(style='List Number')
                 p.add_run(line.lstrip('0123456789. '))
            else:
                p = document.add_paragraph()
                segments = re.split(r'(\*\*.*?\*\*|\*.*?\*)', line)
                for segment in segments:
                    if segment.startswith('**') and segment.endswith('**'):
                        p.add_run(segment.strip('**')).bold = True
                    elif segment.startswith('*') and segment.endswith('*'):
                        p.add_run(segment.strip('*')).italic = True
                    else:
                        p.add_run(segment)
        
        doc_buffer = BytesIO()
        document.save(doc_buffer)
        doc_buffer.seek(0)
        
        # Generate smart filename
        smart_filename = get_smart_filename_for_header(data.questionHeader, 'docx')
        encoded_filename = quote(smart_filename)
        
        headers = {'Content-Disposition': f'attachment; filename*=UTF-8\'\'{encoded_filename}'}
        
        return Response(content=doc_buffer.getvalue(), media_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document', headers=headers)
    except Exception as e:
        print(f"ERROR in convert_to_docx: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/debug/extract-text")
async def debug_extract_text(
    files: List[UploadFile] = File(None),
    file_urls: List[str] = Form(None)
):
    if not files and not file_urls:
        raise HTTPException(status_code=400, detail="Either files or file_urls must be provided.")
    
    try:
        # Chuẩn bị file data với filename cho hỗ trợ PowerPoint
        file_data = []
        
        if file_urls:
            # Process files from Convex URLs
            print(f"📡 [DEBUG] Processing {len(file_urls)} files from Convex URLs...")
            import httpx
            async with httpx.AsyncClient() as client:
                for url in file_urls:
                    try:
                        response = await client.get(url)
                        response.raise_for_status()
                        content = response.content
                        # Extract filename from URL or use default
                        filename = url.split('/')[-1] if '/' in url else "convex_file"
                        file_data.append((content, filename))
                        
                        # Log file info
                        file_type = "PowerPoint" if (filename.lower().endswith('.ppt') or filename.lower().endswith('.pptx')) else "PDF"
                        print(f"📁 [DEBUG] Processing {file_type} file from Convex: {filename} ({len(content)} bytes)")
                    except Exception as e:
                        print(f"❌ Error downloading file from {url}: {e}")
                        raise HTTPException(status_code=500, detail=f"Error downloading file from Convex: {str(e)}")
        
        elif files:
            # Process direct file uploads (backward compatibility)
            for file in files:
                content = await file.read()
                filename = file.filename or "unknown_file"
                file_data.append((content, filename))
                
                # Log file info
                file_type = "PowerPoint" if (filename.lower().endswith('.ppt') or filename.lower().endswith('.pptx')) else "PDF"
                print(f"📁 [DEBUG] Processing {file_type} file: {filename} ({len(content)} bytes)")
        
        # Sử dụng hàm mới hỗ trợ PowerPoint
        extracted_text = await process_multiple_files_and_describe_images(file_data)
        
        return {"extractedText": extracted_text}
    except Exception as e:
        print(f"ERROR in debug_extract_text: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to extract text with VLM: {e}")

# Cache management endpoints
@app.get("/api/cache/stats")
async def get_cache_stats():
    """
    Get LaTeX cache statistics.
    """
    try:
        stats = latex_cache.get_cache_stats()
        return stats
    except Exception as e:
        print(f"ERROR in get_cache_stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/cache/clear")
async def clear_cache():
    """
    Clear all cached LaTeX content.
    """
    try:
        success = latex_cache.clear_cache()
        if success:
            return {"message": "Cache cleared successfully"}
        else:
            raise HTTPException(status_code=500, detail="Failed to clear cache")
    except Exception as e:
        print(f"ERROR in clear_cache: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/convert-markdown-to-latex-no-cache")
async def convert_markdown_to_latex_no_cache(data: MarkdownToLatexRequest):
    """
    Convert markdown content to LaTeX without using cache.
    Force regeneration of LaTeX content.
    """
    try:
        markdown_content = data.markdownContent
        
        # Generate LaTeX from markdown without caching
        result = await generate_latex_from_markdown(markdown_content, use_cache=False)
        
        if result["success"]:
            return {"latex_content": result["latex_content"], "from_cache": False}
        else:
            raise HTTPException(status_code=500, detail=result["error"])
            
    except Exception as e:
        print(f"ERROR in convert_markdown_to_latex_no_cache: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/cache/latest")
async def get_latest_cached_latex():
    """
    Get the latest cached LaTeX content regardless of markdown input.
    Useful for reusing the most recent PDF generation.
    """
    try:
        latest_cache = latex_cache.get_latest_cached_latex()
        
        if latest_cache:
            return {
                "found": True,
                "latex_content": latest_cache["latex_content"],
                "created_at": latest_cache["created_at"],
                "markdown_preview": latest_cache["markdown_preview"],
                "hash": latest_cache["markdown_hash"][:8] + "..."
            }
        else:
            return {"found": False, "message": "No valid cached LaTeX content found"}
            
    except Exception as e:
        print(f"ERROR in get_latest_cached_latex: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Legacy API endpoints - deprecated in favor of exam-specific cache system
# These endpoints are kept commented for backward compatibility documentation

# @app.post("/api/generate-latest-pdf")  
# async def generate_latest_pdf(data: MarkdownToLatexRequest):
#     """
#     DEPRECATED: Use exam-specific cache system instead.
#     Legacy smart latest PDF generation endpoint.
#     """
#     # Implementation removed - use /api/exam-markdown/{filename}/latex instead

# @app.get("/api/cache/latest")
# async def get_latest_cached_latex():
#     """
#     DEPRECATED: Use exam-specific cache system instead.
#     Legacy latest cached LaTeX content endpoint.
#     """
#     # Implementation removed - use /api/exam-markdown/{filename}/latex instead


# ============= VLM CACHE MANAGEMENT APIs =============

@app.get("/api/vlm-cache/info")
async def get_vlm_cache_info():
    """Get VLM cache information."""
    try:
        from services.vlm_cache import vlm_file_cache
        cache_info = vlm_file_cache.get_cache_info()
        return {
            "status": "success",
            "cache_info": cache_info
        }
    except Exception as e:
        print(f"ERROR in get_vlm_cache_info: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/vlm-cache/clear")
async def clear_vlm_cache():
    """Clear all VLM cache files."""
    try:
        from services.vlm_cache import vlm_file_cache
        cleared_count = vlm_file_cache.clear()
        return {
            "status": "success",
            "message": f"Cleared {cleared_count} VLM cache files",
            "cleared_files": cleared_count
        }
    except Exception as e:
        print(f"ERROR in clear_vlm_cache: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ============= EXAM MARKDOWN MANAGEMENT APIs =============

@app.get("/api/exam-markdown/latest")
async def get_latest_exam():
    """Get the most recently created exam."""
    try:
        latest_exam = convex_exam_service.get_latest_exam()
        if latest_exam:
            return {
                "status": "success",
                "latest_exam": latest_exam
            }
        else:
            return {
                "status": "success",
                "latest_exam": None,
                "message": "No exams found"
            }
    except Exception as e:
        print(f"ERROR in get_latest_exam: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/exam-markdown/list")
async def list_exam_markdowns(limit: int = 50):
    """Get list of all cached exam markdowns."""
    try:
        exams = convex_exam_service.list_exam_markdowns(limit=limit)
        return {
            "status": "success",
            "exams": exams,
            "total_count": len(exams)
        }
    except Exception as e:
        print(f"ERROR in list_exam_markdowns: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/exam-markdown/stats")
async def get_exam_markdown_stats():
    """Get exam markdown cache statistics."""
    try:
        stats = convex_exam_service.get_cache_stats()
        return {
            "status": "success",
            "stats": stats
        }
    except Exception as e:
        print(f"ERROR in get_exam_markdown_stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/exam-markdown/{filename}")
async def get_exam_markdown(filename: str):
    """Get specific exam markdown by filename."""
    try:
        exam_data = convex_exam_service.get_exam_markdown(filename)
        if exam_data:
            return {
                "status": "success",
                "exam_data": exam_data
            }
        else:
            raise HTTPException(status_code=404, detail="Exam markdown not found")
    except HTTPException:
        raise
    except Exception as e:
        print(f"ERROR in get_exam_markdown: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/exam-markdown/{filename}/latex")
async def get_exam_latex(filename: str):
    """Get LaTeX content for a specific exam if available."""
    try:
        latex_content = convex_exam_service.get_exam_latex(filename)
        if latex_content:
            return {
                "status": "success",
                "has_latex": True,
                "latex_content": latex_content,
                "from_cache": True
            }
        else:
            return {
                "status": "success", 
                "has_latex": False,
                "message": "No LaTeX found for this exam"
            }
    except Exception as e:
        print(f"ERROR in get_exam_latex: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/exam-markdown/{filename}/latex")
async def generate_exam_latex(filename: str):
    """Generate LaTeX for a specific exam and cache it."""
    try:
        # Get exam markdown content
        exam_data = convex_exam_service.get_exam_markdown(filename)
        if not exam_data:
            raise HTTPException(status_code=404, detail="Exam not found")
        
        markdown_content = exam_data.get('markdown_content', '')
        if not markdown_content:
            raise HTTPException(status_code=400, detail="No markdown content found")
        
        # Generate LaTeX using the service (without general cache)
        result = await generate_latex_from_markdown(markdown_content, use_cache=False)
        
        if result["success"]:
            latex_content = result["latex_content"]
            
            # Cache LaTeX specifically for this exam
            cache_success = convex_exam_service.set_exam_latex(filename, latex_content)
            
            return {
                "status": "success",
                "latex_content": latex_content,
                "cached": cache_success,
                "from_cache": False
            }
        else:
            raise HTTPException(status_code=500, detail=result["error"])
            
    except HTTPException:
        raise
    except Exception as e:
        print(f"ERROR in generate_exam_latex: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/exam-markdown/{filename}")
async def delete_exam_markdown(filename: str):
    """Delete specific exam markdown."""
    try:
        success = convex_exam_service.delete_exam_markdown(filename)
        if success:
            return {
                "status": "success",
                "message": f"Exam markdown {filename} deleted successfully"
            }
        else:
            raise HTTPException(status_code=404, detail="Exam markdown not found")
    except HTTPException:
        raise
    except Exception as e:
        print(f"ERROR in delete_exam_markdown: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/exam-markdown/clear-all")
async def clear_all_exam_markdowns():
    """Clear all cached exam markdowns."""
    try:
        result = convex_exam_service.clear_all_cache()
        return {
            "status": "success",
            "message": f"Deleted {result['deleted_files']} exam files and {result['deleted_latex_files']} LaTeX files",
            "deleted_count": result["deleted_files"],
            "deleted_latex_count": result["deleted_latex_files"]
        }
    except Exception as e:
        print(f"ERROR in clear_all_exam_markdowns: {e}")
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000")) 
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)