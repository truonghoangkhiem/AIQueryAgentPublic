# backend/services/pdf_processor.py

import asyncio
import base64
import hashlib
import io
import math
import os
from typing import Dict, List, Tuple
from collections import Counter
from services.config import AI_CONFIG
from langchain_core.messages import HumanMessage
from langchain_openai import ChatOpenAI
from pdf2image import convert_from_bytes
from PIL import Image, ImageChops, ImageOps, ImageFilter, ImageStat

from .config import VLM_CONFIG
from .ppt_converter import convert_ppt_to_pdf, is_powerpoint_file
from .vlm_cache import vlm_file_cache
from .vlm_service import _ensure_vlm_service


# -------------------- Cost Tracking --------------------
# Global cost tracking variables
_total_input_tokens = 0
_total_output_tokens = 0
_total_cost = 0.0
_processed_pages = 0

def reset_cost_tracking():
    """Reset global cost tracking variables"""
    global _total_input_tokens, _total_output_tokens, _total_cost, _processed_pages
    _total_input_tokens = 0
    _total_output_tokens = 0
    _total_cost = 0.0
    _processed_pages = 0

def add_to_cost_tracking(input_tokens: int, output_tokens: int, cost: float):
    """Add tokens and cost to global tracking"""
    global _total_input_tokens, _total_output_tokens, _total_cost, _processed_pages
    _total_input_tokens += input_tokens
    _total_output_tokens += output_tokens
    _total_cost += cost
    _processed_pages += 1

def log_total_cost_summary():
    """Log total cost summary for the document"""
    global _total_input_tokens, _total_output_tokens, _total_cost, _processed_pages
    if _processed_pages > 0:
        avg_cost_per_page = _total_cost / _processed_pages
        print(f"\n💰 [TOTAL COST] Document Summary:")
        print(f"   📄 Pages processed: {_processed_pages}")
        print(f"   🔤 Total tokens: {_total_input_tokens + _total_output_tokens:,} (in: {_total_input_tokens:,}, out: {_total_output_tokens:,})")
        print(f"   💵 Total cost: ${_total_cost:.4f}")
        print(f"   📊 Avg per page: ${avg_cost_per_page:.4f}")
        
        # VND conversion (approximate)
        vnd_total = _total_cost * 24000  # ~24,000 VND per USD
        vnd_per_page = avg_cost_per_page * 24000
        print(f"   🇻🇳 Total (VND): ₫{vnd_total:.0f} (₫{vnd_per_page:.0f}/page)")

def calculate_vlm_cost(input_tokens: int, output_tokens: int) -> dict:
    """Calculate VLM cost based on token usage"""
    # Pricing for GPT-4o-mini (per 1M tokens)
    INPUT_COST_PER_1M = 0.4  # $0.4 per 1M input tokens
    OUTPUT_COST_PER_1M = 1.6  # $1.6 per 1M output tokens
    
    input_cost = (input_tokens / 1_000_000) * INPUT_COST_PER_1M
    output_cost = (output_tokens / 1_000_000) * OUTPUT_COST_PER_1M
    total_cost = input_cost + output_cost
    
    return {
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "input_cost": input_cost,
        "output_cost": output_cost,
        "total_cost": total_cost
    }

def get_total_cost() -> dict:
    """Get current total cost tracking summary"""
    global _total_input_tokens, _total_output_tokens, _total_cost, _processed_pages
    return {
        "usd": _total_cost,
        "vnd": _total_cost * 25000,
        "input_tokens": _total_input_tokens,
        "output_tokens": _total_output_tokens,
        "total_tokens": _total_input_tokens + _total_output_tokens,
        "pages": _processed_pages
    }

def log_vlm_cost(page_num: int, cost_info: dict):
    """Log VLM cost information and add to global tracking"""
    # Add to global tracking
    add_to_cost_tracking(
        cost_info['input_tokens'], 
        cost_info['output_tokens'], 
        cost_info['total_cost']
    )
    
    # Log individual page cost
    print(f"💰 [COST] Page {page_num}: "
          f"${cost_info['total_cost']:.4f} "
          f"(in: {cost_info['input_tokens']}, out: {cost_info['output_tokens']}) "
          f"[${cost_info['input_cost']:.4f} + ${cost_info['output_cost']:.4f}]")


# -------------------- Sizes / Concurrency --------------------
RENDER_LONG_EDGE = VLM_CONFIG.get("RENDER_LONG_EDGE", 1152)  # đồng bộ render & resize
HI_DETAIL_LONG_EDGE = VLM_CONFIG.get("HI_DETAIL_LONG_EDGE", 1408)
SEM = asyncio.Semaphore(VLM_CONFIG.get("MAX_CONCURRENCY", 6))

# Nén WEBP để giảm băng thông gửi ảnh base64 (không ảnh hưởng token input của VLM)
USE_WEBP = VLM_CONFIG.get("USE_WEBP", True)
WEBP_QUALITY = VLM_CONFIG.get("WEBP_QUALITY", 88)

# -------------------- Utilities --------------------
def detect_needs_hi_detail(image: Image.Image, complexity_threshold: float = 0.30) -> bool:
    """Ước lượng độ phức tạp trang để quyết định render hi-detail."""
    small = image.resize((200, 200), Image.Resampling.LANCZOS).convert("L")

    # Edge density
    edges = small.filter(ImageFilter.FIND_EDGES)
    edge_pixels = list(edges.getdata())
    edge_density = sum(1 for p in edge_pixels if p > 30) / len(edge_pixels)

    # Texture complexity (variance theo lưới 10x10)
    pixels = list(small.getdata())
    w, h = small.size
    variances = []
    for gx in range(10):
        for gy in range(10):
            x0, y0 = gx * w // 10, gy * h // 10
            x1, y1 = (gx + 1) * w // 10, (gy + 1) * h // 10
            cell = [pixels[y * w + x] for y in range(y0, y1) for x in range(x0, x1)]
            if len(cell) > 1:
                m = sum(cell) / len(cell)
                var = sum((p - m) ** 2 for p in cell) / len(cell)
                variances.append(var)
    avg_var = (sum(variances) / len(variances)) if variances else 0.0
    texture_complexity = min(avg_var / 5000.0, 1.0)

    score = edge_density * 0.7 + texture_complexity * 0.3
    return score > complexity_threshold

def autotrim_whitespace(im: Image.Image, bg_color=None, thresh: int = 24, pad: int = 4) -> Image.Image:
    """Cắt nền nhạt/viền trắng an toàn (fallback nếu 4 góc khác màu)."""
    if im.mode != "RGB":
        im = im.convert("RGB")

    # Auto-detect background từ 4 góc
    if bg_color is None:
        w, h = im.size
        corners = [im.getpixel((0, 0)), im.getpixel((w - 1, 0)),
                   im.getpixel((0, h - 1)), im.getpixel((w - 1, h - 1))]
        cnt = Counter(corners)
        bg_color, freq = cnt.most_common(1)[0]
        if freq == 1:
            # 4 góc khác nhau -> fallback trắng
            bg_color = (255, 255, 255)

    bg = Image.new("RGB", im.size, bg_color)
    diff = ImageChops.difference(im, bg)
    mask = diff.convert("L").point(lambda p: 255 if p > thresh else 0)
    bbox = mask.getbbox()
    if not bbox:
        return im
    im = im.crop(bbox)
    return ImageOps.expand(im, border=pad, fill=bg_color) if pad > 0 else im

def downscale_long_edge_no_pad(image: Image.Image, max_long_edge: int, trim_whitespace: bool = True) -> Image.Image:
    """Resize theo long-edge, optimized cho OpenAI token system."""
    im = autotrim_whitespace(image) if trim_whitespace else image
    w, h = im.size
    long_edge = max(w, h)
    
    if long_edge <= max_long_edge:
        # Vẫn optimize cho tile system ngay cả khi không cần downscale
        return optimize_for_openai_tiles(im)
    
    # Downscale thông thường
    s = max_long_edge / float(long_edge)
    nw, nh = max(1, int(round(w * s))), max(1, int(round(h * s)))
    resized = (im if im.mode == "RGB" else im.convert("RGB")).resize((nw, nh), Image.Resampling.LANCZOS)
    
    # Optimize cho OpenAI tile system
    return optimize_for_openai_tiles(resized)


def optimize_for_openai_tiles(image: Image.Image) -> Image.Image:
    """
    Safe optimizer for OpenAI 512-tiling. Không ép giảm quá mức.
    Bật/tắt bằng VLM_CONFIG['DISABLE_TOKEN_OPT'].
    """
    if VLM_CONFIG.get("DISABLE_TOKEN_OPT", True):
        return image

    # Nếu muốn bật tối ưu: chỉ giảm nhẹ khi tiết kiệm tiles *và*
    # short edge vẫn >= 900 px và scale không < 0.75
    w, h = image.size
    short = min(w, h)
    if short < 900:
        return image

    cur_tx = math.ceil(w / 512)
    cur_ty = math.ceil(h / 512)
    cur_tiles = cur_tx * cur_ty

    # thử giảm về nấc tile thấp hơn gần nhất (giữ tỉ lệ)
    target_w = max(512, (cur_tx - 1) * 512) if cur_tx > 1 else w
    target_h = max(512, (cur_ty - 1) * 512) if cur_ty > 1 else h
    sf = min(target_w / w, target_h / h)
    if sf < 0.75:
        return image

    nw, nh = int(w * sf), int(h * sf)
    if min(nw, nh) < 900:
        return image

    optimized = (image if image.mode == "RGB" else image.convert("RGB")).resize((nw, nh), Image.Resampling.LANCZOS)
    new_tiles = math.ceil(nw / 512) * math.ceil(nh / 512)
    if new_tiles < cur_tiles:
        print(f"    🎯 [SAFE TOKEN OPT] {w}×{h} ({cur_tiles} tiles) → {nw}×{nh} ({new_tiles} tiles)")
        return optimized
    return image


def _encode_image_base64(im: Image.Image) -> Tuple[str, str]:
    """Mã hoá ảnh thành base64 data URL (WEBP hoặc PNG)."""
    buf = io.BytesIO()
    if USE_WEBP:
        im.save(buf, format="WEBP", quality=WEBP_QUALITY)
        mime = "image/webp"
    else:
        im.save(buf, format="PNG")
        mime = "image/png"
    img_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
    return img_b64, mime


# -------------------- Tiling helpers (NEW) --------------------
def _grayscale_var(im: Image.Image) -> float:
    """Calculate grayscale variance to rank tile complexity."""
    g = ImageOps.grayscale(im)
    stat = ImageStat.Stat(g)
    return stat.var[0]

def _rank_tiles_by_detail(img: Image.Image, tile_w: int, tile_h: int, overlap: float) -> List[Tuple[Image.Image, Tuple[int,int,int,int]]]:
    """Smart tiling: rank crops by detail level for multi-image VLM input."""
    w, h = img.size
    step_x = max(1, int(tile_w * (1 - overlap)))
    step_y = max(1, int(tile_h * (1 - overlap)))
    cand: List[Tuple[float, Image.Image, Tuple[int,int,int,int]]] = []
    
    # Regular grid tiles
    for y in range(0, max(1, h - tile_h + 1), step_y):
        for x in range(0, max(1, w - tile_w + 1), step_x):
            box = (x, y, min(x + tile_w, w), min(y + tile_h, h))
            crop = img.crop(box)
            cand.append((_grayscale_var(crop), crop, box))
    
    # Ensure coverage of right and bottom edges
    last_x = max(0, w - tile_w)
    last_y = max(0, h - tile_h)
    for y in range(0, max(1, h - tile_h + 1), step_y):
        box = (last_x, y, w, min(y + tile_h, h))
        cand.append((_grayscale_var(img.crop(box)), img.crop(box), box))
    for x in range(0, max(1, w - tile_w + 1), step_x):
        box = (x, last_y, min(x + tile_w, w), h)
        cand.append((_grayscale_var(img.crop(box)), img.crop(box), box))
    box = (last_x, last_y, w, h)
    cand.append((_grayscale_var(img.crop(box)), img.crop(box), box))

    # Rank by detail & dedup by bbox
    cand.sort(key=lambda t: t[0], reverse=True)
    seen, out = set(), []
    for _, cimg, box in cand:
        if box not in seen:
            seen.add(box)
            out.append((cimg, box))
    return out


def _parse_vlm_json_response(raw_response, page_num):
    """Parse JSON response from VLM and format it properly"""
    try:
        # Try to parse as JSON
        import json
        response_data = json.loads(raw_response.strip())
        
        # Check for violation flag
        if isinstance(response_data, dict) and response_data.get("violation"):
            return "⚠️ VLM detected violation - content may contain assumptions"
        
        # Handle empty/minimal response
        if isinstance(response_data, dict):
            # Check if response is essentially empty
            m_data = response_data.get('m', {})
            v_data = response_data.get('v', [])
            v_img_data = response_data.get('v_img', [])
            vi_data = response_data.get('vi', [])
            u_data = response_data.get('u', [])
            
            # If all fields are empty, return minimal message
            is_empty = (
                not any(v for v in m_data.values() if v) if isinstance(m_data, dict) else not m_data
            ) and not v_data and not v_img_data and not vi_data and not u_data
            
            if is_empty:
                return "📄 Empty slide or no readable content detected"
        
        # Structure the output based on new VLM format
        formatted_output = []
        
        if isinstance(response_data, dict):
            # Handle new structured JSON response format
            # m: metadata {t: title, hl: highlights, ct: content type, layout: layout}
            if 'm' in response_data:
                metadata = response_data['m']
                if isinstance(metadata, dict):
                    if metadata.get('t'):  # title
                        formatted_output.append(f"**Title:** {metadata['t']}")
                    if metadata.get('ct'):  # content type
                        formatted_output.append(f"**Content Type:** {metadata['ct']}")
                    if metadata.get('layout'):  # layout
                        formatted_output.append(f"**Layout:** {metadata['layout']}")
                    if metadata.get('hl') and isinstance(metadata['hl'], list):  # highlights
                        if metadata['hl']:
                            formatted_output.append(f"**Highlights:** {', '.join(metadata['hl'])}")
            
            # v: text content array (visual text lines on background)
            if 'v' in response_data and isinstance(response_data['v'], list):
                text_lines = response_data['v']
                if text_lines:
                    # Join lines preserving structure
                    text_content = '\n'.join(str(line) for line in text_lines if line)
                    if text_content.strip():
                        formatted_output.append(f"**Text Content (Background):**\n{text_content}")
            
            # v_img: OCR text lines inside visuals
            if 'v_img' in response_data and isinstance(response_data['v_img'], list):
                v_img_data = response_data['v_img']
                if v_img_data:
                    ocr_sections = []
                    for ocr_item in v_img_data:
                        if isinstance(ocr_item, dict):
                            vi_id = ocr_item.get('vi_id', 'unknown')
                            lines = ocr_item.get('lines', [])
                            if lines:
                                ocr_text = '\n'.join(str(line) for line in lines if line)
                                if ocr_text.strip():
                                    ocr_sections.append(f"Visual {vi_id}: {ocr_text}")
                    
                    if ocr_sections:
                        formatted_output.append(f"**OCR Text (Inside Images):**\n" + '\n'.join(f"- {section}" for section in ocr_sections))
            
            # vi: visual elements array [{id, type, d, pos, bbox}]
            if 'vi' in response_data and isinstance(response_data['vi'], list):
                visual_elements = response_data['vi']
                if visual_elements:
                    visual_descriptions = []
                    for elem in visual_elements:
                        if isinstance(elem, dict):
                            elem_id = elem.get('id', 'unknown')
                            elem_type = elem.get('type', 'unknown')
                            desc = elem.get('d', '')
                            pos = elem.get('pos', '')
                            bbox = elem.get('bbox', [])
                            
                            if desc:
                                # Build description with all available info
                                parts = [f"[{elem_id}] {elem_type}: {desc}"]
                                if pos:
                                    parts.append(f"position: {pos}")
                                if bbox and len(bbox) == 4:
                                    bbox_str = f"bbox: [{bbox[0]:.3f}, {bbox[1]:.3f}, {bbox[2]:.3f}, {bbox[3]:.3f}]"
                                    parts.append(bbox_str)
                                
                                visual_descriptions.append(" | ".join(parts))
                    
                    if visual_descriptions:
                        formatted_output.append(f"**Visual Elements:**\n" + '\n'.join(f"- {desc}" for desc in visual_descriptions))
            
            # u: unreadable/issues array
            if 'u' in response_data and isinstance(response_data['u'], list):
                issues = response_data['u']
                if issues:
                    formatted_output.append(f"**Issues:** {', '.join(str(issue) for issue in issues)}")
        
        # If we got structured data, return it formatted
        if formatted_output:
            return "\n\n".join(formatted_output)
        
        # If no formatted output but valid JSON, check if it's the minimal format
        if isinstance(response_data, dict):
            return "📄 Empty slide or no readable content detected"
        
        # Fallback: if JSON parsed but no expected structure, use raw content
        return str(response_data)
        
    except json.JSONDecodeError:
        # If not valid JSON, return raw response with warning
        print(f"⚠️  Page {page_num}: VLM returned non-JSON response, using raw output")
        return raw_response
    except Exception as e:
        # Handle any other parsing errors
        print(f"⚠️  Page {page_num}: Error parsing VLM response: {e}")
        return raw_response


# -------------------- Main APIs --------------------
async def process_file_and_describe_images(file_blob: bytes, filename: str = "") -> str:
    """Xử lý 1 file (PDF/PPT). Có cache theo SHA256 của file gốc."""
    
    # Debug: Check type and ensure it's bytes
    if not isinstance(file_blob, bytes):
        print(f"❌ [ERROR] file_blob is not bytes, got {type(file_blob)}")
        if isinstance(file_blob, str):
            file_blob = file_blob.encode('utf-8')
        else:
            raise ValueError(f"Expected bytes or str, got {type(file_blob)}")
    
    original_hash = hashlib.sha256(file_blob).hexdigest()
    
    # Check file cache first - pass file_blob not hash
    cached_result = vlm_file_cache.get(file_blob)
    if cached_result:
        print(f"✅ [CACHE HIT] {filename} ({original_hash[:10]}...)")
        return cached_result

    print(f"➡️ [CACHE MISS] {filename} ({original_hash[:10]}...), processing...")
    try:
        if is_powerpoint_file(filename):
            print(f"🎯 [PPT] Detected: {filename} -> converting to PDF...")
            pdf_blob = convert_ppt_to_pdf(file_blob, filename)
            print(f"✅ [PPT] Converted to PDF ({len(pdf_blob)} bytes)")
        else:
            print(f"📄 [PDF] Processing: {filename}")
            pdf_blob = file_blob
    except Exception as e:
        err = f"Error converting PowerPoint file '{filename}': {e}"
        print(f"❌ [PPT] {err}")
        return err

    try:
        final_content = await _process_pdf_blob(pdf_blob)
        # Store to file cache with new format (vlm_result + filename)
        vlm_file_cache.set(file_blob, final_content, filename)
        return final_content
    except Exception as e:
        err = f"Error processing PDF: {e}"
        print(f"❌ [PDF] {err}")
        return err


async def _process_pdf_blob(pdf_blob: bytes, enable_hi_detail: bool = True) -> str:
    """Render PDF -> tối ưu ảnh -> mô tả từng trang bằng VLM với batch processing."""
    # Reset cost tracking for this document
    reset_cost_tracking()
    
    # Debug: Check type and ensure it's bytes
    if not isinstance(pdf_blob, bytes):
        print(f"❌ [ERROR] pdf_blob is not bytes, got {type(pdf_blob)}")
        if isinstance(pdf_blob, str):
            pdf_blob = pdf_blob.encode('utf-8')
        else:
            raise ValueError(f"Expected bytes or str, got {type(pdf_blob)}")
    
    # Tạo 1 client dùng chung
    if not VLM_CONFIG.get("VLM_MODEL") or not VLM_CONFIG.get("VLM_PROMPT"):
        return "Lỗi: Server chưa được cấu hình với OpenAI API key."

    vlm_client = ChatOpenAI(
        api_key=AI_CONFIG["OPENAI_API_KEY"],
        model=VLM_CONFIG["VLM_MODEL"],
        temperature=VLM_CONFIG["VLM_TEMPERATURE"],
        max_tokens=VLM_CONFIG["VLM_MAX_TOKENS"],
        model_kwargs={
            "response_format": {"type": "json_object"}  # Enable JSON mode
        } if VLM_CONFIG.get("VLM_JSON_MODE", False) else {}
    )

    try:
        images = convert_from_bytes(pdf_blob, timeout=200, size=RENDER_LONG_EDGE)
        total_pages = len(images)
        print(f"🖼️ [RENDER] long-edge={RENDER_LONG_EDGE}px, pages={total_pages}")
        
        # Batch processing để tránh overwhelm rate limits
        batch_size = VLM_CONFIG.get("BATCH_SIZE", 30)
        if total_pages > batch_size:
            print(f"📦 [BATCH] Large PDF detected, processing in batches of {batch_size}")
            
        hi_detail_pages: List[int] = []
        if enable_hi_detail:
            for i, img in enumerate(images):
                if detect_needs_hi_detail(img):
                    hi_detail_pages.append(i)
            if hi_detail_pages:
                print(f"🔍 [HI-DETAIL] Pages: {[p+1 for p in hi_detail_pages]}")
                # Re-render CHỈ những trang cần
                for page_idx in hi_detail_pages:
                    hi_imgs = convert_from_bytes(
                        pdf_blob, timeout=200,
                        size=HI_DETAIL_LONG_EDGE,
                        first_page=page_idx + 1, last_page=page_idx + 1
                    )
                    if hi_imgs:
                        images[page_idx] = hi_imgs[0]
                        print(f"  📈 Page {page_idx+1} -> {HI_DETAIL_LONG_EDGE}px")
    except Exception as e:
        raise Exception(f"Error converting PDF to images: {e}")

    async def describe_page_with_retry(i: int, image: Image.Image) -> str:
        """Describe a page with retry logic for slide-level failures"""
        max_slide_retries = VLM_CONFIG.get("MAX_SLIDE_RETRIES", 3)
        base_delay = VLM_CONFIG.get("SLIDE_RETRY_DELAY", 2)
        last_error = None
        
        for attempt in range(max_slide_retries):
            try:
                result = await describe_page_internal(i, image)
                if attempt > 0:
                    print(f"  ✅ [RETRY SUCCESS] Page {i+1} succeeded on attempt {attempt+1}")
                return result
            except Exception as e:
                last_error = e
                print(f"  ⚠️ [SLIDE RETRY] Page {i+1} failed on attempt {attempt+1}/{max_slide_retries}: {e}")
                
                if attempt < max_slide_retries - 1:  # Not the last attempt
                    wait_time = (attempt + 1) * base_delay  # 2s, 4s, 6s
                    print(f"  ⏳ [SLIDE RETRY] Page {i+1} waiting {wait_time}s before retry...")
                    await asyncio.sleep(wait_time)
        
        # All retries failed
        print(f"  ❌ [SLIDE FAILED] Page {i+1} failed after {max_slide_retries} attempts")
        return f"--- Page {i+1} Description ---\nSlide processing failed after {max_slide_retries} retries: {str(last_error)}"

    async def describe_page_internal(i: int, image: Image.Image) -> str:
        # Toàn bộ call vào trong semaphore để thật sự giới hạn concurrency
        try:
            async with SEM:
                try:
                    current_max_edge = HI_DETAIL_LONG_EDGE if enable_hi_detail and i in hi_detail_pages else RENDER_LONG_EDGE
                    optimized = downscale_long_edge_no_pad(image, max_long_edge=current_max_edge, trim_whitespace=True)
                    detail_mode = "hi-detail" if enable_hi_detail and i in hi_detail_pages else "standard"
                    print(f"  📏 [OPTIMIZE] Page {i+1}: {image.size} -> {optimized.size} ({detail_mode})")

                    # Build danh sách ảnh: full + các crop top-k khi trang phức tạp
                    imgs_to_send: List[Tuple[str, str]] = []  # (b64, mime)

                    # 1) full page trước
                    full_b64, full_mime = _encode_image_base64(optimized)
                    imgs_to_send.append((full_b64, full_mime))

                    # 2) nếu trang phức tạp (hoặc là hi_detail_page) → thêm crop
                    need_tiles = (enable_hi_detail and i in hi_detail_pages) or detect_needs_hi_detail(image)
                    if need_tiles:
                        tile_w, tile_h = VLM_CONFIG.get("TILE_SIZE", (1280, 1280))
                        overlap = VLM_CONFIG.get("TILE_OVERLAP", 0.22)
                        pick_top = VLM_CONFIG.get("PICK_TOP_TILES", 5)

                        # cắt từ ảnh tối ưu (đã trim + scale)
                        ranked = _rank_tiles_by_detail(optimized, tile_w, tile_h, overlap)
                        for cimg, _ in ranked[:pick_top]:
                            cb64, cmime = _encode_image_base64(cimg)
                            imgs_to_send.append((cb64, cmime))

                    # 3) giới hạn số ảnh gửi
                    max_imgs = max(1, VLM_CONFIG.get("MAX_IMAGES_PER_PAGE", 6))
                    imgs_to_send = imgs_to_send[:max_imgs]

                    # 4) Gọi VLM qua LangChain service với nhiều ảnh
                    print(f"  🖼️ [MULTI-IMG] Page {i+1}: Sending {len(imgs_to_send)} images ({len(imgs_to_send)-1} crops)")

                    # Extract base64 data for VLM service
                    image_data = [b64_data for b64_data, _ in imgs_to_send]
                    
                    # Create multimodal message với VLM service
                    vlm_service = _ensure_vlm_service()
                    vlm_message = vlm_service.vlm.create_multimodal_message(
                        VLM_CONFIG["VLM_PROMPT"],
                        image_data
                    )

                    # THÊM retry logic cho rate limits
                    max_retries = VLM_CONFIG.get("MAX_RETRIES", 5)
                    for attempt in range(max_retries):
                        try:
                            # Use VLM service with retry logic  
                            result = await vlm_service.vlm._agenerate([vlm_message])
                            raw_response = result.generations[0].message.content
                            
                            # Extract token usage for cost calculation (if available)
                            input_tokens = 0
                            output_tokens = 0
                            if hasattr(result, 'llm_output') and result.llm_output:
                                token_usage = result.llm_output.get('token_usage', {})
                                input_tokens = token_usage.get('prompt_tokens', 0)
                                output_tokens = token_usage.get('completion_tokens', 0)
                            
                            # Calculate and log cost
                            if input_tokens > 0 or output_tokens > 0:
                                cost_info = calculate_vlm_cost(input_tokens, output_tokens)
                                log_vlm_cost(i+1, cost_info)
                            else:
                                print(f"⚠️  [COST] Page {i+1}: Token usage not available")
                            
                            # Parse JSON response from VLM
                            description = _parse_vlm_json_response(raw_response, i+1)
                            
                            # THÊM delay sau mỗi successful request để tránh rate limit
                            if VLM_CONFIG.get("RATE_LIMIT_DELAY", 0) > 0:
                                await asyncio.sleep(VLM_CONFIG["RATE_LIMIT_DELAY"])
                            
                            return f"--- Page {i+1} Description ---\n{description}"
                        
                        except Exception as retry_e:
                            if "rate_limit" in str(retry_e).lower() or "429" in str(retry_e):
                                wait_time = (attempt + 1) * 3  # Exponential backoff: 3s, 6s, 9s, 12s, 15s
                                print(f"  ⏳ [RATE LIMIT] Page {i+1} hit rate limit, waiting {wait_time}s (attempt {attempt+1}/{max_retries})")
                                await asyncio.sleep(wait_time)
                                if attempt == max_retries - 1:
                                    print(f"  ❌ [RATE LIMIT] Page {i+1} failed after {max_retries} retries")
                                    return f"--- Page {i+1} Description ---\nRate limit exceeded - skipped after retries"
                            else:
                                # Non-rate-limit error, re-raise
                                raise retry_e
                                
                except Exception as page_e:
                    print(f"  ❌ [PAGE] Error page {i+1}: {page_e}")
                    return f"--- Page {i+1} Description ---\nError processing this page: {str(page_e)}"
        except asyncio.CancelledError:
            print(f"  🛑 [CANCELLED] Page {i+1} processing cancelled")
            return f"--- Page {i+1} Description ---\nProcessing cancelled"
        except Exception as outer_e:
            print(f"  ❌ [OUTER ERROR] Page {i+1}: {outer_e}")
            return f"--- Page {i+1} Description ---\nOuter error: {str(outer_e)}"

    # BATCH PROCESSING cho large PDFs
    total_pages = len(images)
    batch_size = VLM_CONFIG.get("BATCH_SIZE", 30)
    all_results = []
    
    if total_pages > batch_size:
        # Process in batches để tránh rate limit
        print(f"📦 [BATCH] Processing {total_pages} pages in batches of {batch_size}")
        
        for batch_start in range(0, total_pages, batch_size):
            batch_end = min(batch_start + batch_size, total_pages)
            batch_images = images[batch_start:batch_end]
            
            print(f"  🔄 [BATCH] Processing pages {batch_start+1}-{batch_end}")
            
            tasks = [describe_page_with_retry(batch_start + i, img) for i, img in enumerate(batch_images)]
            batch_results = await asyncio.gather(*tasks, return_exceptions=True)
            
            # Convert exceptions to error messages
            for i, result in enumerate(batch_results):
                if isinstance(result, Exception):
                    page_num = batch_start + i + 1
                    batch_results[i] = f"--- Page {page_num} Description ---\nBatch processing error: {str(result)}"
            
            all_results.extend(batch_results)
            
            # Delay giữa các batches để rate limit recovery
            if batch_end < total_pages:
                batch_delay = VLM_CONFIG.get("RATE_LIMIT_DELAY", 1.5)
                print(f"  ⏳ [BATCH] Waiting {batch_delay}s before next batch...")
                await asyncio.sleep(batch_delay)
    else:
        # Normal processing cho PDFs nhỏ
        tasks = [describe_page_with_retry(i, img) for i, img in enumerate(images)]
        all_results = await asyncio.gather(*tasks, return_exceptions=True)
        
        # Convert exceptions to error messages
        for i, result in enumerate(all_results):
            if isinstance(result, Exception):
                all_results[i] = f"--- Page {i+1} Description ---\nProcessing error: {str(result)}"
    
    # Log total cost summary
    log_total_cost_summary()
    
    return "\n\n".join(str(result) for result in all_results)


async def process_multiple_files_and_describe_images(file_data: List[Tuple[bytes, str]]) -> str:
    """Điều phối xử lý nhiều file song song, có cache theo file gốc."""
    print(f"➡️ [Multi-File] {len(file_data)} file(s)")
    for i, (_, fname) in enumerate(file_data):
        print(f"  📁 File {i+1}: {fname} ({'PowerPoint' if is_powerpoint_file(fname) else 'PDF'})")

    contents = await asyncio.gather(*[process_file_and_describe_images(b, n) for b, n in file_data])
    print("✅ [Multi-File] Done.")
    combined = "\n\n".join(
        f"--- Start of Document {i+1} ({file_data[i][1]}) ---\n{c}\n--- End of Document {i+1} ---"
        for i, c in enumerate(contents)
    )
    return combined


