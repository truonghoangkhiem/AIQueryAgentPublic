# backend/services/vlm_cache.py

import json
import os
import hashlib
import time
from typing import Optional
from pathlib import Path
import redis
from .config import REDIS_CONFIG


class VLMRedisCache:
    """Redis-based cache for VLM processing results."""
    
    def __init__(self):
        """Initialize VLM Redis cache."""
        try:
            self.redis_client = redis.Redis(
                host=REDIS_CONFIG["REDIS_HOST"],
                port=REDIS_CONFIG["REDIS_PORT"],
                db=REDIS_CONFIG["REDIS_DB"],
                password=REDIS_CONFIG["REDIS_PASSWORD"],
                decode_responses=REDIS_CONFIG["REDIS_DECODE_RESPONSES"],
                socket_timeout=REDIS_CONFIG["REDIS_SOCKET_TIMEOUT"],
                socket_connect_timeout=REDIS_CONFIG["REDIS_SOCKET_CONNECT_TIMEOUT"]
            )
            # Test connection
            self.redis_client.ping()
            self.cache_prefix = REDIS_CONFIG["VLM_CACHE_PREFIX"]
            self.cache_ttl = REDIS_CONFIG["VLM_CACHE_TTL"]
            print(f"[VLM Redis Cache] Connected to Redis at {REDIS_CONFIG['REDIS_HOST']}:{REDIS_CONFIG['REDIS_PORT']}")
        except redis.RedisError as e:
            print(f"[VLM Redis Cache] Failed to connect to Redis: {e}")
            print("[VLM Redis Cache] Falling back to file cache")
            self.redis_client = None
            # Fallback to file cache
            self.file_cache = VLMFileCache()
    
    def _get_cache_key(self, file_hash: str) -> str:
        """Get Redis cache key for given file hash."""
        return f"{self.cache_prefix}{file_hash}"
    
    def _calculate_file_hash(self, file_content: bytes) -> str:
        """Calculate SHA-256 hash of file content."""
        return hashlib.sha256(file_content).hexdigest()
    
    def get(self, file_content: bytes) -> Optional[str]:
        """Get cached VLM result for file content.
        
        Args:
            file_content: Raw bytes of the file
            
        Returns:
            Cached VLM description or None if not found
        """
        file_hash = self._calculate_file_hash(file_content)
        
        # Fallback to file cache if Redis is not available
        if self.redis_client is None:
            return self.file_cache.get(file_content)
        
        try:
            cache_key = self._get_cache_key(file_hash)
            cached_json = self.redis_client.get(cache_key)
            
            if cached_json:
                cache_data = json.loads(cached_json)
                print(f"[VLM Redis Cache] HIT: {file_hash[:12]}...")
                # Support both old and new format
                return cache_data.get('vlm_result') or cache_data.get('description')
            else:
                print(f"[VLM Redis Cache] MISS: {file_hash[:12]}...")
                return None
                
        except (redis.RedisError, json.JSONDecodeError) as e:
            print(f"[VLM Redis Cache] Error getting cache: {e}")
            # Try fallback to file cache
            if hasattr(self, 'file_cache'):
                return self.file_cache.get(file_content)
            return None
    
    def set(self, file_content: bytes, vlm_result: str, filename: str = "") -> str:
        """Cache VLM result for file content.
        
        Args:
            file_content: Raw bytes of the file
            vlm_result: VLM result to cache (full document with all pages)
            filename: Original filename (optional)
            
        Returns:
            File hash used as cache key
        """
        file_hash = self._calculate_file_hash(file_content)
        
        # Fallback to file cache if Redis is not available
        if self.redis_client is None:
            return self.file_cache.set(file_content, vlm_result, filename)
        
        cache_data = {
            'file_hash': file_hash,
            'filename': filename,
            'vlm_result': vlm_result,
            'cached_at': time.time()
        }
        
        try:
            cache_key = self._get_cache_key(file_hash)
            cached_json = json.dumps(cache_data, ensure_ascii=False)
            self.redis_client.setex(cache_key, self.cache_ttl, cached_json)
            print(f"[VLM Redis Cache] STORED: {file_hash[:12]}...")
            return file_hash
        except (redis.RedisError, json.JSONEncodeError) as e:
            print(f"[VLM Redis Cache] Error setting cache: {e}")
            # Try fallback to file cache
            if hasattr(self, 'file_cache'):
                return self.file_cache.set(file_content, vlm_result, filename)
            return file_hash
    
    def clear(self) -> int:
        """Clear all cached files.
        
        Returns:
            Number of entries deleted
        """
        if self.redis_client is None:
            if hasattr(self, 'file_cache'):
                return self.file_cache.clear()
            return 0
        
        try:
            # Get all keys matching the cache prefix
            pattern = f"{self.cache_prefix}*"
            keys = self.redis_client.keys(pattern)
            
            if keys:
                count = self.redis_client.delete(*keys)
                print(f"[VLM Redis Cache] Cleared {count} VLM cache entries")
                return count
            else:
                print("[VLM Redis Cache] No cache entries to clear")
                return 0
                
        except redis.RedisError as e:
            print(f"[VLM Redis Cache] Error clearing cache: {e}")
            return 0
    
    def get_cache_info(self) -> dict:
        """Get information about the cache.
        
        Returns:
            Dictionary with cache statistics
        """
        if self.redis_client is None:
            if hasattr(self, 'file_cache'):
                return self.file_cache.get_cache_info()
            return {
                'cache_type': 'redis',
                'connected': False,
                'error': 'Redis connection failed'
            }
        
        try:
            # Get Redis info
            redis_info = self.redis_client.info()
            
            # Count VLM cache keys
            pattern = f"{self.cache_prefix}*"
            keys = self.redis_client.keys(pattern)
            key_count = len(keys)
            
            # Estimate total size (approximate)
            total_size = 0
            if keys:
                # Sample a few keys to estimate average size
                sample_size = min(10, len(keys))
                sample_keys = keys[:sample_size]
                sample_total = 0
                for key in sample_keys:
                    try:
                        value = self.redis_client.get(key)
                        if value:
                            sample_total += len(value.encode('utf-8'))
                    except:
                        pass
                
                if sample_size > 0:
                    avg_size = sample_total / sample_size
                    total_size = int(avg_size * key_count)
            
            return {
                'cache_type': 'redis',
                'connected': True,
                'redis_host': f"{REDIS_CONFIG['REDIS_HOST']}:{REDIS_CONFIG['REDIS_PORT']}",
                'redis_db': REDIS_CONFIG['REDIS_DB'],
                'key_count': key_count,
                'total_size_bytes': total_size,
                'total_size_mb': round(total_size / (1024 * 1024), 2),
                'cache_ttl': self.cache_ttl,
                'redis_memory_used': redis_info.get('used_memory_human', 'Unknown'),
                'redis_version': redis_info.get('redis_version', 'Unknown')
            }
            
        except redis.RedisError as e:
            return {
                'cache_type': 'redis',
                'connected': False,
                'error': str(e)
            }


class VLMFileCache:
    """File-based cache for VLM processing results."""
    
    def __init__(self, cache_dir: str = "cache/vlm"):
        """Initialize VLM file cache.
        
        Args:
            cache_dir: Directory to store cache files
        """
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        print(f"[VLM Cache] initialized at: {self.cache_dir.absolute()}")
    
    def _get_cache_file_path(self, file_hash: str) -> Path:
        """Get cache file path for given file hash."""
        return self.cache_dir / f"{file_hash}.json"
    
    def _calculate_file_hash(self, file_content: bytes) -> str:
        """Calculate SHA-256 hash of file content."""
        return hashlib.sha256(file_content).hexdigest()
    
    def get(self, file_content: bytes) -> Optional[str]:
        """Get cached VLM result for file content.
        
        Args:
            file_content: Raw bytes of the file
            
        Returns:
            Cached VLM description or None if not found
        """
        file_hash = self._calculate_file_hash(file_content)
        cache_file = self._get_cache_file_path(file_hash)
        
        if cache_file.exists():
            try:
                with open(cache_file, 'r', encoding='utf-8') as f:
                    cache_data = json.load(f)
                    print(f"[VLM Cache] HIT: {file_hash[:12]}...")
                    # Support both old and new format
                    return cache_data.get('vlm_result') or cache_data.get('description')
            except (json.JSONDecodeError, IOError) as e:
                print(f"[WARNING] Cache file corrupted, removing: {e}")
                cache_file.unlink(missing_ok=True)
                return None
        
        print(f"[VLM Cache] MISS: {file_hash[:12]}...")
        return None
    
    def set(self, file_content: bytes, vlm_result: str, filename: str = "") -> str:
        """Cache VLM result for file content.
        
        Args:
            file_content: Raw bytes of the file
            vlm_result: VLM result to cache (full document with all pages)
            filename: Original filename (optional)
            
        Returns:
            File hash used as cache key
        """
        file_hash = self._calculate_file_hash(file_content)
        cache_file = self._get_cache_file_path(file_hash)
        
        cache_data = {
            'file_hash': file_hash,
            'filename': filename,
            'vlm_result': vlm_result,
            'cached_at': str(Path(__file__).stat().st_mtime)  # Using file mtime as timestamp
        }
        
        try:
            with open(cache_file, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)
            print(f"[VLM Cache] STORED: {file_hash[:12]}...")
            return file_hash
        except IOError as e:
            print(f"[ERROR] Failed to cache VLM result: {e}")
            return file_hash
    
    def clear(self) -> int:
        """Clear all cached files.
        
        Returns:
            Number of files deleted
        """
        if not self.cache_dir.exists():
            return 0
        
        count = 0
        for cache_file in self.cache_dir.glob("*.json"):
            try:
                cache_file.unlink()
                count += 1
            except OSError:
                pass
        
        print(f"[VLM Cache] Cleared {count} VLM cache files")
        return count
    
    def get_cache_info(self) -> dict:
        """Get information about the cache.
        
        Returns:
            Dictionary with cache statistics
        """
        if not self.cache_dir.exists():
            return {
                'cache_dir': str(self.cache_dir),
                'exists': False,
                'file_count': 0,
                'total_size_bytes': 0
            }
        
        cache_files = list(self.cache_dir.glob("*.json"))
        total_size = sum(f.stat().st_size for f in cache_files if f.exists())
        
        return {
            'cache_dir': str(self.cache_dir.absolute()),
            'exists': True,
            'file_count': len(cache_files),
            'total_size_bytes': total_size,
            'total_size_mb': round(total_size / (1024 * 1024), 2)
        }


# Global instance - Use Redis cache by default
vlm_cache = VLMRedisCache()

# Keep backward compatibility
vlm_file_cache = vlm_cache
