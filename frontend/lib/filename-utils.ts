/**
 * Utility functions for generating smart filenames
 */

interface ExamInfo {
  institution?: string;
  subject?: string;
  examType?: string;
  semester?: string;
  year?: string;
}

/**
 * Extract exam information from question header
 */
export function extractExamInfo(questionHeader: string): ExamInfo {
  const header = questionHeader.toLowerCase();
  
  // Extract institution (abbreviated)
  let institution = '';
  if (header.includes('đại học công nghệ') || header.includes('hust') || header.includes('bkhn')) {
    institution = 'HUST';
  } else if (header.includes('đại học bách khoa') || header.includes('bach khoa')) {
    institution = 'BKHN';
  } else if (header.includes('đại học quốc gia')) {
    institution = 'VNU';
  } else if (header.includes('đại học')) {
    institution = 'DH';
  } else {
    institution = 'EXAM';
  }

  // Extract subject (abbreviated)
  let subject = '';
  if (header.includes('xác suất') && header.includes('thống kê')) {
    subject = 'XacSuatTK';
  } else if (header.includes('xác suất')) {
    subject = 'XacSuat';
  } else if (header.includes('thống kê')) {
    subject = 'ThongKe';
  } else if (header.includes('vật lý')) {
    subject = 'VatLy';
  } else if (header.includes('toán')) {
    subject = 'Toan';
  } else if (header.includes('hóa học')) {
    subject = 'HoaHoc';
  } else if (header.includes('tin học') || header.includes('máy tính')) {
    subject = 'TinHoc';
  } else if (header.includes('anh văn') || header.includes('tiếng anh')) {
    subject = 'TiengAnh';
  } else if (header.includes('kinh tế')) {
    subject = 'KinhTe';
  } else if (header.includes('kỹ thuật')) {
    subject = 'KyThuat';
  } else {
    // Extract first meaningful word as subject
    const words = header.split(/\s+/).filter(w => w.length > 2);
    const meaningfulWords = words.filter(w => 
      !['đề', 'thi', 'kiểm', 'tra', 'môn', 'học', 'kỳ', 'năm', 'trường', 'đại', 'học'].includes(w)
    );
    subject = meaningfulWords[0] ? capitalizeFirst(meaningfulWords[0]) : 'MonHoc';
  }

  // Extract exam type
  let examType = '';
  if (header.includes('giữa kỳ') || header.includes('giua ky')) {
    examType = 'GK';
  } else if (header.includes('cuối kỳ') || header.includes('cuoi ky') || header.includes('kết thúc')) {
    examType = 'CK';
  } else if (header.includes('kiểm tra')) {
    examType = 'KT';
  } else if (header.includes('thực hành')) {
    examType = 'TH';
  } else {
    examType = 'DE';
  }

  // Extract year
  const currentYear = new Date().getFullYear();
  const yearMatch = header.match(/20\d{2}/);
  const year = yearMatch ? yearMatch[0] : currentYear.toString();

  // Extract semester
  let semester = '';
  if (header.includes('học kỳ 1') || header.includes('hk1') || header.includes('kỳ 1')) {
    semester = '1';
  } else if (header.includes('học kỳ 2') || header.includes('hk2') || header.includes('kỳ 2')) {
    semester = '2';
  } else if (header.includes('học kỳ 3') || header.includes('hk3') || header.includes('kỳ 3')) {
    semester = '3';
  }

  return {
    institution,
    subject,
    examType,
    semester,
    year
  };
}

/**
 * Generate smart filename from question header
 */
export function generateSmartFilename(questionHeader: string, extension: string = 'pdf'): string {
  const examInfo = extractExamInfo(questionHeader);
  
  // Build filename components
  const components: string[] = [];
  
  // Add institution
  if (examInfo.institution) {
    components.push(examInfo.institution);
  }
  
  // Add subject
  if (examInfo.subject) {
    components.push(examInfo.subject);
  }
  
  // Add exam type with semester if available
  if (examInfo.examType) {
    const examComponent = examInfo.semester ? 
      `${examInfo.examType}${examInfo.semester}` : 
      examInfo.examType;
    components.push(examComponent);
  }
  
  // Add year (last 2 digits)
  if (examInfo.year) {
    components.push(examInfo.year.slice(-2));
  }
  
  // Join components and ensure it's not too long
  let filename = components.join('_');
  
  // Fallback if no meaningful components found
  if (filename.length < 3) {
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    filename = `DeThi_${timestamp}`;
  }
  
  // Add extension
  return `${filename}.${extension}`;
}

/**
 * Capitalize first letter of a string
 */
function capitalizeFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Generate fallback filename with timestamp
 */
export function generateFallbackFilename(extension: string = 'pdf'): string {
  const now = new Date();
  const timestamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, '').slice(0, 12);
  return `DeThi_${timestamp}.${extension}`;
}

/**
 * Clean filename for safe file system usage
 */
export function cleanFilename(filename: string): string {
  return filename
    .replace(/[^\w\-_.]/g, '_')  // Replace non-alphanumeric with underscore
    .replace(/_+/g, '_')        // Replace multiple underscores with single
    .replace(/^_|_$/g, '')      // Remove leading/trailing underscores
    .substring(0, 50);          // Limit length
}
