# backend/services/slide_review.py
import json, time, logging, os, asyncio
from typing import List, Tuple, AsyncGenerator, Dict, Any, Optional
from langchain_core.messages import HumanMessage
from services.pdf_processor import process_multiple_files_and_describe_images
from services.config import AI_CONFIG
from services.llm_utils import OpenRouterLLM
from services.study_guide_cache import study_guide_cache

# prompts mới (fallback sang prompts cũ nếu cần)
try:
    import slide_review_prompts as prompts
except Exception:
    import prompts as prompts

log = logging.getLogger("slide_review")

def _ev(t, **k):  # helper
    return {"type": t, **k}

def _make_llm(model_name: str, api_key: Optional[str]):
    """
    Khởi tạo OpenRouterLLM đúng theo chữ ký bạn đang dùng:
    - Có tham số bắt buộc 'temperature'
    - Ưu tiên keyword; nếu class không nhận keyword thì fallback positional
    """
    key = (
        api_key
        or AI_CONFIG.get("OPENROUTER_API_KEY")
        or AI_CONFIG.get("API_KEY")
        or os.getenv("OPENROUTER_API_KEY")
        or os.getenv("OPENAI_API_KEY")
        or ""
    )
    if not key:
        raise ValueError("OPENROUTER_API_KEY (hoặc API_KEY) đang trống.")

    # Nhiệt độ mặc định bạn muốn dùng (đặt trong AI_CONFIG nếu muốn)
    temp = AI_CONFIG.get("TEMPERATURE", 0.2)

    site_url  = os.getenv("NEXT_PUBLIC_OPENROUTER_SITE_URL", "http://localhost:3000")
    site_name = "QuestGen-AI"

    try:
        # --- ưu tiên khởi tạo bằng keyword ---
        return OpenRouterLLM(
            api_key=key,
            model_name=model_name,
            temperature=temp,
            site_url=site_url,
            site_name=site_name,
        )
    except TypeError:
        # --- nếu class không nhận site_url/site_name theo keyword, thử rút gọn ---
        try:
            return OpenRouterLLM(
                api_key=key,
                model_name=model_name,
                temperature=temp,
            )
        except TypeError:
            # --- fallback cuối: positional (api_key, model_name, temperature, site_url, site_name) ---
            try:
                return OpenRouterLLM(key, model_name, temp, site_url, site_name)
            except TypeError:
                # Còn không thì bỏ site_url/site_name ở positional
                return OpenRouterLLM(key, model_name, temp)

async def run_full_slide_review(api_key: str, file_blobs: List[Tuple[bytes, str]]) -> AsyncGenerator[Dict[str, Any], None]:
    """Stream tiến độ & kết quả theo SSE (JSON lines) + in log console backend."""
    try:
        # ===== 1) EXTRACT =====
        log.info("➡️ [PIPE] Nhận file, bắt đầu EXTRACT")
        yield _ev("progress", stage="upload_received", msg="Đã nhận file, bắt đầu trích xuất VLM...")
        yield _ev("progress", stage="extract_start", msg="Đang trích xuất nội dung từ PDF (VLM) ...")

        t0 = time.time()
        raw = await process_multiple_files_and_describe_images(file_blobs)
        dt = time.time() - t0

        # KỂ CẢ CACHE HIT vẫn báo done
        log.info(f"✅ [EXTRACT] Hoàn tất (took {dt:.2f}s, len={len(raw) if isinstance(raw,str) else 'NA'})")
        yield _ev("progress", stage="extract_done", msg="Hoàn tất trích xuất VLM.")

        # ===== 2) LLM helper (in log trước/sau call) =====
        async def call_llm(model_name: str, prompt_text: str, payload: str, tag: str) -> str:
            llm = _make_llm(model_name, api_key)
            log.info(f"🧠 [{tag}] Gọi LLM model={model_name}, input_len={len(payload)}")
            t1 = time.time()
            msg = HumanMessage(content=f"{prompt_text}\n\nINPUT:\n{payload}")
            res = await llm.ainvoke([msg])
            out = str(res.content)
            log.info(f"✅ [{tag}] Xong (took {time.time()-t1:.2f}s, out_len={len(out)})")
            return out

        # ===== 3) SG (VLM -> SG) =====
        try:
            log.info("➡️ [PIPE] SG_START")
            yield _ev("progress", stage="sg_start", msg="Đang tạo Study Guide...")
            sg = await call_llm(AI_CONFIG["DEFAULT_MODEL"], getattr(prompts, "STUDY_GUIDE_PROMPT"), raw, "SG")
            yield _ev("sg", data=sg)
            yield _ev("progress", stage="sg_done", msg="Hoàn tất Study Guide.")
            log.info("✅ [PIPE] SG_DONE")
        except Exception as e:
            log.exception("❌ [SG] Lỗi")
            yield _ev("error", data={"message": f"Lỗi SG: {e}"})
            return

        # ===== 4) FC (SG -> FC) =====
        try:
            log.info("➡️ [PIPE] FC_START")
            yield _ev("progress", stage="fc_start", msg="Đang tạo Flashcards...")
            fc = await call_llm(AI_CONFIG["DEFAULT_MODEL"], getattr(prompts, "FLASHCARDS_PROMPT"), sg, "FC")
            yield _ev("fc", data=fc)
            yield _ev("progress", stage="fc_done", msg="Hoàn tất Flashcards.")
            log.info("✅ [PIPE] FC_DONE")
        except Exception as e:
            log.exception("❌ [FC] Lỗi")
            yield _ev("error", data={"message": f"Lỗi FC: {e}"})
            return

        # ===== 5) PT (SG -> PT) =====
        try:
            log.info("➡️ [PIPE] PT_START")
            yield _ev("progress", stage="pt_start", msg="Đang tạo Practice Test...")
            pt_prompt = getattr(prompts, "PRACTICE_TEST_PROMPT")
            pt = await call_llm(AI_CONFIG["DEFAULT_MODEL"], pt_prompt, sg, "PT")
            yield _ev("pt", data=pt)
            yield _ev("progress", stage="pt_done", msg="Hoàn tất Practice Test.")
            log.info("✅ [PIPE] PT_DONE")
        except Exception as e:
            log.exception("❌ [PT] Lỗi")
            yield _ev("error", data={"message": f"Lỗi PT: {e}"})
            return

        # ===== 6) RR (VLM -> RR) =====
        try:
            log.info("➡️ [PIPE] RR_START")
            yield _ev("progress", stage="rr_start", msg="Đang phân tích Risk Report...")
            rr = await call_llm(AI_CONFIG["ANALYSIS_MODEL"], getattr(prompts, "RISK_REPORT_PROMPT"), raw, "RR")
            yield _ev("rr", data=rr)
            yield _ev("progress", stage="rr_done", msg="Hoàn tất Risk Report.")
            log.info("✅ [PIPE] RR_DONE")
        except Exception as e:
            log.exception("❌ [RR] Lỗi")
            yield _ev("error", data={"message": f"Lỗi RR: {e}"})
            return

        log.info("🎉 [PIPE] DONE toàn bộ pipeline")
        yield _ev("done", data={})

    except Exception as e:
        log.exception("❌ [PIPE] Lỗi tổng")
        yield _ev("error", data={"message": str(e)})

# ===== Rerun (cũng log ra console) =====
async def rerun_part(
    api_key: str,
    kind: str,            # "sg"|"fc"|"pt"|"rr"
    reason: str,          # "quick"|"augmented"|"prompt-guided"
    original_json: str,
    pdf_raw: Optional[str] = None,
    user_prompt: Optional[str] = None,
) -> str:
    log = logging.getLogger("slide_review.rerun")
    model = AI_CONFIG["DEFAULT_MODEL"] if kind in ("sg","fc","pt") else AI_CONFIG["ANALYSIS_MODEL"]
    llm = _make_llm(model, api_key)
    payload = {
        "kind": kind, "reason": reason,
        "original_json": original_json,
        "extra_pdf_extract": pdf_raw or "",
        "user_prompt": user_prompt or ""
    }
    try:
        log.info(f"♻️ RERUN kind={kind} reason={reason} model={model}")
        msg = HumanMessage(content=f"{getattr(prompts,'RERUN_GUIDANCE_PROMPT','RERUN')}\n\nINPUT:\n{json.dumps(payload, ensure_ascii=False)}")
        res = await llm.ainvoke([msg])
        out = str(res.content)
        log.info(f"✅ RERUN_DONE out_len={len(out)}")
        return out
    except Exception:
        log.exception("❌ RERUN lỗi")
        raise

# ===== NEW: VLM Extraction Only =====
async def extract_vlm_only(
    api_key: str,
    file_blobs: List[Tuple[bytes, str]]
) -> AsyncGenerator[Dict[str, Any], None]:
    """Extract VLM content only - first step of separated pipeline"""
    log = logging.getLogger("slide_review.vlm_extract")
    
    try:
        yield _ev("progress", stage="vlm_step1", msg="🔍 Bắt đầu phân tích tài liệu PDF", progress=0.1)
        
        # Log input file statistics
        total_files = len(file_blobs)
        total_size = sum(len(blob[0]) for blob in file_blobs)
        log.info(f"📂 [VLM INPUT] Files: {total_files}, Total size: {total_size:,} bytes")
        
        for i, (blob, filename) in enumerate(file_blobs):
            file_size_mb = len(blob) / (1024 * 1024)
            log.info(f"📄 [VLM FILE {i+1}] {filename}: {file_size_mb:.2f} MB")
        
        # Process PDF files and extract content
        start_time = time.time()
        log.info("🚀 [VLM EXTRACT] Starting VLM processing...")
        
        yield _ev("progress", stage="vlm_step2", msg="🤖 Đang trích xuất nội dung với Vision AI", progress=0.3)
        
        pdf_raw = await process_multiple_files_and_describe_images(file_blobs)
        
        vlm_processing_time = time.time() - start_time
        log.info(f"⏱️ [VLM TIMING] VLM processing took {vlm_processing_time:.2f}s")
        
        yield _ev("progress", stage="vlm_step3", msg="📊 Đang phân tích và cấu trúc dữ liệu", progress=0.6)
        
        # Log raw content statistics
        raw_content_chars = len(pdf_raw) if pdf_raw else 0
        raw_content_words = len(pdf_raw.split()) if pdf_raw else 0
        log.info(f"📊 [VLM RAW] Generated: {raw_content_chars:,} chars, {raw_content_words:,} words")
        
        # Parse the raw content into structured format
        parse_start = time.time()
        log.info("🔄 [VLM PARSE] Starting content parsing...")
        
        structured_data = parse_vlm_content_to_json(pdf_raw, file_blobs)
        
        parse_time = time.time() - parse_start
        log.info(f"⏱️ [VLM PARSE] Parsing took {parse_time:.2f}s")
        
        # Log structured data statistics
        total_docs = structured_data.get("total_documents", 0)
        total_pages = structured_data.get("total_pages", 0)
        total_words = structured_data.get("total_word_count", 0)
        
        log.info(f"📊 [VLM STRUCTURED] Documents: {total_docs}, Pages: {total_pages}, Words: {total_words:,}")
        
        # Log document breakdown
        documents = structured_data.get("documents", [])
        for doc in documents:
            doc_filename = doc.get("filename", "Unknown")
            doc_pages = doc.get("page_count", 0)
            doc_words = doc.get("total_word_count", 0)
            log.info(f"📋 [VLM DOC] {doc_filename}: {doc_pages} pages, {doc_words:,} words")
        
        yield _ev("progress", stage="vlm_step4", msg="✅ Hoàn tất trích xuất và tổ chức dữ liệu", progress=0.95)
        
        # Final statistics
        total_processing_time = time.time() - start_time
        json_size = len(json.dumps(structured_data, ensure_ascii=False))
        
        log.info(f"📏 [VLM FINAL] JSON size: {json_size:,} chars")
        log.info(f"🎉 [VLM SUCCESS] Total processing time: {total_processing_time:.2f}s")
        
        yield _ev("vlm_raw", data=json.dumps(structured_data, ensure_ascii=False))
        
    except Exception as e:
        log.exception("❌ [VLM ERROR] VLM extraction failed")
        yield _ev("error", data=f"VLM extraction error: {str(e)}")

def parse_vlm_content_to_json(raw_content: str, file_blobs: List[Tuple[bytes, str]]) -> Dict[str, Any]:
    """Parse raw VLM content into structured JSON format"""
    import logging
    log = logging.getLogger("slide_review.vlm_parse")
    
    log.info(f"🔍 [PARSE START] Processing {len(raw_content):,} chars of raw content")
    
    # Split content by documents
    documents = []
    doc_sections = raw_content.split("--- Start of Document ")
    
    log.info(f"📑 [PARSE DOCS] Found {len(doc_sections)-1} document sections")
    
    for i, section in enumerate(doc_sections[1:], 1):  # Skip empty first split
        if "--- End of Document" not in section:
            log.warning(f"⚠️ [PARSE DOC {i}] Missing end marker, skipping")
            continue
            
        # Extract document info
        filename = file_blobs[i-1][1] if i-1 < len(file_blobs) else f"Document_{i}"
        doc_content = section.split("--- End of Document")[0].strip()
        
        log.info(f"📄 [PARSE DOC {i}] {filename}: {len(doc_content):,} chars")
        
        # Parse pages within document
        pages = []
        page_sections = doc_content.split("--- Page ")
        
        log.info(f"📋 [PARSE DOC {i}] Found {len(page_sections)-1} page sections")
        
        for page_section in page_sections[1:]:  # Skip document header
            lines = page_section.split("\n")
            if not lines:
                continue
                
            page_num_line = lines[0]
            page_num = page_num_line.split(" Description ---")[0].strip()
            
            page_content = "\n".join(lines[1:]).strip()
            page_words = len(page_content.split()) if page_content else 0
            
            pages.append({
                "page_number": int(page_num) if page_num.isdigit() else len(pages) + 1,
                "content": page_content,
                "has_content": bool(page_content and len(page_content) > 10),
                "word_count": page_words
            })
            
            log.info(f"📄 [PARSE PAGE {page_num}] {page_words:,} words, content: {'✓' if page_content else '✗'}")
        
        doc_total_words = sum(page.get("word_count", 0) for page in pages)
        log.info(f"✅ [PARSE DOC {i}] Completed: {len(pages)} pages, {doc_total_words:,} total words")
        
        documents.append({
            "document_id": i,
            "filename": filename,
            "file_size": len(file_blobs[i-1][0]) if i-1 < len(file_blobs) else 0,
            "page_count": len(pages),
            "pages": pages,
            "total_word_count": doc_total_words
        })
    
    # Final statistics
    total_docs = len(documents)
    total_pages = sum(doc.get("page_count", 0) for doc in documents)
    total_words = sum(doc.get("total_word_count", 0) for doc in documents)
    
    log.info(f"🎉 [PARSE FINAL] {total_docs} docs, {total_pages} pages, {total_words:,} words")
    
    return {
        "extraction_timestamp": time.time(),
        "total_documents": total_docs,
        "total_pages": total_pages,
        "total_word_count": total_words,
        "documents": documents,
        "raw_content": raw_content  # Keep for backward compatibility
    }

# ===== NEW: Study Guide Generation Only =====
async def generate_study_guide_only(
    api_key: str,
    vlm_data: str
) -> AsyncGenerator[Dict[str, Any], None]:
    """Generate Study Guide from VLM data - second step of separated pipeline"""
    log = logging.getLogger("slide_review.sg_generate")
    
    try:
        yield _ev("progress", stage="sg_step1", msg="📚 Khởi tạo Study Guide agent", progress=0.1)
        
        # Parse VLM data and get stats
        vlm_parsed = json.loads(vlm_data) if isinstance(vlm_data, str) else vlm_data
        raw_content = vlm_parsed.get("raw_content", "")
        
        # Log input statistics
        input_chars = len(raw_content)
        input_words = len(raw_content.split()) if raw_content else 0
        total_docs = vlm_parsed.get("total_documents", 0)
        total_pages = vlm_parsed.get("total_pages", 0)
        
        log.info(f"📊 [SG INPUT] Documents: {total_docs}, Pages: {total_pages}")
        log.info(f"📊 [SG INPUT] Content: {input_chars:,} chars, {input_words:,} words")
        
        # Check cache first
        yield _ev("progress", stage="sg_step2", msg="🔍 Kiểm tra cache và chuẩn bị dữ liệu", progress=0.2)
        
        prompt_version = "v1.0"  # Version of our new structured prompt
        
        # Debug cache operation
        log.info(f"🔍 [SG CACHE] VLM data type: {type(vlm_data)}")
        log.info(f"🔍 [SG CACHE] VLM data length: {len(vlm_data) if isinstance(vlm_data, str) else 'N/A'}")
        log.info(f"🔍 [SG CACHE] VLM data preview: {str(vlm_data)[:200]}...")
        log.info(f"🔍 [SG CACHE] Prompt version: {prompt_version}")
        
        cached_result = study_guide_cache.get(vlm_data, prompt_version)
        
        if cached_result:
            log.info("🎯 [SG CACHE] Found cached Study Guide, returning directly")
            yield _ev("progress", stage="study_guide", msg="Tìm thấy Study Guide trong cache", progress=0.9)
            # Return cached data in the format frontend expects
            cached_json = json.dumps(cached_result, ensure_ascii=False)
            yield _ev("sg", data=cached_json)
            yield _ev("study_guide_complete", data=cached_result)
            return
        
        yield _ev("progress", stage="sg_step3", msg="🧠 Đang phân tích và cấu trúc nội dung", progress=0.3)
        
        # Create LLM for Study Guide generation
        model_name = AI_CONFIG.get("DEFAULT_MODEL", "gpt-4.1-mini")
        log.info(f"🧠 [SG MODEL] Using: {model_name}")
        
        llm = _make_llm(model_name, api_key)
        
        yield _ev("progress", stage="sg_step4", msg="📝 Đang tạo Study Guide từ nội dung", progress=0.6)
        
        # Generate Study Guide using the new structured prompt
        sg_prompt = getattr(prompts, 'STUDY_GUIDE_PROMPT', 
                           "Tạo một Study Guide chi tiết từ nội dung sau. Trả về JSON format với các section, concepts và warnings.")
        
        # Prepare the VLM data in the expected format for the new prompt
        try:
            vlm_parsed_full = json.loads(vlm_data) if isinstance(vlm_data, str) else vlm_data
            
            # Convert our VLM format to the expected slides format for the new prompt
            slides_data = []
            if vlm_parsed_full.get("documents"):
                slide_index = 0
                for doc in vlm_parsed_full["documents"]:
                    for page in doc.get("pages", []):
                        # Try to extract a title from the page content
                        page_content = page.get("content", "")
                        lines = page_content.split('\n') if page_content else []
                        
                        # Find potential title (first non-empty line, or first line with title-like characteristics)
                        title = ""
                        if lines:
                            for line in lines[:5]:  # Check first 5 lines for title
                                clean_line = line.strip()
                                if clean_line and len(clean_line) < 150:  # Reasonable title length
                                    # More relaxed heuristics for title detection
                                    if (len(clean_line.split()) <= 12 and  # Not too long
                                        not clean_line.endswith('.') and  # Doesn't end with period (not sentence)
                                        not clean_line.startswith('•') and  # Not bullet point
                                        not clean_line.startswith('-') and  # Not dash list
                                        not any(word in clean_line.lower() for word in ['page', 'trang', 'slide']) and  # Not page number
                                        len(clean_line) > 5  # At least some content
                                    ):
                                        title = clean_line
                                        break
                        
                        # If still no title, try finding any prominent line
                        if not title and lines:
                            for line in lines[:10]:
                                clean_line = line.strip()
                                if clean_line and len(clean_line) < 100 and len(clean_line) > 3:
                                    title = clean_line
                                    break
                        
                        # If no title found but content exists, create a generic title
                        if not title and page_content:
                            # Try to create meaningful title from content
                            words = page_content.strip().split()[:8]  # First 8 words
                            if words:
                                potential_title = ' '.join(words)
                                if len(potential_title) < 100:
                                    title = potential_title + "..."
                                else:
                                    title = f"Trang {page.get('page_number', slide_index + 1)}"
                            else:
                                title = f"Trang {page.get('page_number', slide_index + 1)}"
                        
                        # Final fallback
                        if not title:
                            title = f"Slide {slide_index + 1}"
                        
                        log.debug(f"📝 [SG TITLE] Page {page.get('page_number', slide_index + 1)}: '{title}'")
                        
                        slide_data = {
                            "m": {"t": title, "hl": [], "ct": "text-only", "layout": ""},
                            "v": [page_content] if page_content else [],
                            "v_img": [],
                            "vi": [],
                            "u": [],
                            # Add document metadata for subject classification
                            "_doc_meta": {
                                "doc_id": doc.get("document_id"),
                                "filename": doc.get("filename", ""),
                                "page_number": page.get("page_number", slide_index + 1)
                            }
                        }
                        slides_data.append(slide_data)
                        slide_index += 1
            
            log.info(f"📊 [SG SLIDES] Created {len(slides_data)} slides from VLM data")
            
            # Group slides by document/subject for potential separate processing
            doc_groups = {}
            for slide in slides_data:
                doc_id = slide.get("_doc_meta", {}).get("doc_id", "unknown")
                if doc_id not in doc_groups:
                    doc_groups[doc_id] = []
                doc_groups[doc_id].append(slide)
            
            log.info(f"📚 [SG DOCS] Grouped slides into {len(doc_groups)} documents")
            
            # For now, process all slides together but include document metadata
            # Future enhancement: separate study guides per subject
            input_data = {
                "slides": slides_data,
                "CONFIG": {
                    "target_lang": "vi",
                    "translate_titles": True,
                    "bilingual_first_mention": True,
                    "preserve_acronyms": True,
                    "glossary": {
                        "preserve": [],
                        "translate": {}
                    }
                },
                # Add document metadata for subject-aware processing
                "_meta": {
                    "total_documents": len(doc_groups),
                    "document_files": [doc.get("filename", f"Document_{doc_id}") 
                                     for doc_id, doc in zip(doc_groups.keys(), vlm_parsed_full.get("documents", []))],
                    "slides_per_document": {str(doc_id): len(slides) for doc_id, slides in doc_groups.items()}
                }
            }
            
            msg_content = f"{sg_prompt}\n\nInput:\n{json.dumps(input_data, ensure_ascii=False)}"
            log.info(f"✅ [SG FORMAT] Using new structured prompt format")
            
            # Check if prompt is too long and truncate if necessary
            max_prompt_length = 100000  # ~25k tokens max
            if len(msg_content) > max_prompt_length:
                log.warning(f"⚠️ [SG SIZE] Prompt too long ({len(msg_content):,} chars), truncating...")
                
                # Truncate the content section while keeping structure
                input_json = json.dumps(input_data, ensure_ascii=False)
                if len(input_json) > max_prompt_length - len(sg_prompt) - 100:
                    # Truncate each document's content
                    truncated_docs = []
                    available_chars = (max_prompt_length - len(sg_prompt) - 1000) // len(input_data["documents"])
                    
                    for doc in input_data["documents"]:
                        truncated_doc = doc.copy()
                        if len(doc["content"]) > available_chars:
                            truncated_doc["content"] = doc["content"][:available_chars] + "...[TRUNCATED]"
                            log.info(f"🔪 [TRUNCATE] Doc {doc['id']} truncated from {len(doc['content']):,} to {len(truncated_doc['content']):,} chars")
                        truncated_docs.append(truncated_doc)
                    
                    input_data["documents"] = truncated_docs
                    msg_content = f"{sg_prompt}\n\nInput:\n{json.dumps(input_data, ensure_ascii=False)}"
                    log.info(f"✂️ [SG SIZE] Final prompt length: {len(msg_content):,} chars")
            
        except Exception as parse_error:
            log.error(f"❌ [SG PARSE] Failed to parse VLM data for new format: {parse_error}")
            log.exception("Full parse error details:")
            # Fallback to old format
            msg_content = f"Tạo một Study Guide chi tiết từ nội dung sau. Trả về JSON format.\n\nNỘI DUNG CẦN TẠO STUDY GUIDE:\n{raw_content}"
            log.warning("⚠️ [SG FORMAT] Using fallback legacy format")
        
        prompt_chars = len(msg_content)
        prompt_words = len(msg_content.split())
        
        log.info(f"📝 [SG PROMPT] Total prompt: {prompt_chars:,} chars, {prompt_words:,} words")
        
        msg = HumanMessage(content=msg_content)
        
        yield _ev("progress", stage="sg_step4", msg="🤖 Đang xử lý phản hồi từ AI", progress=0.8)
        
        # Track timing
        start_time = time.time()
        log.info("🚀 [SG REQUEST] Sending request to LLM...")
        
        # Get response from LLM with retry logic for JSON corruption
        sg_content = None
        max_retries = 3
        
        for attempt in range(max_retries):
            try:
                log.info(f"🔄 [RETRY] Attempt {attempt + 1}/{max_retries}")
                response = await llm.ainvoke([msg])
                
                # Calculate timing
                processing_time = time.time() - start_time
                log.info(f"⏱️ [SG TIMING] LLM response took {processing_time:.2f}s")
                
                sg_content = str(response.content)
                output_chars = len(sg_content)
                output_words = len(sg_content.split())
                
                log.info(f"📊 [SG OUTPUT] Generated: {output_chars:,} chars, {output_words:,} words")
                log.info(f"🔍 [SG RAW RESPONSE] First 500 chars: {sg_content[:500]}")
                log.info(f"🔍 [SG RAW RESPONSE] Last 500 chars: {sg_content[-500:]}")
                
                # Quick validation that response looks complete
                if len(sg_content) < 100:
                    raise Exception("Response too short, likely incomplete")
                
                # Check if response ends properly (not truncated)
                if not (sg_content.strip().endswith('}') or sg_content.strip().endswith('```')):
                    log.warning(f"⚠️ [VALIDATION] Response may be truncated, last 100 chars: {sg_content[-100:]}")
                    if attempt < max_retries - 1:
                        await asyncio.sleep(2)  # Wait before retry
                        continue
                
                break  # Success
                
            except Exception as ai_error:
                log.error(f"❌ [AI ERROR] Attempt {attempt + 1} failed: {str(ai_error)}")
                if attempt == max_retries - 1:
                    raise Exception(f"AI generation failed after {max_retries} attempts: {str(ai_error)}")
                await asyncio.sleep(2)  # Wait before retry
        
        if not sg_content:
            raise Exception("Failed to get valid AI response after retries")
        
        # Check if response looks like JSON
        if sg_content.strip().startswith('{') and sg_content.strip().endswith('}'):
            log.info("✅ [SG FORMAT CHECK] Response looks like JSON format")
        else:
            log.warning("⚠️ [SG FORMAT CHECK] Response doesn't look like JSON format")
        
        # Extract token usage if available
        input_tokens = 0
        output_tokens = 0
        
        if hasattr(response, 'usage_metadata') and response.usage_metadata:
            input_tokens = response.usage_metadata.get('input_tokens', 0)
            output_tokens = response.usage_metadata.get('output_tokens', 0)
        elif hasattr(response, 'response_metadata') and response.response_metadata:
            usage = response.response_metadata.get('token_usage', {})
            input_tokens = usage.get('prompt_tokens', 0)
            output_tokens = usage.get('completion_tokens', 0)
        
        # Log token usage and estimate cost
        total_tokens = input_tokens + output_tokens
        if total_tokens > 0:
            log.info(f"🔤 [SG TOKENS] Input: {input_tokens:,}, Output: {output_tokens:,}, Total: {total_tokens:,}")
            
            # Rough cost estimation (adjust rates as needed)
            if "gpt-4" in model_name.lower():
                input_cost = input_tokens * 0.00003  # $30/1M tokens
                output_cost = output_tokens * 0.00006  # $60/1M tokens
            else:  # GPT-3.5 or similar
                input_cost = input_tokens * 0.0000015  # $1.5/1M tokens  
                output_cost = output_tokens * 0.000002   # $2/1M tokens
            
            total_cost = input_cost + output_cost
            log.info(f"💰 [SG COST] Estimated: ${total_cost:.4f} (input: ${input_cost:.4f}, output: ${output_cost:.4f})")
            
            # Convert to VND for convenience
            vnd_cost = total_cost * 24000  # Rough USD to VND conversion
            log.info(f"💰 [SG COST] VND: ₫{vnd_cost:.0f}")
        else:
            log.warning("⚠️ [SG TOKENS] Token usage not available in response metadata")
        
        yield _ev("progress", stage="sg_step4", msg="✅ Hoàn thành Study Guide", progress=0.98)
        
        # Try to parse as JSON, if fails create a structured response
        try:
            # Clean up response format first
            cleaned_content = sg_content.strip()
            if cleaned_content.startswith('```json'):
                cleaned_content = cleaned_content.replace('```json', '').replace('```', '').strip()
            elif cleaned_content.startswith('```'):
                cleaned_content = cleaned_content.replace('```', '').strip()
            
            # Try to fix common JSON truncation issues
            if not cleaned_content.endswith('}'):
                log.warning(f"⚠️ [JSON CLEANUP] JSON seems truncated, attempting to fix...")
                # Find the last complete object by finding balanced braces
                brace_count = 0
                last_valid_pos = 0
                for i, char in enumerate(cleaned_content):
                    if char == '{':
                        brace_count += 1
                    elif char == '}':
                        brace_count -= 1
                        if brace_count == 0:
                            last_valid_pos = i + 1
                
                if last_valid_pos < len(cleaned_content):
                    log.info(f"🔧 [JSON CLEANUP] Truncating from position {last_valid_pos}")
                    cleaned_content = cleaned_content[:last_valid_pos]
                else:
                    # Try to close unclosed braces
                    open_braces = cleaned_content.count('{') - cleaned_content.count('}')
                    if open_braces > 0:
                        cleaned_content += '}' * open_braces
                        log.info(f"🔧 [JSON CLEANUP] Added {open_braces} closing braces")
            
            # Also fix unclosed arrays if needed
            open_brackets = cleaned_content.count('[') - cleaned_content.count(']')
            if open_brackets > 0:
                cleaned_content += ']' * open_brackets
                log.info(f"🔧 [JSON CLEANUP] Added {open_brackets} closing brackets")
            
            # Try to parse the cleaned content
            parsed_json = json.loads(cleaned_content)
            study_guide_json = cleaned_content
            log.info("✅ [SG FORMAT] Response is valid JSON after cleanup")
            
            # Validate that it's in the expected new format
            if not parsed_json.get("meta") or not isinstance(parsed_json.get("sections"), list):
                log.warning("⚠️ [SG FORMAT] JSON doesn't match expected new format, will structure")
                raise ValueError("Invalid JSON structure")
                
        except (json.JSONDecodeError, ValueError) as e:
            log.error(f"❌ [JSON ERROR] JSON parsing failed even after cleanup: {str(e)}")
            log.error(f"❌ [JSON ERROR] Problematic content length: {len(cleaned_content if 'cleaned_content' in locals() else sg_content)}")
            if 'cleaned_content' in locals():
                # Show where the error occurs
                try:
                    json.loads(cleaned_content)
                except json.JSONDecodeError as json_err:
                    error_pos = getattr(json_err, 'pos', 0)
                    log.error(f"❌ [JSON ERROR] Error at position {error_pos}: '{cleaned_content[max(0, error_pos-50):error_pos+50]}'")
            
            # If response is text or invalid structure, create a proper new format response
            log.warning(f"⚠️ [SG FORMAT] Response not proper JSON or structure, creating new format: {e}")
            
            # Try to extract some meaningful content if it's structured text
            sections = []
            if sg_content.strip():
                # Try different splitting strategies
                content_sections = []
                
                # Strategy 1: Split by double newlines
                if '\n\n' in sg_content:
                    content_sections = [s.strip() for s in sg_content.split('\n\n') if s.strip()]
                
                # Strategy 2: If no double newlines, split by single newlines and group
                if not content_sections:
                    lines = [line.strip() for line in sg_content.split('\n') if line.strip()]
                    current_section = []
                    for line in lines:
                        if len(line) < 80 and (line.isupper() or line.istitle() or 
                                              any(word in line.lower() for word in ['phần', 'chương', 'section', 'part'])):
                            if current_section:
                                content_sections.append('\n'.join(current_section))
                                current_section = []
                            current_section.append(line)
                        else:
                            current_section.append(line)
                    if current_section:
                        content_sections.append('\n'.join(current_section))
                
                # Strategy 3: If still no sections, treat as single section
                if not content_sections:
                    content_sections = [sg_content.strip()]
                
                log.info(f"📑 [SG FALLBACK] Created {len(content_sections)} sections from text response")
                
                for i, section_content in enumerate(content_sections):
                    if section_content:
                        # Try to extract title from first line
                        lines = section_content.split('\n')
                        section_title = f"Phần {i + 1}"
                        section_bullets = []
                        
                        if lines:
                            first_line = lines[0].strip()
                            if len(first_line) < 100 and (first_line.isupper() or first_line.istitle() or 
                                                         any(word in first_line.lower() for word in ['phần', 'chương', 'section'])):
                                section_title = first_line
                                content_lines = lines[1:]
                            else:
                                content_lines = lines
                            
                            # Create bullets from content lines
                            for line in content_lines:
                                clean_line = line.strip()
                                if clean_line and len(clean_line) > 10:  # Substantial content
                                    section_bullets.append({
                                        "text": clean_line,
                                        "mode": "copy",
                                        "state": "ok",
                                        "state_reasons": [],
                                        "src": []
                                    })
                        
                        sections.append({
                            "id": i,
                            "title": section_title,
                            "title_src": "",
                            "slides": [i],
                            "highlights": [],
                            "bullets": section_bullets,
                            "formulas": [],
                            "figures": [],
                            "examples": [],
                            "qa": [],
                            "notes": [],
                            "gaps": []
                        })
            
            # Create structured response in new format
            study_guide_data = {
                "meta": {
                    "source": "slides",
                    "slides_count": len(slides_data) if 'slides_data' in locals() else 0,
                    "generated_at": int(time.time()),  # Use timestamp instead of strftime with %f
                    "version": "SG/3.0"
                },
                "outline": [
                    {
                        "id": i,
                        "title": section["title"],
                        "title_src": "",
                        "slides": section["slides"],
                        "state": "ok",
                        "state_reasons": []
                    } for i, section in enumerate(sections)
                ],
                "sections": sections,
                "unresolved": {
                    "slides_with_empty_title": [],
                    "orphan_visuals": [],
                    "non_textual_math_detected": [],
                    "dropped_repeated_footer": False,
                    "notes": "Generated from text response due to JSON parsing issues"
                },
                "u": []
            }
            study_guide_json = json.dumps(study_guide_data, ensure_ascii=False)
        
        # Final statistics
        final_json_size = len(study_guide_json)
        log.info(f"📏 [SG FINAL] JSON size: {final_json_size:,} chars")
        log.info(f"🎉 [SG SUCCESS] Study Guide generation completed in {processing_time:.2f}s")
        
        # Store in cache for future use
        try:
            study_guide_data_for_cache = json.loads(study_guide_json)
            log.info(f"🔍 [SG CACHE SET] About to cache with VLM data length: {len(vlm_data)}")
            log.info(f"🔍 [SG CACHE SET] Study guide data keys: {list(study_guide_data_for_cache.keys())}")
            cache_hash = study_guide_cache.set(vlm_data, study_guide_data_for_cache, prompt_version)
            log.info(f"💾 [SG CACHE] Study Guide cached successfully with hash: {cache_hash}")
        except Exception as cache_error:
            log.warning(f"⚠️ [SG CACHE] Failed to cache Study Guide: {cache_error}")
            log.exception("Full cache error details:")
        
        # Yield both event types for compatibility
        yield _ev("progress", stage="sg_complete", msg="✅ Study Guide đã hoàn thành", progress=1.0)
        yield _ev("sg", data=study_guide_json)
        yield _ev("study_guide_complete", data=json.loads(study_guide_json))
        
    except Exception as e:
        log.exception("❌ [SG ERROR] Study Guide generation failed")
        yield _ev("error", data=f"Study Guide generation error: {str(e)}")