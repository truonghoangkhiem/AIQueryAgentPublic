"use client";

import { InteractiveHoverButton } from "@/components/eldoraui/interactivebutton";
import { ColourfulText } from "@/components/ui/colourful-text";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Inputp as SingleLineInput } from "@/components/ui/apikeyinput";
import { Label } from "@/components/ui/label";
import { MainMenusGradientCard } from "@/components/eldoraui/animatedcard";
import { ArrowButton } from "@/components/eldoraui/arrowbutton";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import React, { useState, useEffect, useRef, useCallback, ReactNode } from "react";
import {
  RefreshCw,
  CheckCircle,
  Loader2,
  Info,
  AlertTriangle,
  FileSearch,
  ScanEye,
  ArrowLeft,
  Bot,
  Upload,
  Settings,
  Download,
  Eye,
  Sparkles,
  BookOpen,
  Clock,
  FileText,
  Target,
} from "lucide-react";
import { saveAs } from "file-saver";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExtractedDataEditor } from "@/components/ExtractedDataEditor";
import { generateSmartFilename, generateFallbackFilename } from "@/lib/filename-utils";
import { useConvex } from "convex/react";
import { uploadFilesAndGetUrls, getFileUrlsFromConvex } from "@/lib/file-upload-utils";
import { api } from "@/convex/_generated/api";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000'; 

// Định nghĩa kiểu cho extracted data 
interface ExtractedData {
  InstitutionName: string;
  SubjectName: string;
  ExamDuration: string;
  TotalQuestions: number;
  NumMCQ: number;
  NumEssayQuestions: number;
  NumShortAnswerQuestions: number;
  ExamFocusDescription: string;
  ExamType: string;
  TotalMarks: number;
  DifficultyLevels: string;
  SpecificTopics: string;
}

// Định nghĩa kiểu cho trạng thái agent
interface AgentProgressState {
  name: string;
  status: "pending" | "running" | "completed" | "error";
  error_message?: string;
}

const AGENT_NAMES = [
  "Extractor",
  "QuestionCreator",
  "QuestionAnalysis",
  "Formatter",
  "LaTeXFormatter",
];

function Page() {
  const convex = useConvex();
  const [isMounted, setIsMounted] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [forceRecovery, setForceRecovery] = useState(false);
  
  // Debug: Track when files state changes
  useEffect(() => {
    console.log("🔄 Files state changed:", files.length, "files:", files.map(f => f.name));
  }, [files]);
  const [institutionName, setInstitutionName] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [examDuration, setExamDuration] = useState("");
  const [examType, setExamType] = useState("");
  const [totalQuestions, setTotalQuestions] = useState("");
  const [numEssayQuestions, setNumEssayQuestions] = useState("");
  const [numMcqQuestions, setNumMcqQuestions] = useState("");
  const [numShortAnswerQuestions, setNumShortAnswerQuestions] = useState("");
  const [examFocusDescription, setExamFocusDescription] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ReactNode | null>(null);
  const [isFormSubmittedAndUploaded, setIsFormSubmittedAndUploaded] = useState(false);
  const [isGeneratingStream, setIsGeneratingStream] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [generatedMarkdown, setGeneratedMarkdown] = useState<string | null>(null);
  const [isConvertingToDocx, setIsConvertingToDocx] = useState(false);
  const [isConvertingToPdf, setIsConvertingToPdf] = useState(false);
  const [isPreviewingText, setIsPreviewingText] = useState(false);
  const [debugText, setDebugText] = useState("");
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [examSavedNotification, setExamSavedNotification] = useState<string | null>(null);

  // New states for extraction workflow
  const [isExtracting, setIsExtracting] = useState(false);
  const [isEditingExtraction, setIsEditingExtraction] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedData | null>(null);

  const [uploadedFileIds, setUploadedFileIds] = useState<string[]>([]);
  const [filesUploaded, setFilesUploaded] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const accumulatedMarkdownRef = useRef<string>("");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Effect to recover files from uploadedFileIds when component mounts or uploadedFileIds changes
  useEffect(() => {
    const recoverFiles = async () => {
      console.log("🔍 Recovery check:", {
        uploadedFileIds: uploadedFileIds.length,
        files: files.length,
        filesUploaded,
        isMounted,
        convex: !!convex,
        error: error ? "has error" : null // Simplified error display
      });
      
      // Recover files if:
      // 1. We have uploaded file IDs but no files in state
      // 2. Files were successfully uploaded before
      // 3. Component is mounted and convex is ready
      // 4. OR if there's a validation error (files got cleared during error state)  
      // 5. OR if force recovery is triggered
      const shouldRecover = uploadedFileIds.length > 0 && 
                           files.length === 0 && 
                           filesUploaded && 
                           isMounted && 
                           convex &&
                           (error === null || forceRecovery);
                           
      if (shouldRecover) {
        try {
          console.log("🔄 Recovering files from Convex IDs:", uploadedFileIds);
          
          // Get file metadata from Convex
          const fileMetadata = await Promise.all(
            uploadedFileIds.map(async (id) => {
              try {
                return await convex.query(api.files.getFileById, { id: id as any });
              } catch (error) {
                console.error(`Error getting file ${id}:`, error);
                return null;
              }
            })
          );
          
          // Filter out null results and create placeholder File objects
          const validFiles = fileMetadata.filter((fileData): fileData is NonNullable<typeof fileData> => fileData !== null);
          if (validFiles.length > 0) {
            // Create placeholder File objects for display
            const placeholderFiles = validFiles.map((fileData) => {
              // Create a minimal File-like object for display purposes
              const blob = new Blob([''], { type: fileData.contentType || 'application/pdf' });
              const file = new File([blob], fileData.filename, { type: fileData.contentType || 'application/pdf' });
              return file;
            });
            
            setFiles(placeholderFiles);
            setForceRecovery(false); // Reset force recovery flag
            console.log("✅ Files recovered from Convex:", placeholderFiles.map(f => f.name));
          } else {
            console.log("⚠️ No valid files found for recovery");
          }
        } catch (error) {
          console.error("❌ Error recovering files:", error);
        }
      }
    };

    // Run recovery with a small delay to ensure all state updates are complete
    const timeoutId = setTimeout(recoverFiles, 100);
    return () => clearTimeout(timeoutId);
  }, [uploadedFileIds, files.length, filesUploaded, isMounted, convex, error, forceRecovery]);

  const [agentStates, setAgentStates] = useState<AgentProgressState[]>(
    AGENT_NAMES.map((name) => ({ name, status: "pending" }))
  );

  const resetAgentStates = useCallback(() => {
    setAgentStates(
      AGENT_NAMES.map((name) => ({
        name,
        status: "pending",
        error_message: undefined,
      }))
    );
  }, []);

  const cleanupEventSource = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  const resetForm = () => {
    setFiles([]);
    setUploadedFileIds([]);
    setFilesUploaded(false);
    setGeneratedMarkdown(null);
    setIsPreviewing(false);
    setError(null);
    setIsEditingExtraction(false);
    setExtractedData(null);
    resetAgentStates();
  };

  const handleFileUpload = useCallback(async (newFiles: File[]) => {
    // Only update files if there are actually new files to set
    // This prevents clearing files when user opens dialog but cancels
    if (newFiles.length > 0) {
      setFiles(newFiles);
    }
    
    // Only clear uploaded file IDs if files actually changed
    // Keep the IDs if same files are re-selected
    const currentFileNames = files.map(f => f.name).sort().join(',');
    const newFileNames = newFiles.map(f => f.name).sort().join(',');
    
    console.log("📂 File comparison:", {
      currentFileNames,
      newFileNames,
      currentLength: files.length,
      newLength: newFiles.length,
      different: currentFileNames !== newFileNames
    });
    
    // Handle different scenarios:
    // 1. New files selected → upload them
    // 2. Dialog canceled (newFiles empty but files exist) → keep current state  
    // 3. Files explicitly cleared → reset state
    
    if (newFiles.length > 0) {
      // Scenario 1: New files selected
      if (currentFileNames !== newFileNames) {
        console.log("📤 New files selected, uploading...");
        setUploadedFileIds([]);
        setFilesUploaded(false);
        
        // Auto-upload files to Convex for better UX
        try {
          console.log("📤 Auto-uploading files to Convex...");
          const { fileIds } = await uploadFilesAndGetUrls(newFiles, convex);
          setUploadedFileIds(fileIds);
          setFilesUploaded(true);
          console.log("✅ Files auto-uploaded successfully:", fileIds);
          
          // Show success notification
          setExamSavedNotification("✅ Files đã được lưu trữ thành công!");
          setTimeout(() => setExamSavedNotification(null), 3000);
        } catch (uploadError) {
          console.error("❌ Auto-upload failed:", uploadError);
          // Don't set error, user can still try manual upload
        }
      } else {
        console.log("📋 Same files selected, keeping current state");
      }
    } else if (files.length > 0) {
      // Scenario 2: Dialog canceled, keep current files
      console.log("⚠️ Dialog canceled, keeping current files");
      // Do nothing - preserve current state
    } else {
      // Scenario 3: No files currently and no files selected
      console.log("🗑️ No files selected");
      // Already in empty state, do nothing
    }
    
    // Only reset results if we're not in an error state (preserve files on validation errors)
    if (!error) {
      setGeneratedMarkdown(null);
      setIsPreviewing(false);
      resetAgentStates();
    }
    
    // Always clear form validation errors when files change
    if (error) {
      setError(null);
    }
  }, [resetAgentStates, files, error, convex]);
  
  const validateForm = () => {
    if (!institutionName.trim()) { setError("Tên trường là bắt buộc."); return false; }
    if (!subjectName.trim()) { setError("Môn học là bắt buộc."); return false; }
    if (!examDuration.trim()) { setError("Thời gian làm bài là bắt buộc."); return false; }
    if (!examType.trim()) { setError("Loại kỳ thi là bắt buộc."); return false; }
    if (!totalQuestions.trim() || isNaN(parseInt(totalQuestions)) || parseInt(totalQuestions) <= 0) { setError("Tổng số câu hỏi phải là một số dương."); return false; }
    const totalQ = parseInt(totalQuestions);
    const essayQ = numEssayQuestions.trim() ? parseInt(numEssayQuestions) : 0;
    const mcqQ = numMcqQuestions.trim() ? parseInt(numMcqQuestions) : 0;
    const shortQ = numShortAnswerQuestions.trim() ? parseInt(numShortAnswerQuestions) : 0;
    if (isNaN(essayQ) || essayQ < 0) { setError("Số câu tự luận phải là một số không âm."); return false; }
    if (isNaN(mcqQ) || mcqQ < 0) { setError("Số câu trắc nghiệm phải là một số không âm."); return false; }
    if (isNaN(shortQ) || shortQ < 0) { setError("Số câu trả lời ngắn phải là một số không âm."); return false; }
    if (essayQ + mcqQ + shortQ !== totalQ) { 
      const errorNode = (
        <>
          {`❌ Số câu hỏi không khớp: ${essayQ} tự luận + ${mcqQ} trắc nghiệm + ${shortQ} trả lời ngắn = ${essayQ + mcqQ + shortQ}, nhưng tổng câu hỏi là ${totalQ}.`}
          {filesUploaded && (
            <>
              <br />
              {'✅ Files đã được lưu, bạn chỉ cần sửa số liệu và thử lại!'}
            </>
          )}
        </>
      );
      setError(errorNode);
      return false; 
    }
    if (files.length === 0) { setError("Vui lòng tải lên ít nhất một tệp PDF."); return false; }
    setError(null);
    return true;
  };

  const buildEffectiveHeadersAndDescriptions = () => {
    const headerParts = [];
    if (institutionName) headerParts.push(`Institution Name: ${institutionName}`);
    if (subjectName) headerParts.push(`Subject: ${subjectName}`);
    if (examType) headerParts.push(`Exam Type: ${examType}`);
    if (examDuration) headerParts.push(`Exam Duration: ${examDuration}`);
    const effectiveQuestionHeader = headerParts.join(" - ") || "Exam Details";
    return { effectiveQuestionHeader };
  };

  const handleDownloadDocx = async () => {
    if (!generatedMarkdown) {
      setError("Không có nội dung để tải xuống.");
      return;
    }

    setIsConvertingToDocx(true);
    setError(null);

    try {
      const { effectiveQuestionHeader } = buildEffectiveHeadersAndDescriptions();

      const response = await fetch(`${API_BASE_URL}/api/convert-to-docx`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          markdownContent: generatedMarkdown,
          questionHeader: effectiveQuestionHeader,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Lỗi không xác định khi chuyển đổi DOCX." }));
        throw new Error(errorData.detail);
      }
      
      const blob = await response.blob();
      const smartFilename = generateSmartFilename(effectiveQuestionHeader, 'docx');
      saveAs(blob, smartFilename);

    } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo tệp DOCX.");
    } finally {
        setIsConvertingToDocx(false);
    }
  };

  const handleDownloadPdf = async (forceRegenerate: boolean = false) => {
    if (!generatedMarkdown) {
      setError("Không có nội dung để tải xuống PDF.");
      return;
    }

    setIsConvertingToPdf(true);
    setError(null);

    try {
      const { effectiveQuestionHeader } = buildEffectiveHeadersAndDescriptions();

      let latexContent;

      if (forceRegenerate) {
        // Tạo PDF mới - bỏ qua cache
        console.log("🔄 Tạo PDF mới (bỏ qua cache) cho đề thi mới nhất");
        
        try {
          // Lấy thông tin đề thi mới nhất để có filename
          const latestExamResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/latest`);
          if (!latestExamResponse.ok) {
            throw new Error("Không thể lấy thông tin đề thi mới nhất");
          }
          const latestExamData = await latestExamResponse.json();
          if (!latestExamData.latest_exam) {
            throw new Error("Không tìm thấy đề thi mới nhất");
          }
          const examFilename = latestExamData.latest_exam.filename;

          const latexResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${examFilename}/latex`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            }
          });

          if (!latexResponse.ok) {
            const errorData = await latexResponse.json().catch(() => ({ detail: "Lỗi không xác định khi tạo LaTeX." }));
            throw new Error(errorData.detail);
          }

          const latexData = await latexResponse.json();
          latexContent = latexData.latex_content;
        } catch (examError: unknown) {
          // Nếu không thể làm việc với exam system, báo lỗi rõ ràng
          console.error("❌ Không thể tạo PDF mới:", examError);
          throw new Error("Không thể tạo PDF mới. Vui lòng kiểm tra lại hệ thống đề thi.");
        }
      } else {
        // Tải PDF - ưu tiên cache của đề thi mới nhất, fallback tạo mới
        console.log("📁 Kiểm tra LaTeX có sẵn cho đề thi mới nhất");
        
        try {
          // Lấy thông tin đề thi mới nhất để có filename
          const latestExamResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/latest`);
          if (!latestExamResponse.ok) {
            throw new Error("Không thể lấy thông tin đề thi mới nhất");
          }
          const latestExamData = await latestExamResponse.json();
          if (!latestExamData.latest_exam) {
            throw new Error("Không tìm thấy đề thi mới nhất");
          }
          const examFilename = latestExamData.latest_exam.filename;

          // Kiểm tra xem đề thi này đã có LaTeX chưa
          const checkLatexResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${examFilename}/latex`);
          
          if (checkLatexResponse.ok) {
            const checkData = await checkLatexResponse.json();
            
            if (checkData.has_latex) {
              // Đề thi đã có LaTeX, dùng luôn
              latexContent = checkData.latex_content;
              console.log(`📁 Sử dụng LaTeX có sẵn cho đề thi: ${examFilename}`);
            } else {
              // Đề thi chưa có LaTeX, tạo mới
              console.log(`🔄 Tạo LaTeX mới cho đề thi: ${examFilename}`);
              
              const generateResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${examFilename}/latex`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                }
              });

              if (!generateResponse.ok) {
                const errorData = await generateResponse.json().catch(() => ({ detail: "Lỗi không xác định khi tạo LaTeX." }));
                throw new Error(errorData.detail);
              }

              const generateData = await generateResponse.json();
              latexContent = generateData.latex_content;
            }
          } else {
            // Nếu không thể kiểm tra cache, thử tạo LaTeX mới
            console.log(`⚠️ Không thể kiểm tra cache, thử tạo LaTeX mới cho đề thi: ${examFilename}`);
            
            const generateResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${examFilename}/latex`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              }
            });

            if (!generateResponse.ok) {
              const errorData = await generateResponse.json().catch(() => ({ detail: "Lỗi không xác định khi tạo LaTeX." }));
              throw new Error(errorData.detail);
            }

            const generateData = await generateResponse.json();
            latexContent = generateData.latex_content;
            console.log(`🔄 Đã tạo LaTeX mới cho đề thi: ${examFilename}`);
          }
        } catch (examError: unknown) {
          // Fallback: Nếu không thể làm việc với exam system, báo lỗi rõ ràng
          console.error("❌ Không thể sử dụng hệ thống exam-specific:", examError);
          throw new Error("Không thể tải PDF. Vui lòng thử tạo đề thi mới hoặc kiểm tra lại hệ thống.");
        }
      }

      // Convert LaTeX sang PDF
      const pdfResponse = await fetch(`${API_BASE_URL}/api/convert-to-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          latexContent: latexContent,
          questionHeader: effectiveQuestionHeader,
        }),
      });

      if (!pdfResponse.ok) {
        const errorData = await pdfResponse.json().catch(() => ({ detail: "Lỗi không xác định khi chuyển đổi PDF." }));
        throw new Error(errorData.detail);
      }
      
      const blob = await pdfResponse.blob();
      const smartFilename = generateSmartFilename(effectiveQuestionHeader, 'pdf');
      const filename = forceRegenerate ? 
        smartFilename.replace('.pdf', '_new.pdf') : 
        smartFilename;
      saveAs(blob, filename);

    } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo tệp PDF.");
    } finally {
        setIsConvertingToPdf(false);
    }
  };

  const handlePreviewExtraction = async () => {
     if (files.length === 0) { setError("Vui lòng tải lên một tệp trước khi xem trước."); return; }
    setIsPreviewingText(true);
    setError(null);
    try {
        // Upload files to Convex and get URLs
        const { fileUrls } = await uploadFilesAndGetUrls(files, convex);
        
        const formData = new FormData();
        fileUrls.forEach((url: string) => formData.append(`file_urls`, url));
        const response = await fetch(`${API_BASE_URL}/api/debug/extract-text`, { method: 'POST', body: formData });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || "Trích xuất văn bản thất bại.");
        }
        const data = await response.json();
        setDebugText(data.extractedText);
        setShowDebugModal(true);
    } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Lỗi khi xem trước văn bản.");
    } finally {
        setIsPreviewingText(false);
    }
  };

  const handleSubmitInitialForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsExtracting(true);
    setError(null);
    setGeneratedMarkdown(null);
    setIsPreviewing(false);
    resetAgentStates();

    try {
      // Step 1: Get file URLs (files should already be uploaded by auto-upload)
      let fileIds = uploadedFileIds;
      let fileUrls: string[] = [];
      
      if (filesUploaded && uploadedFileIds.length === files.length) {
        // Files already uploaded, get URLs from existing file IDs
        console.log("📁 Using existing uploaded files:", fileIds);
        fileUrls = await getFileUrlsFromConvex(fileIds, convex);
        console.log("✅ Got file URLs from existing uploads:", fileUrls);
      } else {
        // Files not uploaded yet, upload now
        console.log("📤 Uploading files to Convex...");
        const uploadResult = await uploadFilesAndGetUrls(files, convex);
        fileIds = uploadResult.fileIds;
        fileUrls = uploadResult.fileUrls;
        console.log("✅ Files uploaded to Convex:", { fileIds, fileUrls });
        
        setUploadedFileIds(fileIds);
        setFilesUploaded(true);
      }

      // Step 2: Extract requirements using unified endpoint with file URLs
      const formData = new FormData();
      fileUrls.forEach((url) => formData.append(`file_urls`, url));
      formData.append('institution_name', institutionName);
      formData.append('subject_name', subjectName);
      formData.append('exam_duration', examDuration);
      formData.append('exam_type', examType);
      formData.append('total_questions', totalQuestions);
      formData.append('num_essay_questions', numEssayQuestions || '0');
      formData.append('num_mcq_questions', numMcqQuestions || '0');
      formData.append('num_short_answer_questions', numShortAnswerQuestions || '0');
      formData.append('exam_focus_description', examFocusDescription);
      formData.append('step', 'extract'); // Use unified endpoint with extract step

      const extractResponse = await fetch(`${API_BASE_URL}/api/generate-questions-unified`, {
        method: "POST",
        body: formData,
      });

      if (!extractResponse.ok) {
        const errorData = await extractResponse.text();
        throw new Error(errorData || "Lỗi khi trích xuất thông tin.");
      }

      // Handle streaming response
      const reader = extractResponse.body?.getReader();
      if (!reader) {
        throw new Error("Không thể đọc phản hồi từ server.");
      }

      const decoder = new TextDecoder();
      let buffer = '';

      console.log("🚀 Starting to read SSE stream..."); // Debug log

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log("✅ Stream reading completed"); // Debug log
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        console.log("📥 Received chunk:", chunk); // Debug log
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          console.log("🔍 Processing line:", line); // Debug log
          if (line.startsWith('data: ')) {
            try {
              const jsonStr = line.substring(6);
              console.log("🔍 JSON string:", jsonStr); // Debug log
              const eventData = JSON.parse(jsonStr);
              console.log("🔍 Parsed event data:", eventData); // Debug log
              const { event, data } = eventData;
              
              if (event === 'debug') {
                const parsedData = JSON.parse(data);
                console.log("🎯 Debug event received:", parsedData);
              } else if (event === 'extraction_complete') {
                const parsedData = JSON.parse(data);
                console.log("🎯 Extraction complete event received:", parsedData);
                
                if (parsedData.extracted_data) {
                  // Direct extraction data in event
                  setExtractedData(parsedData.extracted_data);
                  setIsEditingExtraction(true);
                } else if (parsedData.session_id) {
                  // Fetch extraction data using session ID
                  console.log("🔄 Fetching extraction data using session ID:", parsedData.session_id);
                  try {
                    const sessionResponse = await fetch(`${API_BASE_URL}/api/get-session-data/${parsedData.session_id}`);
                    if (sessionResponse.ok) {
                      // For now, create dummy extracted data - in practice this would come from session
                      setExtractedData({
                        InstitutionName: institutionName,
                        SubjectName: subjectName,
                        ExamDuration: examDuration,
                        ExamType: examType,
                        TotalQuestions: parseInt(totalQuestions),
                        NumMCQ: parseInt(numMcqQuestions) || 0,
                        NumEssayQuestions: parseInt(numEssayQuestions) || 0,
                        NumShortAnswerQuestions: parseInt(numShortAnswerQuestions) || 0,
                        ExamFocusDescription: examFocusDescription || '',
                        TotalMarks: 100, // Default value
                        DifficultyLevels: 'Mixed', // Default value
                        SpecificTopics: 'General' // Default value
                      });
                      setIsEditingExtraction(true);
                    } else {
                      throw new Error("Failed to fetch session data");
                    }
                  } catch (sessionError) {
                    console.error("Error fetching session data:", sessionError);
                    throw new Error("Không thể lấy dữ liệu phiên làm việc.");
                  }
                } else {
                  throw new Error("Không thể trích xuất thông tin từ yêu cầu của bạn.");
                }
              } else if (event === 'error') {
                const parsedData = JSON.parse(data);
                throw new Error(parsedData.message || "Lỗi khi trích xuất thông tin.");
              }
            } catch (parseError) {
              console.error("Error parsing SSE data:", parseError);
            }
          }
        }
      }

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi không xác định khi trích xuất thông tin.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirmExtractedData = async (editedData: ExtractedData) => {
    if (!editedData) return;

    setIsGeneratingStream(true);
    setIsEditingExtraction(false);
    setError(null);
    resetAgentStates();

    try {
      // Step 2: Generate questions using unified endpoint with extracted data
      // Get file URLs from uploaded Convex files
      const fileUrls = await getFileUrlsFromConvex(uploadedFileIds, convex);
      
      const formData = new FormData();
      fileUrls.forEach((url) => formData.append(`file_urls`, url));
      formData.append('institution_name', institutionName);
      formData.append('subject_name', subjectName);
      formData.append('exam_duration', examDuration);
      formData.append('exam_type', examType);
      formData.append('total_questions', totalQuestions);
      formData.append('num_essay_questions', numEssayQuestions || '0');
      formData.append('num_mcq_questions', numMcqQuestions || '0');
      formData.append('num_short_answer_questions', numShortAnswerQuestions || '0');
      formData.append('exam_focus_description', examFocusDescription);
      formData.append('step', 'generate'); // Use unified endpoint with generate step
      formData.append('extracted_data', JSON.stringify(editedData));

      const generateResponse = await fetch(`${API_BASE_URL}/api/generate-questions-unified`, {
        method: "POST",
        body: formData,
      });

      if (!generateResponse.ok) {
        const errorData = await generateResponse.text();
        throw new Error(errorData || "Lỗi khi tạo câu hỏi.");
      }

      // Handle streaming response for generation
      const reader = generateResponse.body?.getReader();
      if (!reader) {
        throw new Error("Không thể đọc phản hồi từ server.");
      }

      const decoder = new TextDecoder();
      let buffer = '';
      accumulatedMarkdownRef.current = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const eventData = JSON.parse(line.substring(6));
              const { event, data } = eventData;
              
              if (event === 'agent_update') {
                const parsedData = JSON.parse(data);
                setAgentStates((prevStates) => {
                  const agentIndex = AGENT_NAMES.indexOf(parsedData.agent);
                  if (agentIndex === -1) return prevStates;
                  return prevStates.map((agent, index) => {
                    if (index < agentIndex) return { ...agent, status: "completed" };
                    if (index === agentIndex) return { ...agent, status: "running" };
                    return agent;
                  });
                });
              } else if (event === 'final_markdown') {
                const parsedData = JSON.parse(data);
                setGeneratedMarkdown(parsedData.markdown);
                setIsPreviewing(true);
                // Show notification that exam has been saved
                setExamSavedNotification("✅ Đề thi đã được lưu vào hệ thống. Bạn có thể tải PDF ngay hoặc quản lý sau trong trang Quản lý đề thi");
                // Auto-hide notification after 8 seconds
                setTimeout(() => setExamSavedNotification(null), 8000);
              } else if (event === 'generation_complete') {
                setIsGeneratingStream(false);
                break;
              } else if (event === 'error') {
                const parsedData = JSON.parse(data);
                throw new Error(parsedData.message || "Lỗi khi tạo câu hỏi.");
              }
            } catch (parseError) {
              console.error("Error parsing SSE data:", parseError);
            }
          }
        }
      }

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi không xác định khi tạo câu hỏi.");
      setIsGeneratingStream(false);
    }
  };

  const handleCancelExtraction = () => {
    setIsEditingExtraction(false);
    setExtractedData(null);
  };

  const startGenerationStream = useCallback(
    (fileIdsToUse: string[]) => {
      cleanupEventSource();
      accumulatedMarkdownRef.current = "";
      setGeneratedMarkdown(null);
      setError(null);
      setIsPreviewing(false);
      setIsGeneratingStream(true);
      resetAgentStates(); 
      
      const params = new URLSearchParams();
      params.set("institutionName", institutionName);
      params.set("subjectName", subjectName);
      params.set("examDuration", examDuration);
      params.set("examType", examType);
      params.set("totalQuestions", totalQuestions);
      params.set("numEssayQuestions", numEssayQuestions);
      params.set("numMcqQuestions", numMcqQuestions);
      params.set("numShortAnswerQuestions", numShortAnswerQuestions);
      params.set("examFocusDescription", examFocusDescription);
      params.set("uploadedFiles", fileIdsToUse.join(","));

      const requestUrl = `${API_BASE_URL}/api/generate-questions?${params.toString()}`;
      const esInstance = new EventSource(requestUrl);
      eventSourceRef.current = esInstance;

      esInstance.onopen = () => setIsGeneratingStream(true);

      esInstance.addEventListener("agent_update", (event: Event) => {
        const messageEvent = event as MessageEvent;
        try {
          const data = JSON.parse(messageEvent.data);
          setAgentStates((prevStates) => {
            const agentIndex = AGENT_NAMES.indexOf(data.agent);
            if (agentIndex === -1) return prevStates;
            return prevStates.map((agent, index) => {
              if (index < agentIndex) return { ...agent, status: "completed" };
              if (index === agentIndex) return { ...agent, status: "running" };
              return agent;
            });
          });
        } catch (e) { console.error("Lỗi 'agent_update':", e); }
      });

      esInstance.addEventListener("final_markdown", (event: Event) => {
        const messageEvent = event as MessageEvent;
        try {
            const data = JSON.parse(messageEvent.data);
            accumulatedMarkdownRef.current = data.markdown;
            setGeneratedMarkdown(data.markdown);
            // Show notification that exam has been saved
            setExamSavedNotification("✅ Đề thi đã được lưu vào hệ thống. Bạn có thể tải PDF ngay hoặc quản lý sau trong trang Quản lý đề thi");
            // Auto-hide notification after 8 seconds
            setTimeout(() => setExamSavedNotification(null), 8000);
        } catch (e) { console.error("Lỗi 'final_markdown':", e); }
      });

      esInstance.addEventListener("generation_complete", () => {
        setIsGeneratingStream(false);
        if (accumulatedMarkdownRef.current) {
            setIsPreviewing(true);
            setAgentStates(prev => prev.map(s => ({ ...s, status: 'completed' })));
        } else if (!error) {
             setError("Hoàn thành nhưng không có nội dung được tạo ra.");
        }
        cleanupEventSource();
      });
      
      esInstance.addEventListener('error', (event) => {
        const messageEvent = event as MessageEvent;
        if(messageEvent.data) {
           try {
             const data = JSON.parse(messageEvent.data);
             setError(data.message || "Lỗi từ server.");
           } catch {
             setError("Lỗi không xác định từ server.");
           }
        } else {
            console.warn("FE: Đã nhận được sự kiện 'error' rỗng, có thể do kết nối đóng. Bỏ qua.");
        }
        setIsGeneratingStream(false);
        setAgentStates(prev => prev.map(s => s.status === 'running' ? {...s, status: 'error', error_message: "Lỗi"} : s));
        cleanupEventSource();
      });
    },
    [
        institutionName, subjectName, examDuration, examType, 
        totalQuestions, numEssayQuestions, numMcqQuestions, 
        numShortAnswerQuestions, examFocusDescription, error, resetAgentStates
    ]
  );
  
  useEffect(() => {
    if (isFormSubmittedAndUploaded && uploadedFileIds.length > 0) {
      startGenerationStream(uploadedFileIds);
      setIsFormSubmittedAndUploaded(false); 
    }
  }, [isFormSubmittedAndUploaded, uploadedFileIds, startGenerationStream]);
  
  useEffect(() => {
    return () => cleanupEventSource();
  }, []);

  const handleContentScroll = useCallback(() => {
    if (!contentRef.current) return;
    // Scroll logic removed as showScrollButton is not used
  }, []);

  useEffect(() => {
    const currentRef = contentRef.current;
    if (currentRef) {
      currentRef.addEventListener("scroll", handleContentScroll);
      return () => currentRef.removeEventListener("scroll", handleContentScroll);
    }
  }, [handleContentScroll]);

  const handleGoBackToForm = (keepFiles: boolean = true) => {
    cleanupEventSource();
    setIsFormSubmittedAndUploaded(false);
    setIsGeneratingStream(false);
    setIsPreviewing(false);
    setGeneratedMarkdown(null);
    accumulatedMarkdownRef.current = "";
    
    // Only clear files if explicitly requested
    if (!keepFiles) {
      setFiles([]);
      setUploadedFileIds([]);
      setFilesUploaded(false);
    }
    
    setError(null);
    setIsLoading(false);
    // Reset new extraction states
    setIsExtracting(false);
    setIsEditingExtraction(false);
    setExtractedData(null);
    // Clear exam saved notification
    setExamSavedNotification(null);
    resetAgentStates();
  };

  const renderProgressBar = () => {
    const completedAgentsCount = agentStates.filter(s => s.status === "completed").length;
    const runningAgentIndex = agentStates.findIndex(s => s.status === "running");
    const totalAgents = AGENT_NAMES.length;
    let overallProgress = (completedAgentsCount / totalAgents) * 100;
    if (runningAgentIndex !== -1) {
        overallProgress = ((completedAgentsCount + 0.5) / totalAgents) * 100;
    }
    
    const hasError = agentStates.some((agent) => agent.status === "error");
    const progressColor = hasError ? "from-red-500 to-red-600" : (overallProgress >= 100 ? "from-green-500 to-green-600" : "from-blue-500 to-indigo-500");
    let progressStatusText = `Đang xử lý: ${completedAgentsCount}/${totalAgents} bước hoàn tất`;
    if (hasError) {
        const errorAgent = agentStates.find((a) => a.status === "error");
        progressStatusText = `Lỗi ở bước ${errorAgent?.name || "không xác định"}`;
    } else if (overallProgress >= 100 && !isGeneratingStream) {
        progressStatusText = `Hoàn thành tạo đề thi`;
    }

    return (
      <div className="w-full p-6 space-y-6">
        <div className="text-center mb-6">
          <div className="flex items-center justify-center mb-3">
            <Bot className="w-8 h-8 text-blue-600 mr-3" />
            <h3 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              AI đang tạo đề thi
            </h3>
          </div>
          <p className="text-gray-600">Vui lòng chờ trong khi hệ thống xử lý...</p>
        </div>

        {/* Modern Progress Bar */}
        <div className="relative">
          <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
            <motion.div 
              className={`bg-gradient-to-r ${progressColor} h-full rounded-full relative`}
              initial={{ width: 0 }}
              animate={{ width: `${overallProgress}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            >
              {isGeneratingStream && !hasError && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-shimmer" />
              )}
            </motion.div>
          </div>
          <div className="flex justify-between mt-2 text-sm text-gray-600">
            <span>0%</span>
            <span className={hasError ? "text-red-600" : "text-blue-600"}>{Math.round(overallProgress)}%</span>
            <span>100%</span>
          </div>
        </div>

        <div className="text-center">
          <p className={`text-lg font-medium ${hasError ? "text-red-600" : "text-blue-600"}`}>
            {progressStatusText}
          </p>
        </div>

        {/* Agent Status Cards */}
        <div className="grid gap-4">
          {agentStates.map((agent, index) => (
            <motion.div 
              key={index}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`flex items-center space-x-4 p-4 rounded-xl border transition-all duration-300 ${
                agent.status === "running" ? "bg-blue-50 border-blue-200 shadow-lg shadow-blue-100"
                : agent.status === "completed" ? "bg-green-50 border-green-200"
                : agent.status === "error" ? "bg-red-50 border-red-200"
                : "bg-gray-50 border-gray-200"
              }`}
            >
              <div className="flex-shrink-0">
                {agent.status === "pending" && (
                  <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                    <div className="w-3 h-3 rounded-full bg-gray-400" />
                  </div>
                )}
                {agent.status === "running" && (
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 text-blue-600 animate-spin" />
                  </div>
                )}
                {agent.status === "completed" && (
                  <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                  </div>
                )}
                {agent.status === "error" && (
                  <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center">
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                  </div>
                )}
              </div>
              
              <div className="flex-grow">
                <p className={`font-semibold ${
                  agent.status === "error" ? "text-red-700"
                  : agent.status === "running" ? "text-blue-700"
                  : agent.status === "completed" ? "text-green-700"
                  : "text-gray-600"
                }`}>
                  {index + 1}. {agent.name}
                </p>
                {agent.status === "running" && (
                  <p className="text-sm text-blue-600 mt-1">Đang xử lý...</p>
                )}
                {agent.status === "completed" && (
                  <p className="text-sm text-green-600 mt-1">Hoàn thành</p>
                )}
                {agent.error_message && (
                  <p className="text-sm text-red-600 mt-1">{agent.error_message}</p>
                )}
              </div>
              
              {agent.status === "running" && (
                <div className="flex-shrink-0">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </div>
        
        <style jsx>{`
          @keyframes shimmer {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
          .animate-shimmer {
            animation: shimmer 1.5s infinite;
          }
        `}</style>
      </div>
    );
  };

  const renderStatusOrPreview = () => {
    if (isLoading) return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mb-4">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
        <p className="text-lg font-medium text-blue-700">Đang tải tệp lên...</p>
        <p className="text-sm text-gray-600 mt-2">Vui lòng chờ trong giây lát</p>
      </div>
    );
    
    if (isGeneratingStream) return renderProgressBar();
    
    if (error) return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }} 
        animate={{ opacity: 1, scale: 1 }} 
        className="text-center py-12"
      >
        <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="h-8 w-8 text-red-600" />
        </div>
        <h3 className="text-xl font-semibold text-red-700 mb-2">Đã xảy ra lỗi</h3>
        <p className="text-red-600 mb-6 max-w-md mx-auto">{error}</p>
        <motion.button 
          onClick={() => handleGoBackToForm()}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center space-x-2 mx-auto px-6 py-3 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl text-red-700 transition-all duration-200"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Thử lại</span>
        </motion.button>
      </motion.div>
    );
    
    if (isPreviewing && generatedMarkdown) return (
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        className="w-full flex flex-col"
      >
        {/* Success Notification */}
        {examSavedNotification && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, y: -20 }}
            className="mb-6 p-4 bg-green-500/10 border border-green-500/30 rounded-xl backdrop-blur-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                </div>
                <span className="text-green-700 font-medium">{examSavedNotification}</span>
              </div>
              <Link 
                href="/exams" 
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors"
              >
                Quản lý đề thi
              </Link>
            </div>
          </motion.div>
        )}

        {/* Preview Content */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6 shadow-sm">
          <div className="p-4 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg font-semibold text-gray-800 flex items-center">
              <Eye className="w-5 h-5 mr-2 text-green-600" />
              Xem trước đề thi
            </h3>
          </div>
          <div 
            ref={contentRef} 
            onScroll={handleContentScroll} 
            className="prose prose-gray max-w-none p-6 max-h-96 overflow-y-auto"
          >
            {/* Kiểm tra xem có phải là thông báo đặc biệt không */}
            {(generatedMarkdown?.includes("KHÔNG THỂ TẠO CÂU HỎI:") || generatedMarkdown?.includes("KHÔNG THỂ XUẤT ĐỦ SỐ CÂU:")) ? (
              <div className="flex items-center justify-center min-h-[200px]">
                <div className="text-center space-y-4 p-8 bg-amber-50 border border-amber-200 rounded-xl max-w-md">
                  <div className="w-16 h-16 mx-auto bg-amber-100 rounded-full flex items-center justify-center">
                    <svg className="w-8 h-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-amber-800 mb-2">Thông báo từ hệ thống</h4>
                    <p className="text-amber-700 leading-relaxed">{generatedMarkdown}</p>
                  </div>
                </div>
              </div>
            ) : (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{generatedMarkdown}</ReactMarkdown>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap justify-center gap-4">
          {/* Luôn hiển thị nút "Tạo lại" */}
          <motion.button 
            onClick={(e) => handleSubmitInitialForm(e)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex items-center space-x-2 px-6 py-3 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-xl text-gray-700 transition-all duration-200"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Tạo lại</span>
          </motion.button>
          
          {/* Chỉ hiển thị nút download khi không phải là thông báo đặc biệt */}
          {!(generatedMarkdown?.includes("KHÔNG THỂ TẠO CÂU HỎI:") || generatedMarkdown?.includes("KHÔNG THỂ XUẤT ĐỦ SỐ CÂU:")) && (
            <>
              <motion.button 
                onClick={handleDownloadDocx} 
                disabled={isConvertingToDocx}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center space-x-2 px-6 py-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl text-blue-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isConvertingToDocx ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{isConvertingToDocx ? "Đang xử lý..." : "Tải DOCX"}</span>
              </motion.button>
              
              <motion.button 
                onClick={() => handleDownloadPdf(false)} 
                disabled={isConvertingToPdf}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center space-x-2 px-6 py-3 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl text-purple-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isConvertingToPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{isConvertingToPdf ? "Đang tạo PDF..." : "Tải PDF"}</span>
              </motion.button>
              
              <motion.button 
                onClick={() => handleDownloadPdf(true)} 
                disabled={isConvertingToPdf}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center space-x-2 px-6 py-3 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl text-indigo-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isConvertingToPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>{isConvertingToPdf ? "Đang tạo PDF..." : "PDF (Tạo mới)"}</span>
              </motion.button>
            </>
          )}
        </div>
      </motion.div>
    );
    
    return (
      <div className="p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
          <Bot className="h-8 w-8 text-gray-500" />
        </div>
        <p className="text-gray-600">Đang chờ để bắt đầu...</p>
      </div>
    );
  };

  // Prevent hydration mismatch
  if (!isMounted) {
    return (
      <div className="bg-gradient-to-br from-white via-blue-50 to-indigo-100 min-h-screen">
        <div className="container mx-auto px-6 py-8">
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-white via-blue-50 to-indigo-100 min-h-screen" suppressHydrationWarning>
      {/* Modern Header with Team Logo */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/90 border-b border-gray-200/80 shadow-sm">
        <div className="container mx-auto px-4 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 min-w-0 flex-1">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ duration: 0.8, type: "spring" }}
                className="relative flex-shrink-0"
              >
                <Image 
                  src="/logoteam.jpg" 
                  alt="Team Logo" 
                  width={40} 
                  height={40} 
                  className="rounded-lg shadow-md ring-1 ring-blue-200/30 object-cover"
                />
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
              </motion.div>
              <div className="flex flex-col min-w-0">
                <Link href="/" className="group">
                  <div className="text-2xl md:text-3xl font-bold">
                    <ColourfulText text="AlphaO1" />
                  </div>
                </Link>
              </div>
            </div>
            
            <nav className="flex items-center space-x-2 md:space-x-3 flex-shrink-0">
              <Link href="/exams">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg md:rounded-xl text-blue-600 transition-all duration-200"
                >
                  <FileSearch className="w-4 h-4" />
                  <span className="hidden lg:inline text-sm">Quản lý đề thi</span>
                </motion.button>
              </Link>
              <Link href="/">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg md:rounded-xl text-gray-700 transition-all duration-200"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden lg:inline text-sm">Trang chủ</span>
                </motion.button>
              </Link>
            </nav>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {showDebugModal && (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                onClick={() => setShowDebugModal(false)}
            >
                <motion.div
                    initial={{ scale: 0.9, y: 20, opacity: 0 }}
                    animate={{ scale: 1, y: 0, opacity: 1 }}
                    exit={{ scale: 0.9, y: 20, opacity: 0 }}
                    className="bg-white/95 backdrop-blur-xl border border-gray-200 rounded-2xl w-full max-w-4xl h-[80vh] flex flex-col shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between p-6 border-b border-gray-200">
                        <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                                <FileText className="w-5 h-5 text-blue-600" />
                            </div>
                            <div>
                                <h3 className="text-xl font-semibold text-gray-800">
                                    Nội dung trích xuất
                                </h3>
                                <p className="text-sm text-gray-600">
                                    Dữ liệu đã được trích xuất từ tài liệu
                                </p>
                            </div>
                        </div>
                        <motion.button
                            onClick={() => setShowDebugModal(false)}
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 hover:text-gray-700 transition-colors"
                        >
                            ×
                        </motion.button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 p-6">
                        <div className="h-full bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                            <textarea
                                readOnly
                                value={debugText}
                                className="w-full h-full p-4 bg-transparent text-gray-800 resize-none border-none focus:ring-0 focus:outline-none overflow-y-auto font-mono text-sm leading-relaxed"
                                placeholder="Đang tải nội dung trích xuất..."
                            />
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-200 flex justify-end space-x-3">
                        <motion.button
                            onClick={() => setShowDebugModal(false)}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors"
                        >
                            Đóng
                        </motion.button>
                    </div>
                </motion.div>
            </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={isEditingExtraction ? "extraction" : isFormSubmittedAndUploaded || isGeneratingStream || isPreviewing || error ? "results" : "form"}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="w-full"
        >
          {isEditingExtraction ? (
            // Extraction Editor Phase
            <div className="flex justify-center px-4 py-10">
              <ExtractedDataEditor
                extractedData={extractedData!}
                onConfirm={handleConfirmExtractedData}
                onCancel={handleCancelExtraction}
                isProcessing={isGeneratingStream}
              />
            </div>
          ) : isFormSubmittedAndUploaded || isGeneratingStream || isPreviewing || error ? (
            <div className="container mx-auto px-6 py-8">
              <div className="max-w-6xl mx-auto">
                {/* Back Button */}
                <motion.button 
                  onClick={() => handleGoBackToForm()} 
                  disabled={isGeneratingStream || isLoading}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="mb-6 flex items-center space-x-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-xl text-gray-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Quay lại</span>
                </motion.button>

                {/* Results Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white/90 backdrop-blur-sm border border-gray-200 rounded-2xl overflow-hidden shadow-lg"
                >
                  {/* Header */}
                  <div className="p-6 border-b border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className={`text-2xl font-bold ${
                          isGeneratingStream ? "text-blue-700"
                          : isLoading ? "text-yellow-700"
                          : isPreviewing ? "text-green-700"
                          : error ? "text-red-700"
                          : "text-gray-800"
                        }`}>
                          {isGeneratingStream ? "Đang tạo câu hỏi..."
                          : isLoading ? "Đang xử lý tệp..."
                          : isPreviewing ? "Xem trước kết quả"
                          : error ? "Quá trình thất bại"
                          : "Sẵn sàng"}
                        </h2>
                        <p className="text-gray-600 mt-1">
                          {buildEffectiveHeadersAndDescriptions().effectiveQuestionHeader || "Chi tiết đề thi..."}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {isGeneratingStream && (
                          <div className="flex space-x-1">
                            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    {renderStatusOrPreview()}
                  </div>
                </motion.div>
              </div>
            </div>
          ) : (
            <div className="container mx-auto px-6 py-8">
              {/* Hero Section */}
              <div className="text-center mb-8 sm:mb-12 px-4 sm:px-6 overflow-visible min-h-0">
                <div className="flex flex-col sm:flex-row items-center justify-center mb-8 text-center">
                  <Bot className="w-10 h-10 sm:w-12 sm:h-12 text-blue-600 mb-3 sm:mb-0 sm:mr-4 flex-shrink-0" />
                  <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent leading-loose py-2 break-words hyphens-auto min-h-0 overflow-visible">
                    Tạo Đề Thi Thông Minh
                  </h1>
                </div>
                <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto px-4">
                  Sử dụng AI để tạo đề thi chất lượng cao từ tài liệu của bạn
                </p>
              </div>

              <form onSubmit={handleSubmitInitialForm} className="max-w-6xl mx-auto">
                {/* Error Alert */}
                {error && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="mb-8 p-4 bg-red-50 border border-red-200 rounded-2xl"
                  >
                    <div className="flex items-start space-x-3">
                      <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-semibold text-red-700">Đã xảy ra lỗi</p>
                        <div className="text-red-600 text-sm mt-1">
                          {error}
                        </div>
                        {files.length === 0 && uploadedFileIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              console.log("🔄 Forcing file recovery...");
                              setForceRecovery(true);
                              setTimeout(() => setForceRecovery(false), 1000);
                            }}
                            className="mt-2 px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-lg hover:bg-blue-200 transition-colors"
                          >
                            Khôi phục files
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* File Upload Section */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="mb-8"
                >
                  <div className="bg-white/80 backdrop-blur-sm border border-gray-200 rounded-2xl p-8 shadow-lg">
                    <div className="text-center mb-6">
                      <Upload className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                      <h2 className="text-2xl font-semibold text-gray-800 mb-2">
                        Tải lên tài liệu
                      </h2>
                      <p className="text-gray-600">
                        Hỗ trợ PDF,PowerPoint
                      </p>
                    </div>
                    
                    <div className="border-2 border-dashed border-gray-300 rounded-xl hover:border-blue-400 transition-colors">
                      <FileUpload onChange={handleFileUpload} />
                    </div>
                    
                    {files.length > 0 && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className={`mt-4 p-4 rounded-xl border ${
                          filesUploaded 
                            ? "bg-blue-50 border-blue-200" 
                            : "bg-green-50 border-green-200"
                        }`}
                      >
                        <div className={`flex items-center space-x-2 ${
                          filesUploaded ? "text-blue-700" : "text-green-700"
                        }`}>
                          {filesUploaded ? (
                            <>
                              <Sparkles className="w-5 h-5" />
                              <span className="font-medium">
                                {files.length} tệp đã được lưu trữ (sẵn sàng sử dụng)
                              </span>
                            </>
                          ) : (
                            <>
                              <CheckCircle className="w-5 h-5" />
                              <span className="font-medium">
                                {files.length} tệp đã được chọn
                              </span>
                            </>
                          )}
                        </div>
                        <div className={`mt-2 text-sm ${
                          filesUploaded ? "text-blue-600" : "text-green-600"
                        }`}>
                          {files.map((f) => f.name).join(", ")}
                          {filesUploaded && (
                            <span className="block mt-1 font-medium">
                              ✅ Files đã được lưu trữ thành công
                            </span>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
                {/* Exam Information Section */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="mb-8"
                >
                  <div className="bg-white/80 backdrop-blur-sm border border-gray-200 rounded-2xl p-8 shadow-lg">
                    <div className="flex items-center mb-6">
                      <BookOpen className="w-6 h-6 text-purple-600 mr-3" />
                      <h2 className="text-2xl font-semibold text-gray-800">Thông tin đề thi</h2>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700 flex items-center">
                          <Settings className="w-4 h-4 mr-2" />
                          Tên trường
                        </Label>
                        <SingleLineInput 
                          id="institutionName" 
                          value={institutionName} 
                          onChange={(e) => setInstitutionName(e.target.value)} 
                          placeholder="Ví dụ: Trường Đại học Công nghệ Thông tin" 
                          className="bg-white border-gray-300 focus:border-blue-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700 flex items-center">
                          <BookOpen className="w-4 h-4 mr-2" />
                          Môn học
                        </Label>
                        <SingleLineInput 
                          id="subjectName" 
                          value={subjectName} 
                          onChange={(e) => setSubjectName(e.target.value)} 
                          placeholder="Ví dụ: Xử lí ngôn ngữ tự nhiên" 
                          className="bg-white border-gray-300 focus:border-blue-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700 flex items-center">
                          <Target className="w-4 h-4 mr-2" />
                          Loại kỳ thi
                        </Label>
                        <SingleLineInput 
                          id="examType" 
                          value={examType} 
                          onChange={(e) => setExamType(e.target.value)} 
                          placeholder="Ví dụ: Giữa kỳ, Cuối kỳ" 
                          className="bg-white border-gray-300 focus:border-blue-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700 flex items-center">
                          <Clock className="w-4 h-4 mr-2" />
                          Thời gian làm bài
                        </Label>
                        <SingleLineInput 
                          id="examDuration" 
                          value={examDuration} 
                          onChange={(e) => setExamDuration(e.target.value)} 
                          placeholder="Ví dụ: 120 phút" 
                          className="bg-white border-gray-300 focus:border-blue-500 text-gray-800"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Question Configuration Section */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="mb-8"
                >
                  <div className="bg-white/80 backdrop-blur-sm border border-gray-200 rounded-2xl p-8 shadow-lg">
                    <div className="flex items-center mb-6">
                      <Sparkles className="w-6 h-6 text-indigo-600 mr-3" />
                      <h2 className="text-2xl font-semibold text-gray-800">Cấu hình câu hỏi</h2>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700">Tổng số câu hỏi</Label>
                        <SingleLineInput 
                          id="totalQuestions" 
                          type="number" 
                          min="1" 
                          value={totalQuestions} 
                          onChange={(e) => setTotalQuestions(e.target.value)} 
                          placeholder="10" 
                          className="bg-white border-gray-300 focus:border-indigo-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700">Câu trắc nghiệm</Label>
                        <SingleLineInput 
                          id="numMcqQuestions" 
                          type="number" 
                          min="0" 
                          value={numMcqQuestions} 
                          onChange={(e) => setNumMcqQuestions(e.target.value)} 
                          placeholder="5" 
                          className="bg-white border-gray-300 focus:border-indigo-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700">Câu tự luận</Label>
                        <SingleLineInput 
                          id="numEssayQuestions" 
                          type="number" 
                          min="0" 
                          value={numEssayQuestions} 
                          onChange={(e) => setNumEssayQuestions(e.target.value)} 
                          placeholder="2" 
                          className="bg-white border-gray-300 focus:border-indigo-500 text-gray-800"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-lg text-gray-700">Câu trả lời ngắn</Label>
                        <SingleLineInput 
                          id="numShortAnswerQuestions" 
                          type="number" 
                          min="0" 
                          value={numShortAnswerQuestions} 
                          onChange={(e) => setNumShortAnswerQuestions(e.target.value)} 
                          placeholder="3" 
                          className="bg-white border-gray-300 focus:border-indigo-500 text-gray-800"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Additional Description */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                  className="mb-8"
                >
                  <div className="bg-white/80 backdrop-blur-sm border border-gray-200 rounded-2xl p-8 shadow-lg">
                    <div className="flex items-center mb-6">
                      <FileText className="w-6 h-6 text-green-600 mr-3" />
                      <h2 className="text-2xl font-semibold text-gray-800">Mô tả đề thi</h2>
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-lg text-gray-700">
                        Trọng tâm đề thi (không bắt buộc)
                      </Label>
                      <Input 
                        id="examFocusDescription" 
                        value={examFocusDescription} 
                        onChange={(e) => setExamFocusDescription(e.target.value)} 
                        placeholder="Ví dụ: Đề thi tập trung vào chương 1-3, các khái niệm cơ bản và ứng dụng thực tế..." 
                        className="h-24 bg-white border-gray-300 focus:border-green-500 text-gray-800 resize-none" 
                        rows={3}
                      />
                    </div>
                  </div>
                </motion.div>

                {/* Action Buttons */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                  className="flex flex-col md:flex-row justify-between items-center gap-4"
                >
                  <motion.button 
                    type="button" 
                    onClick={handlePreviewExtraction} 
                    disabled={isPreviewingText || files.length === 0}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex items-center space-x-3 px-6 py-3 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-xl text-gray-700 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ display: "none" }}
                  >
                    {isPreviewingText ? (
                      <Loader2 className="animate-spin h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                    <span>Xem trước trích xuất</span>
                  </motion.button>
                  
                  <motion.button 
                    type="submit" 
                    disabled={isExtracting || isGeneratingStream}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full md:w-auto"
                  >
                    <div className="flex items-center justify-center space-x-3 px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl text-white font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg">
                      {isExtracting ? (
                        <>
                          <Loader2 className="animate-spin h-5 w-5" />
                          <span>Đang trích xuất...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-5 w-5" />
                          <span>Bắt đầu tạo đề thi</span>
                        </>
                      )}
                    </div>
                  </motion.button>

                  {(files.length > 0 || filesUploaded) && (
                    <motion.button 
                      type="button"
                      onClick={resetForm}
                      disabled={isExtracting || isGeneratingStream}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="w-full md:w-auto"
                    >
                      <div className="flex items-center justify-center space-x-3 px-6 py-4 bg-gradient-to-r from-gray-500 to-gray-600 hover:from-gray-600 hover:to-gray-700 rounded-xl text-white font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg">
                        <RefreshCw className="h-4 w-4" />
                        <span>Xóa file đã lưu</span>
                      </div>
                    </motion.button>
                  )}
                </motion.div>
              </form>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
export default Page;