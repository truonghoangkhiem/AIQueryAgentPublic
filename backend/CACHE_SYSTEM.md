# LaTeX Cache System

Hệ thống cache cho LaTeX generation để tối ưu hóa hiệu suất khi download PDF.

## Tính năng

### ✨ Cache Tự động
- **Lần đầu**: Khi user click "Tải PDF", hệ thống chạy LaTeX Formatter Agent và cache kết quả
- **Lần tiếp theo**: Sử dụng LaTeX đã cache, không cần chạy agent lại
- **Content khác**: Tự động detect content thay đổi và regenerate

### ⚡ Performance Benefits
- **Tốc độ**: Giảm thời gian download PDF từ ~10-15 giây xuống ~2-3 giây
- **Tài nguyên**: Tiết kiệm API calls đến OpenRouter
- **UX**: User experience mượt mà hơn cho repeated downloads

### 🔧 Cache Management
- **Automatic**: Cache tự động expire sau 24 giờ
- **Manual**: Admin có thể clear cache qua API
- **Smart**: Hash-based key generation đảm bảo uniqueness

## Cách sử dụng

### Frontend
```typescript
// Normal PDF download (sử dụng cache)
handleDownloadPdf(false)

// Force regenerate (bỏ qua cache)
handleDownloadPdf(true)
```

### Backend API Endpoints

#### 1. Convert với Cache (Default)
```http
POST /api/convert-markdown-to-latex
Content-Type: application/json

{
  "markdownContent": "# Your markdown content..."
}
```

**Response:**
```json
{
  "latex": "\\documentclass[12pt,a4paper]{article}...",
  "from_cache": true
}
```

#### 2. Convert không Cache (Force Regenerate)
```http
POST /api/convert-markdown-to-latex-no-cache
Content-Type: application/json

{
  "markdownContent": "# Your markdown content..."
}
```

**Response:**
```json
{
  "latex": "\\documentclass[12pt,a4paper]{article}...",
  "from_cache": false
}
```

#### 3. Cache Statistics
```http
GET /api/cache/stats
```

**Response:**
```json
{
  "total_cache_files": 5,
  "valid_cache_files": 3,
  "expired_cache_files": 2
}
```

#### 4. Clear Cache
```http
DELETE /api/cache/clear
```

**Response:**
```json
{
  "message": "Cache cleared successfully"
}
```

## Implementation Details

### Cache Key Generation
```python
def _generate_cache_key(self, markdown_content: str) -> str:
    content_hash = hashlib.md5(markdown_content.encode('utf-8')).hexdigest()
    return f"latex_{content_hash}"
```

### Cache Storage Structure
```json
{
  "markdown_hash": "latex_566c9641d70df5ec709c16c9740903c5",
  "latex_content": "\\documentclass[12pt,a4paper]{article}...",
  "created_at": "2025-07-16T14:45:41.299238",
  "markdown_preview": "# Test content..."
}
```

### Cache Directory
```
backend/
├── cache/
│   ├── latex_566c9641d70df5ec709c16c9740903c5.json
│   ├── latex_7d865e959b2466918c9863afca942d0f.json
│   └── ...
```

## Workflow Comparison

### Before Cache System
```
User clicks "Tải PDF" 
→ Call LaTeX Formatter Agent (~8-12 seconds)
→ Generate LaTeX
→ Convert to PDF
→ Download

Total time: ~10-15 seconds every time
```

### With Cache System
```
First time:
User clicks "Tải PDF" 
→ Cache miss
→ Call LaTeX Formatter Agent (~8-12 seconds)
→ Generate LaTeX
→ Cache result
→ Convert to PDF
→ Download

Second time (same content):
User clicks "Tải PDF"
→ Cache hit
→ Use cached LaTeX (~0.1 seconds)
→ Convert to PDF
→ Download

Total time: ~2-3 seconds for repeated downloads
```

## Configuration

### Cache Settings
```python
# In latex_cache.py
LaTeXCache(
    cache_dir="cache",           # Cache directory
    cache_duration_hours=24      # Cache expiry time
)
```

### Environment Variables
```env
# No additional env vars needed
# Uses existing OPENROUTER_API_KEY
```

## Testing

### Manual Test
```bash
cd backend
python test_cache_workflow.py
```

### Cache Stats Check
```bash
curl http://localhost:8000/api/cache/stats
```

### Clear Cache
```bash
curl -X DELETE http://localhost:8000/api/cache/clear
```

## Benefits Summary

| Aspect | Before | After |
|--------|--------|-------|
| First download | ~10-15s | ~10-15s |
| Repeated downloads | ~10-15s | ~2-3s |
| API calls | Every time | First time only |
| User experience | Slow every time | Fast after first |
| Resource usage | High | Optimized |

## Notes

- Cache automatically expires after 24 hours
- Each unique markdown content gets its own cache entry
- Cache files are small (typically < 50KB each)
- System handles cache misses gracefully
- Frontend shows two download options: normal and force regenerate
