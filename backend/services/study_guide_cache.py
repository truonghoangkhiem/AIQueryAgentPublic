# backend/services/study_guide_cache.py

import json
import os
import hashlib
from typing import Optional, Dict, Any
from pathlib import Path
import time


class StudyGuideCache:
    """File-based cache for Study Guide generation results."""
    
    def __init__(self, cache_dir: str = "cache/study_guide"):
        """Initialize Study Guide cache.
        
        Args:
            cache_dir: Directory to store cache files
        """
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        print(f"📚 Study Guide Cache initialized at: {self.cache_dir.absolute()}")
    
    def _get_cache_file_path(self, content_hash: str) -> Path:
        """Get cache file path for given content hash."""
        return self.cache_dir / f"{content_hash}.json"
    
    def _calculate_content_hash(self, vlm_data: str, prompt_version: str = "v1") -> str:
        """Calculate SHA-256 hash of VLM data content and prompt version.
        
        Args:
            vlm_data: VLM extraction data as string
            prompt_version: Version of the prompt used for generation
            
        Returns:
            Hash string for cache key
        """
        try:
            # Parse VLM data to extract only content-related fields for hashing
            if isinstance(vlm_data, str):
                vlm_parsed = json.loads(vlm_data)
            else:
                vlm_parsed = vlm_data
                
            # Create a stable hash based only on content, excluding timestamps and other metadata
            content_for_hash = {
                "documents": vlm_parsed.get("documents", []),
                "raw_content": vlm_parsed.get("raw_content", ""),
                "total_documents": vlm_parsed.get("total_documents", 0),
                "total_pages": vlm_parsed.get("total_pages", 0),
                "total_word_count": vlm_parsed.get("total_word_count", 0),
                "prompt_version": prompt_version
            }
            
            # Convert to stable JSON string (sorted keys)
            content_str = json.dumps(content_for_hash, sort_keys=True, ensure_ascii=False)
            hash_value = hashlib.sha256(content_str.encode('utf-8')).hexdigest()
            
            print(f"🔍 [CACHE HASH] Input length: {len(vlm_data)}, prompt: {prompt_version}")
            print(f"🔍 [CACHE HASH] Content fields used: {list(content_for_hash.keys())}")
            print(f"🔍 [CACHE HASH] Generated hash: {hash_value}")
            return hash_value
            
        except (json.JSONDecodeError, TypeError) as e:
            # Fallback to original method if parsing fails
            print(f"⚠️ [CACHE HASH] Failed to parse VLM data, using fallback: {e}")
            content = f"{vlm_data}|{prompt_version}".encode('utf-8')
            hash_value = hashlib.sha256(content).hexdigest()
            print(f"🔍 [CACHE HASH] Fallback hash: {hash_value}")
            return hash_value
    
    def get(self, vlm_data: str, prompt_version: str = "v1") -> Optional[Dict[Any, Any]]:
        """Get cached Study Guide result for VLM data.
        
        Args:
            vlm_data: VLM extraction data as string
            prompt_version: Version of the prompt used for generation
            
        Returns:
            Cached Study Guide data or None if not found
        """
        content_hash = self._calculate_content_hash(vlm_data, prompt_version)
        cache_file = self._get_cache_file_path(content_hash)
        
        print(f"🔍 [SG CACHE GET] Looking for cache file: {cache_file}")
        print(f"🔍 [SG CACHE GET] File exists: {cache_file.exists()}")
        
        if cache_file.exists():
            try:
                with open(cache_file, 'r', encoding='utf-8') as f:
                    cache_data = json.load(f)
                    print(f"🎯 Study Guide Cache HIT: {content_hash[:12]}...")
                    return cache_data.get('study_guide_data')
            except (json.JSONDecodeError, IOError) as e:
                print(f"⚠️ Study Guide cache file corrupted, removing: {e}")
                cache_file.unlink(missing_ok=True)
                return None
        
        print(f"💨 Study Guide Cache MISS: {content_hash[:12]}...")
        return None
    
    def set(self, vlm_data: str, study_guide_data: Dict[Any, Any], prompt_version: str = "v1") -> str:
        """Cache Study Guide result for VLM data.
        
        Args:
            vlm_data: VLM extraction data as string
            study_guide_data: Study Guide data to cache
            prompt_version: Version of the prompt used for generation
            
        Returns:
            Content hash used as cache key
        """
        content_hash = self._calculate_content_hash(vlm_data, prompt_version)
        cache_file = self._get_cache_file_path(content_hash)
        
        cache_data = {
            'content_hash': content_hash,
            'prompt_version': prompt_version,
            'study_guide_data': study_guide_data,
            'cached_at': time.time(),
            'vlm_data_length': len(vlm_data)
        }
        
        try:
            with open(cache_file, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)
            print(f"💾 Study Guide Cache STORED: {content_hash[:12]}...")
            return content_hash
        except IOError as e:
            print(f"❌ Failed to cache Study Guide result: {e}")
            return content_hash
    
    def clear(self) -> int:
        """Clear all cached Study Guide files.
        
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
        
        print(f"🗑️ Cleared {count} Study Guide cache files")
        return count
    
    def get_cache_info(self) -> dict:
        """Get information about the Study Guide cache.
        
        Returns:
            Dictionary with cache statistics
        """
        if not self.cache_dir.exists():
            return {
                'cache_dir': str(self.cache_dir),
                'exists': False,
                'file_count': 0,
                'total_size_bytes': 0,
                'prompt_versions': []
            }
        
        cache_files = list(self.cache_dir.glob("*.json"))
        total_size = sum(f.stat().st_size for f in cache_files if f.exists())
        
        # Collect prompt versions
        prompt_versions = set()
        for cache_file in cache_files:
            try:
                with open(cache_file, 'r', encoding='utf-8') as f:
                    cache_data = json.load(f)
                    prompt_versions.add(cache_data.get('prompt_version', 'unknown'))
            except (json.JSONDecodeError, IOError):
                continue
        
        return {
            'cache_dir': str(self.cache_dir.absolute()),
            'exists': True,
            'file_count': len(cache_files),
            'total_size_bytes': total_size,
            'total_size_mb': round(total_size / (1024 * 1024), 2),
            'prompt_versions': sorted(list(prompt_versions))
        }
    
    def invalidate_by_prompt_version(self, prompt_version: str) -> int:
        """Invalidate all cache entries for a specific prompt version.
        
        Args:
            prompt_version: Version of prompt to invalidate
            
        Returns:
            Number of files deleted
        """
        if not self.cache_dir.exists():
            return 0
        
        count = 0
        for cache_file in self.cache_dir.glob("*.json"):
            try:
                with open(cache_file, 'r', encoding='utf-8') as f:
                    cache_data = json.load(f)
                    if cache_data.get('prompt_version') == prompt_version:
                        cache_file.unlink()
                        count += 1
            except (json.JSONDecodeError, IOError):
                # If we can't read it, delete it anyway
                cache_file.unlink(missing_ok=True)
                count += 1
        
        print(f"🗑️ Invalidated {count} Study Guide cache files for prompt version: {prompt_version}")
        return count


# Global instance
study_guide_cache = StudyGuideCache()