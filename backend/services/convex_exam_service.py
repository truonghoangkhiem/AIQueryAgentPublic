"""
Convex integration service for exam management.
Replaces file system storage with Convex database storage.
"""

import os
from typing import Dict, List, Optional, Any
from datetime import datetime
from convex import ConvexClient


class ConvexExamService:
    """Service to handle exam storage and retrieval using Convex."""
    
    def __init__(self, convex_client: ConvexClient):
        self.client = convex_client
    
    # ============= EXAM MARKDOWN OPERATIONS =============
    
    def save_exam_markdown(self, exam_info: Dict[str, str], markdown_content: str) -> str:
        """
        Save generated markdown exam content to Convex.
        Returns the filename for reference.
        """
        try:
            # Generate unique filename with timestamp
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            institution = exam_info.get('institution_name', 'Unknown').replace(' ', '_')[:20]
            subject = exam_info.get('subject_name', 'Unknown').replace(' ', '_')[:20]
            exam_type = exam_info.get('exam_type', 'Unknown').replace(' ', '_')[:15]
            
            filename = f"{institution}_{subject}_{exam_type}_{timestamp}"
            
            # Convert exam_info keys to match Convex schema
            convex_exam_info = {
                'institutionName': exam_info.get('institution_name', ''),
                'subjectName': exam_info.get('subject_name', ''),
                'examType': exam_info.get('exam_type', ''),
                'examDuration': exam_info.get('exam_duration', ''),
                'totalQuestions': exam_info.get('total_questions', ''),
                'numEssayQuestions': exam_info.get('num_essay_questions', '0'),
                'numMcqQuestions': exam_info.get('num_mcq_questions', '0'),
                'numShortAnswerQuestions': exam_info.get('num_short_answer_questions', '0'),
                'examFocusDescription': exam_info.get('exam_focus_description', '')
            }
            
            # Save to Convex
            exam_id = self.client.mutation("examMarkdowns:saveExamMarkdown", {
                "filename": filename,
                "examInfo": convex_exam_info,
                "markdownContent": markdown_content
            })
            
            print(f"✅ Saved exam markdown to Convex: {filename}")
            return filename
            
        except Exception as e:
            print(f"❌ Error saving exam markdown to Convex: {e}")
            return ""
    
    def get_exam_markdown(self, filename: str) -> Optional[Dict[str, Any]]:
        """Get cached exam markdown by filename from Convex."""
        try:
            exam_data = self.client.query("examMarkdowns:getExamMarkdown", {
                "filename": filename
            })
            
            if not exam_data:
                return None
            
            # Convert back to format expected by backend
            return {
                'filename': exam_data['filename'],
                'exam_info': {
                    'institution_name': exam_data['examInfo']['institutionName'],
                    'subject_name': exam_data['examInfo']['subjectName'],
                    'exam_type': exam_data['examInfo']['examType'],
                    'exam_duration': exam_data['examInfo']['examDuration'],
                    'total_questions': exam_data['examInfo']['totalQuestions'],
                    'num_essay_questions': exam_data['examInfo']['numEssayQuestions'],
                    'num_mcq_questions': exam_data['examInfo']['numMcqQuestions'],
                    'num_short_answer_questions': exam_data['examInfo']['numShortAnswerQuestions'],
                    'exam_focus_description': exam_data['examInfo']['examFocusDescription']
                },
                'markdown_content': exam_data['markdownContent'],
                'created_at': datetime.fromtimestamp(exam_data['createdAt'] / 1000).isoformat(),
                'word_count': exam_data['wordCount'],
                'character_count': exam_data['characterCount'],
                'content_preview': exam_data['contentPreview']
            }
                
        except Exception as e:
            print(f"❌ Error reading exam markdown from Convex: {e}")
            return None
    
    def get_latest_exam(self) -> Optional[Dict[str, Any]]:
        """Get the most recently created exam from Convex."""
        try:
            latest_exam = self.client.query("examMarkdowns:getLatestExam")
            
            if not latest_exam:
                return None
            
            # Convert back to format expected by backend
            return {
                'filename': latest_exam['filename'],
                'exam_info': {
                    'institution_name': latest_exam['examInfo']['institutionName'],
                    'subject_name': latest_exam['examInfo']['subjectName'],
                    'exam_type': latest_exam['examInfo']['examType'],
                    'exam_duration': latest_exam['examInfo']['examDuration'],
                    'total_questions': latest_exam['examInfo']['totalQuestions'],
                    'num_essay_questions': latest_exam['examInfo']['numEssayQuestions'],
                    'num_mcq_questions': latest_exam['examInfo']['numMcqQuestions'],
                    'num_short_answer_questions': latest_exam['examInfo']['numShortAnswerQuestions'],
                    'exam_focus_description': latest_exam['examInfo']['examFocusDescription']
                },
                'markdown_content': latest_exam['markdownContent'],
                'created_at': datetime.fromtimestamp(latest_exam['createdAt'] / 1000).isoformat(),
                'word_count': latest_exam['wordCount'],
                'character_count': latest_exam['characterCount'],
                'content_preview': latest_exam['contentPreview'],
                'has_latex': latest_exam.get('hasLatex', False),
                'latex_generated_at': latest_exam.get('latexGeneratedAt')
            }
                
        except Exception as e:
            print(f"❌ Error getting latest exam from Convex: {e}")
            return None
    
    def list_exam_markdowns(self, limit: int = 50) -> List[Dict[str, Any]]:
        """List all cached exam markdowns with metadata from Convex."""
        try:
            exams_data = self.client.query("examMarkdowns:listExamMarkdowns", {
                "limit": limit
            })
            
            # Convert to format expected by backend
            exams = []
            for exam_data in exams_data:
                exam_summary = {
                    'filename': exam_data['filename'],
                    'exam_info': {
                        'institution_name': exam_data['examInfo']['institutionName'],
                        'subject_name': exam_data['examInfo']['subjectName'],
                        'exam_type': exam_data['examInfo']['examType'],
                        'exam_duration': exam_data['examInfo']['examDuration'],
                        'total_questions': exam_data['examInfo']['totalQuestions'],
                        'num_essay_questions': exam_data['examInfo']['numEssayQuestions'],
                        'num_mcq_questions': exam_data['examInfo']['numMcqQuestions'],
                        'num_short_answer_questions': exam_data['examInfo']['numShortAnswerQuestions'],
                        'exam_focus_description': exam_data['examInfo']['examFocusDescription']
                    },
                    'created_at': datetime.fromtimestamp(exam_data['createdAt'] / 1000).isoformat(),
                    'word_count': exam_data['wordCount'],
                    'character_count': exam_data['characterCount'],
                    'content_preview': exam_data['contentPreview'],
                    'has_latex': exam_data.get('hasLatex', False),
                    'latex_generated_at': exam_data.get('latexGeneratedAt')
                }
                exams.append(exam_summary)
            
            return exams
            
        except Exception as e:
            print(f"❌ Error listing exam markdowns from Convex: {e}")
            return []
    
    def delete_exam_markdown(self, filename: str) -> bool:
        """Delete a cached exam markdown and its associated LaTeX from Convex."""
        try:
            result = self.client.mutation("examMarkdowns:deleteExamMarkdown", {
                "filename": filename
            })
            
            if result['success']:
                print(f"✅ Deleted exam from Convex: {filename}")
                if result['deletedLatexCount'] > 0:
                    print(f"✅ Also deleted {result['deletedLatexCount']} LaTeX files")
                return True
            return False
                
        except Exception as e:
            print(f"❌ Error deleting exam from Convex: {e}")
            return False
    
    def get_cache_stats(self) -> Dict[str, Any]:
        """Get cache statistics from Convex."""
        try:
            stats = self.client.query("examMarkdowns:getExamStats")
            
            # Convert to format expected by backend
            return {
                'total_files': stats['totalExams'],
                'total_word_count': stats['totalWordCount'],
                'total_character_count': stats['totalCharacterCount'],
                'latest_exam': stats.get('latestExam'),
                'subject_stats': stats.get('subjectStats', {}),
                'latex_files': stats['totalLatexFiles']
            }
                
        except Exception as e:
            print(f"❌ Error getting cache stats from Convex: {e}")
            return {
                'total_files': 0,
                'total_word_count': 0,
                'total_character_count': 0,
                'latest_exam': None,
                'subject_stats': {},
                'latex_files': 0
            }
    
    def clear_all_cache(self) -> Dict[str, int]:
        """Clear all cached exam markdowns from Convex."""
        try:
            result = self.client.mutation("examMarkdowns:clearAllExamCache")
            
            return {
                'deleted_files': result['deletedExams'],
                'deleted_latex_files': result['deletedLatex']
            }
                
        except Exception as e:
            print(f"❌ Error clearing all cache from Convex: {e}")
            return {'deleted_files': 0, 'deleted_latex_files': 0}
    
    # ============= EXAM LATEX OPERATIONS =============
    
    def get_exam_latex(self, filename: str) -> Optional[str]:
        """Get cached LaTeX content for a specific exam from Convex."""
        try:
            latex_data = self.client.query("examLatex:getExamLatex", {
                "filename": filename
            })
            
            if not latex_data:
                print(f"❌ No LaTeX cache found for exam: {filename}")
                return None
            
            # Check if LaTeX is still valid (within 24 hours)
            if not latex_data['isValid']:
                print(f"⚠️ LaTeX cache expired for exam: {filename} ({latex_data['hoursOld']} hours old)")
                return None
            
            print(f"✅ Found cached LaTeX for exam: {filename}")
            return latex_data['latexContent']
                
        except Exception as e:
            print(f"❌ Error getting exam LaTeX from Convex: {e}")
            return None
    
    def set_exam_latex(self, filename: str, latex_content: str) -> bool:
        """Set LaTeX content for a specific exam in Convex."""
        try:
            self.client.mutation("examLatex:saveExamLatex", {
                "examFilename": filename,
                "latexContent": latex_content
            })
            
            print(f"✅ LaTeX cached in Convex for exam: {filename}")
            return True
                
        except Exception as e:
            print(f"❌ Error setting exam LaTeX in Convex: {e}")
            return False
    
    def has_exam_latex(self, filename: str) -> bool:
        """Check if an exam has valid cached LaTeX in Convex."""
        try:
            result = self.client.query("examLatex:hasExamLatex", {
                "filename": filename
            })
            
            return result['hasLatex'] and result.get('isValid', False)
                
        except Exception as e:
            print(f"❌ Error checking exam LaTeX in Convex: {e}")
            return False