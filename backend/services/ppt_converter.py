# backend/services/ppt_converter.py

import os
import tempfile
import platform
from typing import Union
from pathlib import Path

def convert_ppt_to_pdf(ppt_content: bytes, filename: str) -> bytes:
    """
    Chuyển đổi file PowerPoint (.ppt/.pptx) thành PDF
    
    Args:
        ppt_content: Nội dung file PowerPoint dưới dạng bytes
        filename: Tên file để xác định định dạng
        
    Returns:
        bytes: Nội dung PDF đã chuyển đổi
        
    Raises:
        Exception: Nếu có lỗi trong quá trình chuyển đổi
    """
    
    # Kiểm tra hệ điều hành
    if platform.system() == "Windows":
        return _convert_ppt_to_pdf_windows(ppt_content, filename)
    else:
        return _convert_ppt_to_pdf_libreoffice(ppt_content, filename)


def _convert_ppt_to_pdf_windows(ppt_content: bytes, filename: str) -> bytes:
    """
    Chuyển đổi PowerPoint sang PDF trên Windows sử dụng COM interface
    """
    try:
        import comtypes.client
        
        # Tạo file tạm thời cho input và output
        with tempfile.TemporaryDirectory() as temp_dir:
            # Xác định phần mở rộng file
            file_ext = Path(filename).suffix.lower()
            if file_ext not in ['.ppt', '.pptx']:
                raise ValueError(f"Định dạng file không được hỗ trợ: {file_ext}")
            
            # Đường dẫn file tạm thời
            temp_ppt_path = os.path.join(temp_dir, f"temp{file_ext}")
            temp_pdf_path = os.path.join(temp_dir, "temp.pdf")
            
            # Ghi nội dung PowerPoint vào file tạm thời
            with open(temp_ppt_path, 'wb') as f:
                f.write(ppt_content)
            
            # Khởi tạo PowerPoint application
            print("🔄 Khởi tạo PowerPoint để chuyển đổi...")
            powerpoint = comtypes.client.CreateObject("PowerPoint.Application")
            powerpoint.Visible = 1
            
            try:
                # Mở presentation
                presentation = powerpoint.Presentations.Open(os.path.abspath(temp_ppt_path))
                
                # Chuyển đổi sang PDF
                # Tham số: FileName, FilterName, IncludeDocProps, IncludeMarkup, IncludeStructureTags, UseDocumentPrintSettings
                presentation.SaveAs(os.path.abspath(temp_pdf_path), 32)  # 32 = ppSaveAsPDF
                
                presentation.Close()
                
                # Đọc file PDF đã tạo
                with open(temp_pdf_path, 'rb') as f:
                    pdf_content = f.read()
                
                print("✅ Chuyển đổi PowerPoint thành công!")
                return pdf_content
                
            finally:
                # Đóng PowerPoint application
                powerpoint.Quit()
                
    except ImportError:
        raise Exception("Không thể import comtypes. Vui lòng cài đặt: pip install comtypes")
    except Exception as e:
        print(f"❌ Lỗi chuyển đổi PowerPoint trên Windows: {e}")
        raise Exception(f"Lỗi chuyển đổi PowerPoint: {str(e)}")


def _convert_ppt_to_pdf_libreoffice(ppt_content: bytes, filename: str) -> bytes:
    """
    Chuyển đổi PowerPoint sang PDF sử dụng LibreOffice (Linux/Mac)
    """
    import subprocess
    
    try:
        # Tạo thư mục tạm thời
        with tempfile.TemporaryDirectory() as temp_dir:
            # Xác định phần mở rộng file
            file_ext = Path(filename).suffix.lower()
            if file_ext not in ['.ppt', '.pptx']:
                raise ValueError(f"Định dạng file không được hỗ trợ: {file_ext}")
            
            # Đường dẫn file tạm thời
            temp_ppt_path = os.path.join(temp_dir, f"temp{file_ext}")
            
            # Ghi nội dung PowerPoint vào file tạm thời
            with open(temp_ppt_path, 'wb') as f:
                f.write(ppt_content)
            
            # Chuyển đổi bằng LibreOffice
            print("🔄 Chuyển đổi PowerPoint bằng LibreOffice...")
            cmd = [
                'libreoffice',
                '--headless',
                '--convert-to', 'pdf',
                '--outdir', temp_dir,
                temp_ppt_path
            ]
            
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            
            if result.returncode != 0:
                raise Exception(f"LibreOffice conversion failed: {result.stderr}")
            
            # Đọc file PDF đã tạo
            pdf_path = os.path.join(temp_dir, "temp.pdf")
            if not os.path.exists(pdf_path):
                raise Exception("File PDF không được tạo ra")
            
            with open(pdf_path, 'rb') as f:
                pdf_content = f.read()
            
            print("✅ Chuyển đổi PowerPoint thành công bằng LibreOffice!")
            return pdf_content
            
    except FileNotFoundError:
        raise Exception("LibreOffice không được cài đặt. Vui lòng cài đặt LibreOffice để chuyển đổi PowerPoint trên Linux/Mac")
    except subprocess.TimeoutExpired:
        raise Exception("Quá thời gian chờ khi chuyển đổi PowerPoint")
    except Exception as e:
        print(f"❌ Lỗi chuyển đổi PowerPoint bằng LibreOffice: {e}")
        raise Exception(f"Lỗi chuyển đổi PowerPoint: {str(e)}")


def is_powerpoint_file(filename: str) -> bool:
    """
    Kiểm tra xem file có phải là PowerPoint hay không
    
    Args:
        filename: Tên file cần kiểm tra
        
    Returns:
        bool: True nếu là file PowerPoint, False nếu không
    """
    if not filename:
        return False
        
    file_ext = Path(filename).suffix.lower()
    return file_ext in ['.ppt', '.pptx']


def get_content_type_for_file(filename: str) -> str:
    """
    Trả về content type phù hợp cho file
    
    Args:
        filename: Tên file
        
    Returns:
        str: Content type
    """
    if not filename:
        return "application/octet-stream"
        
    file_ext = Path(filename).suffix.lower()
    
    content_types = {
        '.pdf': 'application/pdf',
        '.ppt': 'application/vnd.ms-powerpoint',
        '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    }
    
    return content_types.get(file_ext, "application/octet-stream")
