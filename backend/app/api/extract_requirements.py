from fastapi import APIRouter, HTTPException, Form, File, UploadFile
from typing import List, Dict, Any
import os
from services import extract_requirements_only
from services.pdf_processor import process_multiple_files_and_describe_images

router = APIRouter()

@router.post("/extract-requirements")
async def extract_requirements_endpoint(
    institution_name: str = Form(...),
    subject_name: str = Form(...),
    exam_duration: str = Form(...), 
    exam_type: str = Form(...),
    total_questions: str = Form(...),
    num_essay_questions: str = Form("0"),
    num_mcq_questions: str = Form("0"),
    num_short_answer_questions: str = Form("0"),
    exam_focus_description: str = Form(""),
    files: List[UploadFile] = File(...)
):
    """
    Extract requirements using only the extractor agent
    """
    try:
        # Process uploaded files - extract content with filenames for PowerPoint support  
        file_data = []
        for file in files:
            content = await file.read()
            filename = file.filename or "unknown_file"
            file_data.append((content, filename))
            # Reset file pointer for potential reuse
            await file.seek(0)
        
        # Extract text from files (PDF or PowerPoint)
        pdf_content = await process_multiple_files_and_describe_images(file_data)
        
        # Build combined requirements string
        requirements_parts = []
        if institution_name:
            requirements_parts.append(f"Institution Name: {institution_name}")
        if subject_name:
            requirements_parts.append(f"Subject: {subject_name}")
        if exam_type:
            requirements_parts.append(f"Exam Type: {exam_type}")
        if exam_duration:
            requirements_parts.append(f"Exam Duration: {exam_duration}")
        
        description_parts = []
        if total_questions:
            description_parts.append(f"Total Questions: {total_questions}")
        if num_essay_questions and int(num_essay_questions) > 0:
            description_parts.append(f"Essay Questions: {num_essay_questions}")
        if num_mcq_questions and int(num_mcq_questions) > 0:
            description_parts.append(f"MCQ Questions: {num_mcq_questions}")
        if num_short_answer_questions and int(num_short_answer_questions) > 0:
            description_parts.append(f"Short Answer Questions: {num_short_answer_questions}")
        if exam_focus_description:
            description_parts.append(f"Description: {exam_focus_description}")
        
        effective_header = " - ".join(requirements_parts) or "Exam Details"
        effective_description = "\n".join(description_parts)
        combined_requirements = f"{effective_header}\n{effective_description}"
        
        # Extract requirements using only extractor agent
        extracted_data = await extract_requirements_only(
            combined_requirements=combined_requirements,
            pdf_content=pdf_content,
            provider="openrouter"
        )
        
        return {
            "success": True,
            "extracted_data": extracted_data,
            "pdf_content_preview": pdf_content[:500] + "..." if len(pdf_content) > 500 else pdf_content
        }
        
    except Exception as e:
        print(f"❌ Error extracting requirements: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/continue-with-extracted-data")
async def continue_generation_with_extracted_data(
    extracted_data: Dict[str, Any],
    requirements: str = Form(...),
    pdf_content: str = Form(...)
):
    """
    Continue question generation with user-edited extracted data
    """
    try:
        from services import generate_questions_with_extracted_data
        
        result = await generate_questions_with_extracted_data(
            requirements=requirements,
            pdf_content=pdf_content, 
            extracted_data=extracted_data,
            provider="openrouter"
        )
        
        return {
            "success": True,
            "generated_content": result
        }
        
    except Exception as e:
        print(f"❌ Error continuing generation: {e}")
        raise HTTPException(status_code=500, detail=str(e))
