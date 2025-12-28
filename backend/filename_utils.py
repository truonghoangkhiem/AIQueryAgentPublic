"""
Utility functions for generating smart filenames
"""
import re
from datetime import datetime
from typing import Dict, Optional


class ExamInfo:
    def __init__(self, institution: str = "", subject: str = "", exam_type: str = "", 
                 semester: str = "", year: str = ""):
        self.institution = institution
        self.subject = subject
        self.exam_type = exam_type
        self.semester = semester
        self.year = year


def extract_exam_info(question_header: str) -> ExamInfo:
    """Extract exam information from question header"""
    header = question_header.lower()
    
    # Extract institution (abbreviated)
    institution = ""
    if any(keyword in header for keyword in ['đại học công nghệ', 'uit', 'bkhn']):
        institution = 'UIT'
    elif any(keyword in header for keyword in ['đại học bách khoa', 'bach khoa']):
        institution = 'BKHN'
    elif 'đại học quốc gia' in header:
        institution = 'VNU-HCM'
    elif 'đại học' in header:
        institution = 'DH'
    else:
        institution = 'EXAM'

    # Extract subject (abbreviated)
    subject = ""
    if 'xác suất' in header and 'thống kê' in header:
        subject = 'XacSuatTK'
    elif 'xác suất' in header:
        subject = 'XacSuat'
    elif 'thống kê' in header:
        subject = 'ThongKe'
    elif 'vật lý' in header:
        subject = 'VatLy'
    elif 'toán' in header:
        subject = 'Toan'
    elif 'hóa học' in header:
        subject = 'HoaHoc'
    elif any(keyword in header for keyword in ['tin học', 'máy tính']):
        subject = 'TinHoc'
    elif any(keyword in header for keyword in ['anh văn', 'tiếng anh']):
        subject = 'TiengAnh'
    elif 'kinh tế' in header:
        subject = 'KinhTe'
    elif 'kỹ thuật' in header:
        subject = 'KyThuat'
    else:
        # Extract first meaningful word as subject
        words = [w for w in header.split() if len(w) > 2]
        skip_words = {'đề', 'thi', 'kiểm', 'tra', 'môn', 'học', 'kỳ', 'năm', 'trường', 'đại', 'học'}
        meaningful_words = [w for w in words if w not in skip_words]
        subject = meaningful_words[0].capitalize() if meaningful_words else 'MonHoc'

    # Extract exam type
    exam_type = ""
    if any(keyword in header for keyword in ['giữa kỳ', 'giua ky']):
        exam_type = 'GK'
    elif any(keyword in header for keyword in ['cuối kỳ', 'cuoi ky', 'kết thúc']):
        exam_type = 'CK'
    elif 'kiểm tra' in header:
        exam_type = 'KT'
    elif 'thực hành' in header:
        exam_type = 'TH'
    else:
        exam_type = 'DE'

    # Extract year
    current_year = datetime.now().year
    year_match = re.search(r'20\d{2}', header)
    year = year_match.group() if year_match else str(current_year)

    # Extract semester
    semester = ""
    if any(keyword in header for keyword in ['học kỳ 1', 'hk1', 'kỳ 1']):
        semester = '1'
    elif any(keyword in header for keyword in ['học kỳ 2', 'hk2', 'kỳ 2']):
        semester = '2'
    elif any(keyword in header for keyword in ['học kỳ 3', 'hk3', 'kỳ 3']):
        semester = '3'

    return ExamInfo(institution, subject, exam_type, semester, year)


def generate_smart_filename(question_header: str, extension: str = 'pdf') -> str:
    """Generate smart filename from question header"""
    exam_info = extract_exam_info(question_header)
    
    # Build filename components
    components = []
    
    # Add institution
    if exam_info.institution:
        components.append(exam_info.institution)
    
    # Add subject
    if exam_info.subject:
        components.append(exam_info.subject)
    
    # Add exam type with semester if available
    if exam_info.exam_type:
        exam_component = f"{exam_info.exam_type}{exam_info.semester}" if exam_info.semester else exam_info.exam_type
        components.append(exam_component)
    
    # Add year (last 2 digits)
    if exam_info.year:
        components.append(exam_info.year[-2:])
    
    # Join components and ensure it's not too long
    filename = '_'.join(components)
    
    # Fallback if no meaningful components found
    if len(filename) < 3:
        timestamp = datetime.now().strftime("%Y%m%d")
        filename = f"DeThi_{timestamp}"
    
    # Clean filename and add extension
    filename = clean_filename(filename)
    return f"{filename}.{extension}"


def generate_fallback_filename(extension: str = 'pdf') -> str:
    """Generate fallback filename with timestamp"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M")
    return f"DeThi_{timestamp}.{extension}"


def clean_filename(filename: str) -> str:
    """Clean filename for safe file system usage"""
    # Replace non-alphanumeric with underscore
    filename = re.sub(r'[^\w\-_.]', '_', filename)
    # Replace multiple underscores with single
    filename = re.sub(r'_+', '_', filename)
    # Remove leading/trailing underscores
    filename = filename.strip('_')
    # Limit length
    return filename[:50]


def get_smart_filename_for_header(question_header: str, extension: str = 'pdf') -> str:
    """Main function to get smart filename"""
    try:
        return generate_smart_filename(question_header, extension)
    except Exception:
        return generate_fallback_filename(extension)
