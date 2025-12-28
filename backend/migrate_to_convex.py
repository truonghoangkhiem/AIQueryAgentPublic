"""
Migration script to move exam data from file system to Convex.
Run this script to migrate existing exam markdowns and LaTeX files to Convex database.
"""

import os
import json
import asyncio
from typing import Dict, Any
from datetime import datetime
from convex import ConvexClient

# Setup Convex client
CONVEX_URL = os.getenv("NEXT_PUBLIC_CONVEX_URL")
if not CONVEX_URL:
    raise RuntimeError("NEXT_PUBLIC_CONVEX_URL environment variable not set.")

client = ConvexClient(CONVEX_URL)

def load_exam_markdown_file(file_path: str) -> Dict[str, Any]:
    """Load exam markdown data from file."""
    with open(file_path, 'r', encoding='utf-8') as f:
        return json.load(f)

def load_exam_latex_file(file_path: str) -> Dict[str, Any]:
    """Load exam LaTeX data from file."""
    with open(file_path, 'r', encoding='utf-8') as f:
        return json.load(f)

def convert_exam_info_to_convex_format(exam_info: Dict[str, str]) -> Dict[str, str]:
    """Convert exam_info from file format to Convex schema format."""
    return {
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

def migrate_exam_markdowns():
    """Migrate all exam markdown files to Convex."""
    markdown_dir = "cache/exam_markdown"
    
    if not os.path.exists(markdown_dir):
        print(f"❌ Directory not found: {markdown_dir}")
        return 0, 0
    
    migrated_count = 0
    error_count = 0
    
    print(f"📁 Scanning directory: {markdown_dir}")
    
    for filename in os.listdir(markdown_dir):
        if filename.endswith('.json'):
            file_path = os.path.join(markdown_dir, filename)
            filename_without_ext = filename.replace('.json', '')
            
            try:
                # Load file data
                exam_data = load_exam_markdown_file(file_path)
                
                # Convert exam_info to Convex format
                convex_exam_info = convert_exam_info_to_convex_format(exam_data.get('exam_info', {}))
                
                # Convert created_at to timestamp
                created_at_str = exam_data.get('created_at', '')
                try:
                    created_at = int(datetime.fromisoformat(created_at_str.replace('Z', '+00:00')).timestamp() * 1000)
                except:
                    # Fallback to current time if parsing fails
                    created_at = int(datetime.now().timestamp() * 1000)
                
                # Check if exam already exists in Convex
                existing_exam = client.query("examMarkdowns:getExamMarkdown", {
                    "filename": filename_without_ext
                })
                
                if existing_exam:
                    print(f"⚠️  Exam already exists in Convex: {filename_without_ext}")
                    continue
                
                # Save to Convex
                exam_id = client.mutation("examMarkdowns:saveExamMarkdown", {
                    "filename": filename_without_ext,
                    "examInfo": convex_exam_info,
                    "markdownContent": exam_data.get('markdown_content', '')
                })
                
                print(f"✅ Migrated exam markdown: {filename_without_ext}")
                migrated_count += 1
                
            except Exception as e:
                print(f"❌ Error migrating {filename}: {e}")
                error_count += 1
                continue
    
    return migrated_count, error_count

def migrate_exam_latex():
    """Migrate all exam LaTeX files to Convex."""
    latex_dir = "cache/exam_latex"
    
    if not os.path.exists(latex_dir):
        print(f"❌ Directory not found: {latex_dir}")
        return 0, 0
    
    migrated_count = 0
    error_count = 0
    
    print(f"📁 Scanning directory: {latex_dir}")
    
    for filename in os.listdir(latex_dir):
        if filename.endswith('.json'):
            file_path = os.path.join(latex_dir, filename)
            filename_without_ext = filename.replace('.json', '')
            
            try:
                # Load file data
                latex_data = load_exam_latex_file(file_path)
                
                # Check if corresponding exam markdown exists in Convex
                exam_markdown = client.query("examMarkdowns:getExamMarkdown", {
                    "filename": filename_without_ext
                })
                
                if not exam_markdown:
                    print(f"⚠️  No corresponding exam markdown found for LaTeX: {filename_without_ext}")
                    error_count += 1
                    continue
                
                # Check if LaTeX already exists in Convex
                existing_latex = client.query("examLatex:getExamLatex", {
                    "filename": filename_without_ext
                })
                
                if existing_latex:
                    print(f"⚠️  LaTeX already exists in Convex: {filename_without_ext}")
                    continue
                
                # Save to Convex
                latex_id = client.mutation("examLatex:saveExamLatex", {
                    "examFilename": filename_without_ext,
                    "latexContent": latex_data.get('latex_content', ''),
                    "markdownPreview": latex_data.get('markdown_preview', '')
                })
                
                print(f"✅ Migrated exam LaTeX: {filename_without_ext}")
                migrated_count += 1
                
            except Exception as e:
                print(f"❌ Error migrating LaTeX {filename}: {e}")
                error_count += 1
                continue
    
    return migrated_count, error_count

def main():
    """Main migration function."""
    print("🚀 Starting migration of exam data from file system to Convex...")
    print("=" * 60)
    
    # Migrate exam markdowns first
    print("\n📝 Migrating exam markdowns...")
    markdown_migrated, markdown_errors = migrate_exam_markdowns()
    
    # Then migrate LaTeX files
    print("\n📄 Migrating exam LaTeX files...")
    latex_migrated, latex_errors = migrate_exam_latex()
    
    # Summary
    print("\n" + "=" * 60)
    print("📊 Migration Summary:")
    print(f"✅ Exam markdowns migrated: {markdown_migrated}")
    print(f"❌ Exam markdown errors: {markdown_errors}")
    print(f"✅ Exam LaTeX files migrated: {latex_migrated}")
    print(f"❌ Exam LaTeX errors: {latex_errors}")
    print(f"📈 Total items migrated: {markdown_migrated + latex_migrated}")
    print(f"💥 Total errors: {markdown_errors + latex_errors}")
    
    if markdown_errors + latex_errors == 0:
        print("\n🎉 Migration completed successfully!")
    else:
        print(f"\n⚠️  Migration completed with {markdown_errors + latex_errors} errors.")
    
    print("\n💡 You can now safely remove the cache/exam_markdown and cache/exam_latex directories if the migration was successful.")

if __name__ == "__main__":
    main()