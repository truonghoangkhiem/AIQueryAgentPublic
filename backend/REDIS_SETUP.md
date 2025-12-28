# Redis Cache Setup Guide

Hệ thống VLM Cache hiện đã được cập nhật để sử dụng Redis thay vì file cache trên local. Dưới đây là hướng dẫn setup Redis:

## 1. Tùy chọn Local Redis (Development)

### Windows (Recommended - WSL2)
```bash
# Cài đặt WSL2 và Ubuntu
wsl --install

# Trong WSL2, cài đặt Redis
sudo apt update
sudo apt install redis-server

# Start Redis server
sudo service redis-server start

# Test Redis
redis-cli ping
# Phải trả về: PONG
```

### Windows (Docker - Alternative)
```bash
# Cài đặt Docker Desktop
# Chạy Redis container
docker run -d --name redis-cache -p 6379:6379 redis:7-alpine

# Test Redis
docker exec -it redis-cache redis-cli ping
```

## 2. Tùy chọn Cloud Redis (Production)

### Redis Cloud (Recommended)
1. Đăng ký tại: https://redis.com/try-free/
2. Tạo free database (30MB)
3. Lấy connection string và cập nhật `.env`

### AWS ElastiCache
1. Tạo ElastiCache cluster
2. Chọn Redis engine
3. Cấu hình security group
4. Lấy endpoint và cập nhật `.env`

### Google Cloud Memorystore
1. Tạo Redis instance
2. Cấu hình VPC network
3. Lấy IP address và cập nhật `.env`

## 3. Cấu hình Environment Variables

Tạo hoặc cập nhật file `.env` trong thư mục `backend/`:

```env
# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_DB=0
REDIS_PASSWORD=
VLM_CACHE_TTL=86400

# Cho Redis Cloud/Production:
# REDIS_HOST=your-redis-host.cloud.redislabs.com
# REDIS_PORT=12345
# REDIS_PASSWORD=your-secure-password
```

## 4. Test Redis Connection

Chạy test script để kiểm tra kết nối:

```bash
cd backend
python test_redis_cache.py
```

Kết quả mong đợi:
- `[VLM Redis Cache] Connected to Redis at localhost:6379`
- Tất cả tests PASSED

## 5. Fallback System

Hệ thống có fallback mechanism:
- Nếu Redis không khả dụng → tự động chuyển về file cache
- Không ảnh hưởng đến functionality
- Log sẽ hiển thị fallback status

## 6. Monitoring & Management

### Redis CLI Commands
```bash
# Kết nối Redis CLI
redis-cli

# Xem tất cả VLM cache keys
KEYS vlm_cache:*

# Xem thông tin key
TTL vlm_cache:your-hash-here

# Xóa tất cả VLM cache
DEL vlm_cache:*

# Xem memory usage
INFO memory
```

### Cache Management API
Hệ thống cung cấp API endpoints:
- `GET /vlm-cache-info` - Xem thông tin cache
- `DELETE /clear-vlm-cache` - Xóa cache

## 7. Performance Benefits

### Redis vs File Cache:
- **Speed**: Redis nhanh hơn 10-100x
- **Concurrency**: Hỗ trợ multiple processes
- **Memory**: Cache in-memory thay vì disk
- **Scalability**: Có thể scale horizontal
- **TTL**: Tự động expire old entries

### Recommended Settings:
- **TTL**: 24h (86400s) cho production
- **Memory**: 100MB-1GB tùy usage
- **Eviction**: `allkeys-lru` policy

## 8. Troubleshooting

### Connection Issues:
```bash
# Check Redis is running
redis-cli ping

# Check port
netstat -tulpn | grep 6379

# Check Redis logs
sudo journalctl -u redis
```

### Common Errors:
- `Connection refused` → Redis server chưa start
- `Auth failed` → Sai password
- `Timeout` → Network issue hoặc Redis overloaded

## 9. Security (Production)

```env
# Enable password authentication
REDIS_PASSWORD=your-secure-password-here

# Use SSL/TLS for cloud connections
REDIS_SSL=true
```

## 10. Migration từ File Cache

Không cần migration - hệ thống sẽ tự động:
1. Tạo cache entries mới trong Redis
2. File cache cũ vẫn tồn tại
3. Có thể xóa `cache/vlm/` folder sau khi confirm Redis hoạt động

---

**Lưu ý**: Hệ thống đã được thiết kế để hoạt động với cả Redis và file cache. Nếu Redis không khả dụng, sẽ tự động fallback về file cache mà không gián đoạn service.