# Migration to Convex: Exam Storage System

## Tổng quan

Hệ thống đã được cập nhật để lưu trữ exam markdown và LaTeX files trên Convex thay vì file system local. Điều này mang lại những lợi ích:

- **Tính bền vững**: Dữ liệu được lưu trữ trên cloud, không bị mất khi restart server
- **Khả năng mở rộng**: Dễ dàng scale và quản lý từ nhiều instances
- **Đồng bộ hóa**: Frontend và backend cùng truy cập một nguồn dữ liệu
- **Backup tự động**: Convex tự động backup dữ liệu

## Các thay đổi đã thực hiện

### 1. Convex Schema (frontend/convex/schema.ts)
- Thêm bảng `examMarkdowns`: Lưu trữ exam metadata và markdown content
- Thêm bảng `examLatex`: Lưu trữ LaTeX content được generate từ markdown

### 2. Convex Functions
- `examMarkdowns.ts`: Các functions để quản lý exam markdown
- `examLatex.ts`: Các functions để quản lý LaTeX content

### 3. Backend Service (backend/services/convex_exam_service.py)
- Service layer để tích hợp với Convex functions
- Thay thế hoàn toàn `MarkdownCache` class

### 4. API Updates (backend/main.py)
- Tất cả exam management APIs đã được cập nhật để sử dụng Convex
- Backward compatibility được đảm bảo

## Cách thực hiện Migration

### Bước 1: Cập nhật Convex Schema

```bash
cd frontend
npx convex dev
```

Schema mới sẽ được deploy tự động khi bạn save file `schema.ts`.

### Bước 2: Chạy Migration Script

```bash
cd backend
python migrate_to_convex.py
```

Script này sẽ:
- Đọc tất cả files trong `cache/exam_markdown/`
- Đọc tất cả files trong `cache/exam_latex/`
- Upload dữ liệu lên Convex
- Báo cáo kết quả migration

### Bước 3: Test hệ thống

```bash
cd backend
python test_convex_exam.py
```

Script test sẽ kiểm tra:
- Basic CRUD operations
- LaTeX storage/retrieval
- API integration
- Data consistency

### Bước 4: Start lại Backend

```bash
cd backend
python main.py
```

Backend sẽ tự động sử dụng Convex thay vì file system.

## Verification

Sau khi migration, bạn có thể kiểm tra:

### 1. Trong Convex Dashboard
- Vào [Convex Dashboard](https://dashboard.convex.dev)
- Kiểm tra tables `examMarkdowns` và `examLatex`
- Xem số lượng records đã được migrate

### 2. Thông qua API
```bash
# List all exams
curl http://localhost:8000/api/exam-markdown/list

# Get exam stats
curl http://localhost:8000/api/exam-markdown/stats

# Get latest exam
curl http://localhost:8000/api/exam-markdown/latest
```

### 3. Frontend Integration
- Trang `/exams` sẽ hiển thị exams từ Convex
- Chức năng tạo exam mới sẽ lưu vào Convex
- LaTeX generation sẽ cache vào Convex

## Rollback Plan

Nếu cần rollback về file system:

### 1. Revert Backend Code
```bash
git checkout HEAD~1 -- backend/main.py
git checkout HEAD~1 -- backend/services/
```

### 2. Backup Convex Data (Optional)
```bash
# Export data from Convex (if needed)
python export_from_convex.py
```

### 3. Restart Services
```bash
cd backend && python main.py
```

## Troubleshooting

### Migration Errors
- **"NEXT_PUBLIC_CONVEX_URL not set"**: Đặt environment variable
- **"Exam already exists"**: Xóa data cũ trong Convex hoặc skip duplicates
- **Network errors**: Kiểm tra kết nối internet và Convex status

### Runtime Errors
- **Convex client errors**: Kiểm tra CONVEX_URL và permissions
- **Schema mismatch**: Deploy lại schema với `npx convex dev`
- **Function not found**: Đảm bảo đã deploy tất cả functions

### Performance Issues
- **Slow queries**: Kiểm tra indexes trong schema
- **Timeout errors**: Tăng timeout settings hoặc optimize queries

## Environment Variables

Đảm bảo các biến môi trường sau được set:

```bash
# Backend
NEXT_PUBLIC_CONVEX_URL=https://your-convex-deployment.convex.cloud

# Frontend (same URL)
NEXT_PUBLIC_CONVEX_URL=https://your-convex-deployment.convex.cloud
```

## Monitoring

### Convex Dashboard
- Monitor số lượng function calls
- Kiểm tra storage usage
- Xem logs và errors

### Application Logs
- Backend logs sẽ hiển thị Convex operations
- Frontend console sẽ show Convex connection status

## Backup Strategy

### Automatic (Convex)
- Convex tự động backup toàn bộ data
- Point-in-time recovery available
- Cross-region replication

### Manual Export (Optional)
```bash
# Tạo script export định kỳ
python export_convex_data.py --output backup_$(date +%Y%m%d).json
```

## Next Steps

1. **Monitor system for 24-48h** sau migration
2. **Delete old cache directories** nếu system ổn định:
   ```bash
   rm -rf cache/exam_markdown/
   rm -rf cache/exam_latex/
   ```
3. **Update documentation** với new workflows
4. **Train team** về Convex dashboard và monitoring

## Support

Nếu có vấn đề:
1. Check logs của both backend và Convex dashboard
2. Run test script để isolate issues
3. Refer to Convex documentation: https://docs.convex.dev
4. Rollback nếu cần thiết

---

**⚠️ Important**: Đảm bảo backup data trước khi migration và test thoroughly trong development environment trước khi apply to production.