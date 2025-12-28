import hashlib
import json
import os
from typing import Dict, Optional, Tuple, Any
from datetime import datetime, timedelta

class LaTeXCache:
    """
    Cache system for LaTeX generation results.
    Uses markdown content hash as key and always updates with latest content.
    """
    
    def __init__(self, cache_dir: str = "cache/exam_latex", cache_duration_hours: int = 24):
        self.cache_dir = cache_dir
        self.cache_duration = timedelta(hours=cache_duration_hours)
        
        # Create cache directory if it doesn't exist
        if not os.path.exists(self.cache_dir):
            os.makedirs(self.cache_dir)
    
    def _generate_cache_key(self, markdown_content: str) -> str:
        """Generate a unique cache key from markdown content."""
        content_hash = hashlib.md5(markdown_content.encode('utf-8')).hexdigest()
        return f"latex_{content_hash}"
    
    def _get_cache_file_path(self, cache_key: str) -> str:
        """Get the file path for a cache key."""
        return os.path.join(self.cache_dir, f"{cache_key}.json")
    
    def _is_cache_valid(self, cache_file_path: str) -> bool:
        """Check if cache file exists and is within the cache duration."""
        if not os.path.exists(cache_file_path):
            return False
        
        # Check file modification time
        file_time = datetime.fromtimestamp(os.path.getmtime(cache_file_path))
        return datetime.now() - file_time < self.cache_duration
    
    def get_cached_latex(self, markdown_content: str) -> Optional[str]:
        """
        Get cached LaTeX content for the given markdown.
        Returns cached content if hash matches and cache is valid.
        Returns None if no cache exists or cache is outdated.
        """
        try:
            cache_key = self._generate_cache_key(markdown_content)
            cache_file_path = self._get_cache_file_path(cache_key)
            
            if not self._is_cache_valid(cache_file_path):
                return None
            
            with open(cache_file_path, 'r', encoding='utf-8') as f:
                cache_data = json.load(f)
                return cache_data.get('latex_content')
                
        except Exception as e:
            print(f"Error reading from cache: {e}")
            return None
    
    def set_cached_latex(self, markdown_content: str, latex_content: str) -> bool:
        """
        Cache the LaTeX content for the given markdown.
        Stores individual file cache only.
        Returns True if successful, False otherwise.
        """
        try:
            cache_key = self._generate_cache_key(markdown_content)
            cache_file_path = self._get_cache_file_path(cache_key)
            
            cache_data = {
                'markdown_hash': cache_key,
                'latex_content': latex_content,
                'created_at': datetime.now().isoformat(),
                'markdown_preview': markdown_content[:200] + "..." if len(markdown_content) > 200 else markdown_content
            }
            
            # Save to individual cache file only
            with open(cache_file_path, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)
            
            print(f"Updated cache for content hash: {cache_key[:8]}...")
            return True
            
        except Exception as e:
            print(f"Error writing to cache: {e}")
            return False
    
    def get_cache_stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        try:
            cache_files = [f for f in os.listdir(self.cache_dir) 
                          if f.startswith('latex_') and f.endswith('.json')]
            
            valid_cache_count = 0
            for filename in cache_files:
                file_path = os.path.join(self.cache_dir, filename)
                if self._is_cache_valid(file_path):
                    valid_cache_count += 1
            
            return {
                'total_cache_files': len(cache_files),
                'valid_cache_files': valid_cache_count,
                'expired_cache_files': len(cache_files) - valid_cache_count
            }
        except Exception as e:
            print(f"Error getting cache stats: {e}")
            return {
                'total_cache_files': 0, 
                'valid_cache_files': 0, 
                'expired_cache_files': 0
            }
    
    def clear_cache(self) -> bool:
        """
        Clear all cached LaTeX files.
        Returns True if successful, False otherwise.
        """
        try:
            # Clear individual cache files
            for filename in os.listdir(self.cache_dir):
                if filename.startswith('latex_') and filename.endswith('.json'):
                    file_path = os.path.join(self.cache_dir, filename)
                    os.remove(file_path)
                
            print("Cache cleared successfully")
            return True
        except Exception as e:
            print(f"Error clearing cache: {e}")
            return False
    
    def get_cache_stats(self) -> Dict[str, Any]:
        """Get cache statistics including latest cache info."""
        try:
            cache_files = [f for f in os.listdir(self.cache_dir) 
                          if f.startswith('latex_') and f.endswith('.json')]
            
            valid_cache_count = 0
            for filename in cache_files:
                file_path = os.path.join(self.cache_dir, filename)
                if self._is_cache_valid(file_path):
                    valid_cache_count += 1
            
            # Check latest cache
            latest_cache_exists = os.path.exists(self.latest_cache_file)
            latest_cache_valid = False
            latest_cache_info = None
            
            if latest_cache_exists:
                try:
                    with open(self.latest_cache_file, 'r', encoding='utf-8') as f:
                        latest_cache = json.load(f)
                    cache_time = datetime.fromisoformat(latest_cache.get('created_at', ''))
                    latest_cache_valid = datetime.now() - cache_time < self.cache_duration
                    latest_cache_info = {
                        'created_at': latest_cache.get('created_at', ''),
                        'markdown_preview': latest_cache.get('markdown_preview', ''),
                        'hash': latest_cache.get('markdown_hash', '')[:8] + '...' if latest_cache.get('markdown_hash') else ''
                    }
                except:
                    latest_cache_valid = False
            
            return {
                'total_cache_files': len(cache_files),
                'valid_cache_files': valid_cache_count,
                'expired_cache_files': len(cache_files) - valid_cache_count,
                'latest_cache_exists': latest_cache_exists,
                'latest_cache_valid': latest_cache_valid,
                'latest_cache_info': latest_cache_info
            }
        except Exception as e:
            print(f"Error getting cache stats: {e}")
            return {
                'total_cache_files': 0, 
                'valid_cache_files': 0, 
                'expired_cache_files': 0,
                'latest_cache_exists': False,
                'latest_cache_valid': False,
                'latest_cache_info': None
            }

# Global cache instance
latex_cache = LaTeXCache()
