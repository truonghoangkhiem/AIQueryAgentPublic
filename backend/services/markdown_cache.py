import hashlib
import json
import os
from typing import Dict, Optional, Tuple, Any, List
from datetime import datetime, timedelta

class MarkdownCache:
    """
    Cache system for generated markdown exam content.
    Uses exam requirements hash as key and stores markdown content for exam management.
    """
    
    def __init__(self, cache_dir: str = "cache/exam_markdown", cache_duration_hours: int = 168):  # 1 week default
        self.cache_dir = cache_dir
        self.cache_duration = timedelta(hours=cache_duration_hours)
        
        # Create cache directory if it doesn't exist
        if not os.path.exists(self.cache_dir):
            os.makedirs(self.cache_dir, exist_ok=True)
    
    def _generate_cache_key(self, exam_info: Dict[str, str]) -> str:
        """Generate a unique cache key from exam information."""
        # Create a string with exam details for hashing
        key_string = f"{exam_info.get('institution_name', '')}-{exam_info.get('subject_name', '')}-{exam_info.get('exam_type', '')}-{exam_info.get('total_questions', '')}-{datetime.now().strftime('%Y%m%d')}"
        content_hash = hashlib.md5(key_string.encode('utf-8')).hexdigest()
        return f"exam_{content_hash}"
    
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
    
    def save_exam_markdown(self, exam_info: Dict[str, str], markdown_content: str) -> str:
        """
        Save generated markdown exam content with metadata.
        Returns the cache key for reference.
        """
        try:
            # Generate unique filename with timestamp
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            institution = exam_info.get('institution_name', 'Unknown').replace(' ', '_')[:20]
            subject = exam_info.get('subject_name', 'Unknown').replace(' ', '_')[:20]
            exam_type = exam_info.get('exam_type', 'Unknown').replace(' ', '_')[:15]
            
            filename = f"{institution}_{subject}_{exam_type}_{timestamp}"
            cache_file_path = os.path.join(self.cache_dir, f"{filename}.json")
            
            # Prepare cache data
            cache_data = {
                'exam_info': {
                    'institution_name': exam_info.get('institution_name', ''),
                    'subject_name': exam_info.get('subject_name', ''),
                    'exam_type': exam_info.get('exam_type', ''),
                    'exam_duration': exam_info.get('exam_duration', ''),
                    'total_questions': exam_info.get('total_questions', ''),
                    'num_essay_questions': exam_info.get('num_essay_questions', '0'),
                    'num_mcq_questions': exam_info.get('num_mcq_questions', '0'),
                    'num_short_answer_questions': exam_info.get('num_short_answer_questions', '0'),
                    'exam_focus_description': exam_info.get('exam_focus_description', '')
                },
                'markdown_content': markdown_content,
                'created_at': datetime.now().isoformat(),
                'word_count': len(markdown_content.split()),
                'character_count': len(markdown_content),
                'content_preview': markdown_content[:300] + "..." if len(markdown_content) > 300 else markdown_content
            }
            
            # Save to file
            with open(cache_file_path, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)
            
            print(f"✅ Saved exam markdown to: {filename}.json")
            return filename
            
        except Exception as e:
            print(f"❌ Error saving exam markdown: {e}")
            return ""
    
    def get_exam_latex(self, filename: str) -> Optional[str]:
        """Get cached LaTeX content for a specific exam."""
        try:
            # Look for LaTeX file with same name in exam_latex directory
            latex_cache_dir = "cache/exam_latex"
            latex_file_path = os.path.join(latex_cache_dir, f"{filename}.json")
            
            if not os.path.exists(latex_file_path):
                print(f"❌ No LaTeX cache found for exam: {filename}")
                return None
            
            # Check if LaTeX is not too old (within 24 hours)
            if not self._is_latex_cache_valid(latex_file_path):
                print(f"⚠️ LaTeX cache expired for exam: {filename}")
                return None
                
            with open(latex_file_path, 'r', encoding='utf-8') as f:
                latex_data = json.load(f)
                latex_content = latex_data.get('latex_content')
                
                if latex_content:
                    print(f"✅ Found cached LaTeX for exam: {filename}")
                    return latex_content
                else:
                    print(f"❌ Invalid LaTeX content for exam: {filename}")
                    return None
                    
        except Exception as e:
            print(f"❌ Error getting exam LaTeX: {e}")
            return None
            
    def _is_latex_cache_valid(self, latex_file_path: str) -> bool:
        """Check if LaTeX cache file is valid (within 24 hours)."""
        if not os.path.exists(latex_file_path):
            return False
        
        # Check file modification time (24 hours = 1 day)
        file_time = datetime.fromtimestamp(os.path.getmtime(latex_file_path))
        return datetime.now() - file_time < timedelta(hours=24)

    def set_exam_latex(self, filename: str, latex_content: str) -> bool:
        """Set LaTeX content for a specific exam."""
        try:
            latex_cache_dir = "cache/exam_latex"
            
            # Create latex cache directory if it doesn't exist
            if not os.path.exists(latex_cache_dir):
                os.makedirs(latex_cache_dir, exist_ok=True)
            
            latex_file_path = os.path.join(latex_cache_dir, f"{filename}.json")
            
            # Get exam info for metadata
            exam_data = self.get_exam_markdown(filename)
            if not exam_data:
                print(f"❌ Exam file not found: {filename}")
                return False
            
            # Prepare LaTeX cache data
            latex_cache_data = {
                'exam_filename': filename,
                'exam_info': exam_data.get('exam_info', {}),
                'latex_content': latex_content,
                'created_at': datetime.now().isoformat(),
                'markdown_preview': exam_data.get('content_preview', '')[:200]
            }
            
            # Write LaTeX cache file
            with open(latex_file_path, 'w', encoding='utf-8') as f:
                json.dump(latex_cache_data, f, ensure_ascii=False, indent=2)
            
            print(f"✅ LaTeX cached for exam: {filename}")
            return True
                
        except Exception as e:
            print(f"❌ Error setting exam LaTeX: {e}")
            return False

    def has_exam_latex(self, filename: str) -> bool:
        """Check if an exam has valid cached LaTeX."""
        latex_content = self.get_exam_latex(filename)
        return latex_content is not None

    def get_exam_markdown(self, filename: str) -> Optional[Dict[str, Any]]:
        """Get cached exam markdown by filename."""
        try:
            cache_file_path = os.path.join(self.cache_dir, f"{filename}.json")
            
            if not os.path.exists(cache_file_path):
                return None
            
            with open(cache_file_path, 'r', encoding='utf-8') as f:
                cache_data = json.load(f)
                # Add filename to the data for frontend usage
                cache_data['filename'] = filename
                return cache_data
                
        except Exception as e:
            print(f"❌ Error reading exam markdown: {e}")
            return None
    
    def list_exam_markdowns(self, limit: int = 50) -> List[Dict[str, Any]]:
        """List all cached exam markdowns with metadata."""
        try:
            exams = []
            
            # Get all JSON files in cache directory
            for filename in os.listdir(self.cache_dir):
                if filename.endswith('.json'):
                    file_path = os.path.join(self.cache_dir, filename)
                    try:
                        with open(file_path, 'r', encoding='utf-8') as f:
                            cache_data = json.load(f)
                            
                        # Add filename info with LaTeX status
                        filename_without_ext = filename.replace('.json', '')
                        exam_summary = {
                            'filename': filename_without_ext,
                            'exam_info': cache_data.get('exam_info', {}),
                            'created_at': cache_data.get('created_at', ''),
                            'word_count': cache_data.get('word_count', 0),
                            'character_count': cache_data.get('character_count', 0),
                            'content_preview': cache_data.get('content_preview', ''),
                            'file_size': os.path.getsize(file_path),
                            'has_latex': self.has_exam_latex(filename_without_ext),
                            'latex_generated_at': self._get_latex_timestamp(filename_without_ext)
                        }
                        exams.append(exam_summary)
                        
                    except Exception as e:
                        print(f"❌ Error reading {filename}: {e}")
                        continue
            
            # Sort by creation time (newest first)
            exams.sort(key=lambda x: x['created_at'], reverse=True)
            
            return exams[:limit]
            
        except Exception as e:
            print(f"❌ Error listing exam markdowns: {e}")
            return []
    
    def _get_latex_timestamp(self, filename: str) -> Optional[str]:
        """Get the timestamp when LaTeX was generated for this exam."""
        try:
            latex_cache_dir = "cache/exam_latex"
            latex_file_path = os.path.join(latex_cache_dir, f"{filename}.json")
            
            if os.path.exists(latex_file_path):
                with open(latex_file_path, 'r', encoding='utf-8') as f:
                    latex_data = json.load(f)
                    return latex_data.get('created_at')
            return None
        except:
            return None

    def delete_exam_markdown(self, filename: str) -> bool:
        """Delete a cached exam markdown and its associated LaTeX."""
        try:
            cache_file_path = os.path.join(self.cache_dir, f"{filename}.json")
            
            # Delete markdown file
            markdown_deleted = False
            if os.path.exists(cache_file_path):
                os.remove(cache_file_path)
                markdown_deleted = True
                print(f"✅ Deleted exam markdown: {filename}")
            else:
                print(f"❌ Exam markdown not found: {filename}")
            
            # Also delete associated LaTeX cache if exists
            latex_cache_dir = "cache/exam_latex"
            latex_file_path = os.path.join(latex_cache_dir, f"{filename}.json")
            latex_deleted = False
            if os.path.exists(latex_file_path):
                os.remove(latex_file_path)
                latex_deleted = True
                print(f"✅ Also deleted LaTeX cache: {filename}")
            
            return markdown_deleted
                
        except Exception as e:
            print(f"❌ Error deleting exam files: {e}")
            return False
    
    def clear_all_cache(self) -> Dict[str, int]:
        """Clear all cached exam markdowns."""
        try:
            deleted_count = 0
            error_count = 0
            
            for filename in os.listdir(self.cache_dir):
                if filename.endswith('.json'):
                    try:
                        file_path = os.path.join(self.cache_dir, filename)
                        os.remove(file_path)
                        deleted_count += 1
                    except Exception as e:
                        print(f"❌ Error deleting {filename}: {e}")
                        error_count += 1
            
            return {
                'deleted_count': deleted_count,
                'error_count': error_count,
                'success': error_count == 0
            }
            
        except Exception as e:
            print(f"❌ Error clearing cache: {e}")
            return {
                'deleted_count': 0,
                'error_count': 1,
                'success': False
            }
    
    def get_cache_stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        try:
            cache_files = [f for f in os.listdir(self.cache_dir) if f.endswith('.json')]
            
            total_size = 0
            valid_files = 0
            
            for filename in cache_files:
                file_path = os.path.join(self.cache_dir, filename)
                try:
                    total_size += os.path.getsize(file_path)
                    if self._is_cache_valid(file_path):
                        valid_files += 1
                except:
                    continue
            
            return {
                'total_files': len(cache_files),
                'valid_files': valid_files,
                'expired_files': len(cache_files) - valid_files,
                'total_size_bytes': total_size,
                'total_size_mb': round(total_size / (1024 * 1024), 2),
                'cache_directory': self.cache_dir
            }
            
        except Exception as e:
            print(f"❌ Error getting cache stats: {e}")
            return {
                'total_files': 0,
                'valid_files': 0,
                'expired_files': 0,
                'total_size_bytes': 0,
                'total_size_mb': 0,
                'cache_directory': self.cache_dir
            }

# Global cache instance
markdown_cache = MarkdownCache()
