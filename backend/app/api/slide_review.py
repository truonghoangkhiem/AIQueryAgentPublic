# backend/app/api/slide_review.py
from fastapi import APIRouter, UploadFile, File, Form, Body
from sse_starlette.sse import EventSourceResponse
from typing import List
import json, logging
from services.slide_review import run_full_slide_review, rerun_part, extract_vlm_only, generate_study_guide_only

router = APIRouter()
pipe_log = logging.getLogger("slide_review.sse")

# Cải thiện log format với icons
def log_with_icon(level, message):
    icons = {
        "info": "📘",
        "error": "❌", 
        "success": "✅",
        "progress": "⏳"
    }
    icon = icons.get(level, "ℹ️")
    if level == "error":
        pipe_log.error(f"{icon} {message}")
    else:
        pipe_log.info(f"{icon} {message}")

@router.post("/slide-review/extract-vlm")
async def slide_review_extract_vlm(
    files: List[UploadFile] = File(None),
    file_urls: List[str] = Form(None)
):
    """Extract VLM content only - first step"""
    # Handle both files and file_urls
    if file_urls:
        # Process files from Convex URLs
        import httpx
        blobs = []
        async with httpx.AsyncClient() as client:
            for url in file_urls:
                response = await client.get(url)
                response.raise_for_status()
                content = response.content
                filename = url.split('/')[-1] if '/' in url else "convex_file"
                blobs.append((content, filename))
    elif files:
        # Process direct uploads (backward compatibility)
        blobs = [(await f.read(), f.filename) for f in files]
    else:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Either files or file_urls must be provided")

    async def event_gen():
        async for ev in extract_vlm_only(api_key="", file_blobs=blobs):
            t = ev.get("type")
            if t == "progress":
                log_with_icon("progress", f"VLM extraction {ev.get('stage')}: {ev.get('msg')}")
            elif t == "vlm_raw":
                log_with_icon("success", f"VLM extraction completed (data_len={len(ev.get('data') or '')})")
            elif t == "error":
                log_with_icon("error", f"VLM extraction failed: {ev.get('data')}")

            yield {"event":"message", "data": json.dumps(ev, ensure_ascii=False)}

    return EventSourceResponse(event_gen())

@router.post("/slide-review/generate-study-guide")
async def slide_review_generate_study_guide(vlm_data: dict = Body(...)):
    """Generate Study Guide from VLM data - second step"""
    
    async def event_gen():
        async for ev in generate_study_guide_only(api_key="", vlm_data=vlm_data["vlm_data"]):
            t = ev.get("type")
            if t == "progress":
                log_with_icon("progress", f"Study Guide generation: {ev.get('msg')}")
            elif t == "sg":
                log_with_icon("success", f"Study Guide completed (json_len={len(ev.get('data') or '')})")
            elif t == "error":
                log_with_icon("error", f"Study Guide generation failed: {ev.get('data')}")

            yield {"event":"message", "data": json.dumps(ev, ensure_ascii=False)}

    return EventSourceResponse(event_gen())

@router.post("/slide-review/clear-cache")
async def clear_study_guide_cache():
    """Clear Study Guide cache - for debugging"""
    try:
        from services.study_guide_cache import study_guide_cache
        cleared_count = study_guide_cache.clear()
        return {"success": True, "message": f"Cleared {cleared_count} cached items"}
    except Exception as e:
        return {"success": False, "error": str(e)}

@router.post("/slide-review/process")
async def slide_review_process(
    files: List[UploadFile] = File(None),
    file_urls: List[str] = Form(None)
):
    """Process slide review with Convex file support"""
    # Handle both files and file_urls
    if file_urls:
        # Process files from Convex URLs
        import httpx
        blobs = []
        async with httpx.AsyncClient() as client:
            for url in file_urls:
                response = await client.get(url)
                response.raise_for_status()
                content = response.content
                filename = url.split('/')[-1] if '/' in url else "convex_file"
                blobs.append((content, filename))
    elif files:
        # Process direct uploads (backward compatibility)
        blobs = [(await f.read(), f.filename) for f in files]
    else:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Either files or file_urls must be provided")

    async def event_gen():
        async for ev in run_full_slide_review(api_key="", file_blobs=blobs):
            t = ev.get("type")
            if t == "progress":
                log_with_icon("progress", f"{ev.get('stage')}: {ev.get('msg')}")
            elif t in ("sg","fc","pt","rr"):
                log_with_icon("success", f"{t.upper()} module completed (json_len={len(ev.get('data') or '')})")
            elif t == "error":
                log_with_icon("error", f"Generation failed: {ev.get('data')}")
            elif t == "done":
                log_with_icon("success", "All modules completed")

            yield {"event":"message", "data": json.dumps(ev, ensure_ascii=False)}

    return EventSourceResponse(event_gen())

@router.post("/slide-review/generate")
async def slide_review_generate(files: List[UploadFile] = File(...)):
    """Full slide review - all 4 modules (legacy endpoint)"""
    blobs = [(await f.read(), f.filename) for f in files]

    async def event_gen():
        async for ev in run_full_slide_review(api_key="", file_blobs=blobs):
            t = ev.get("type")
            if t == "progress":
                log_with_icon("progress", f"{ev.get('stage')}: {ev.get('msg')}")
            elif t in ("sg","fc","pt","rr"):
                log_with_icon("success", f"{t.upper()} module completed (json_len={len(ev.get('data') or '')})")
            elif t == "error":
                log_with_icon("error", f"Generation failed: {ev.get('data')}")
            elif t == "done":
                log_with_icon("success", "All modules completed")

            yield {"event":"message", "data": json.dumps(ev, ensure_ascii=False)}

    return EventSourceResponse(event_gen())

@router.post("/slide-review/rerun")
async def slide_review_rerun(
    kind: str = Form(...),
    reason: str = Form(...),
    original_json: str = Form(...),
    user_prompt: str = Form(""),
    extra_files: List[UploadFile] = File(None),
    extra_file_urls: List[str] = Form(None)
):
    pdf_raw = ""
    if extra_file_urls:
        # Process files from Convex URLs
        import httpx
        from services.pdf_processor import process_multiple_files_and_describe_images
        
        blobs = []
        async with httpx.AsyncClient() as client:
            for url in extra_file_urls:
                response = await client.get(url)
                response.raise_for_status()
                content = response.content
                filename = url.split('/')[-1] if '/' in url else "convex_file"
                blobs.append((content, filename))
        pdf_raw = await process_multiple_files_and_describe_images(blobs)
    elif extra_files:
        # Process direct uploads (backward compatibility)
        from services.pdf_processor import process_multiple_files_and_describe_images
        blobs = [(await f.read(), f.filename) for f in extra_files]
        pdf_raw = await process_multiple_files_and_describe_images(blobs)

    result_json = await rerun_part(
        api_key="",
        kind=kind,
        reason=reason,
        original_json=original_json,
        pdf_raw=pdf_raw,
        user_prompt=user_prompt,
    )
    return {"result": result_json}
