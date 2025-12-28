"use client";

import { InteractiveHoverButton } from "@/components/eldoraui/interactivebutton";
import { ColourfulText } from "@/components/ui/colourful-text";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Search,
  Eye,
  Download,
  Trash2,
  Calendar,
  FileText,
  Clock,
  Users,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  X,
  BookOpen,
  School,
  FileDown
} from "lucide-react";
import { saveAs } from "file-saver";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

interface ExamInfo {
  institution_name: string;
  subject_name: string;
  exam_type: string;
  exam_duration: string;
  total_questions: string;
  num_essay_questions: string;
  num_mcq_questions: string;
  num_short_answer_questions: string;
  exam_focus_description: string;
}

interface ExamData {
  filename: string;
  exam_info: ExamInfo;
  created_at: string;
  word_count: number;
  character_count: number;
  content_preview: string;
  file_size: number;
  has_latex?: boolean;
  latex_generated_at?: string;
}

interface ExamFullData extends ExamData {
  markdown_content: string;
}

export default function ExamsPage() {
  // Use Convex queries
  const convexExams = useQuery(api.examMarkdowns.listExamMarkdowns, { limit: 100 });
  const convexStats = useQuery(api.examMarkdowns.getExamStats);
  
  const [filteredExams, setFilteredExams] = useState<ExamData[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedExam, setSelectedExam] = useState<ExamFullData | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [examToDelete, setExamToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date" | "name" | "type">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [isConvertingToPdf, setIsConvertingToPdf] = useState(false);
  const [pdfGeneratingFor, setPdfGeneratingFor] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const isLoading = convexExams === undefined || convexStats === undefined;

  // Transform Convex data to match existing interface - memoized to prevent re-renders
  const exams: ExamData[] = useMemo(() => {
    if (!convexExams) return [];
    
    return convexExams.map(exam => ({
      filename: exam.filename,
      exam_info: {
        institution_name: exam.examInfo.institutionName,
        subject_name: exam.examInfo.subjectName,
        exam_type: exam.examInfo.examType,
        exam_duration: exam.examInfo.examDuration,
        total_questions: exam.examInfo.totalQuestions,
        num_essay_questions: exam.examInfo.numEssayQuestions,
        num_mcq_questions: exam.examInfo.numMcqQuestions,
        num_short_answer_questions: exam.examInfo.numShortAnswerQuestions,
        exam_focus_description: exam.examInfo.examFocusDescription,
      },
      created_at: new Date(exam.createdAt).toISOString(),
      word_count: exam.wordCount,
      character_count: exam.characterCount,
      content_preview: exam.contentPreview,
      file_size: exam.characterCount, // Approximate file size in bytes (1 char ≈ 1 byte)
      has_latex: exam.hasLatex,
      latex_generated_at: exam.latexGeneratedAt ? new Date(exam.latexGeneratedAt).toISOString() : undefined,
    }));
  }, [convexExams]);

  // Calculate stats from Convex data - memoized to prevent re-renders
  const stats = useMemo(() => {
    if (!convexStats) {
      return {
        total_files: 0,
        total_size: 0,
        total_size_unit: 'B',
        total_size_mb: 0,
        valid_files: 0
      };
    }

    const totalBytes = convexStats.totalCharacterCount; // Approximate 1 char = 1 byte
    let size: number;
    let unit: string;
    let sizeInMB: number;

    if (totalBytes < 1024) {
      size = totalBytes;
      unit = 'B';
      sizeInMB = totalBytes / (1024 * 1024);
    } else if (totalBytes < 1024 * 1024) {
      size = Math.round((totalBytes / 1024) * 100) / 100;
      unit = 'KB';
      sizeInMB = totalBytes / (1024 * 1024);
    } else {
      size = Math.round((totalBytes / (1024 * 1024)) * 100) / 100;
      unit = 'MB';
      sizeInMB = size;
    }

    return {
      total_files: convexStats.totalExams,
      total_size: size,
      total_size_unit: unit,
      total_size_mb: sizeInMB,
      valid_files: convexStats.totalExams
    };
  }, [convexStats]);

  // Refresh function for manual refresh button
  const refreshData = useCallback(() => {
    // Convex will automatically refresh when data changes
    // This function exists for UI compatibility
    setError(null);
  }, []);

  // Filter and search exams
  useEffect(() => {
    let filtered = [...exams];

    // Apply search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(exam => 
        exam.exam_info.institution_name.toLowerCase().includes(searchLower) ||
        exam.exam_info.subject_name.toLowerCase().includes(searchLower) ||
        exam.exam_info.exam_type.toLowerCase().includes(searchLower) ||
        exam.filename.toLowerCase().includes(searchLower)
      );
    }

    // Apply type filter
    if (filterType !== "all") {
      filtered = filtered.filter(exam => 
        exam.exam_info.exam_type.toLowerCase().includes(filterType.toLowerCase())
      );
    }

    // Apply sorting
    filtered.sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case "date":
          comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          break;
        case "name":
          comparison = a.exam_info.subject_name.localeCompare(b.exam_info.subject_name);
          break;
        case "type":
          comparison = a.exam_info.exam_type.localeCompare(b.exam_info.exam_type);
          break;
      }

      return sortOrder === "asc" ? comparison : -comparison;
    });

    setFilteredExams(filtered);
  }, [exams, searchTerm, filterType, sortBy, sortOrder]);

  const handlePreviewExam = async (filename: string) => {
    try {
      setError(null);
      const response = await fetch(`${API_BASE_URL}/api/exam-markdown/${filename}`);
      if (!response.ok) {
        throw new Error(`Không thể tải nội dung đề thi: ${response.statusText}`);
      }

      const data = await response.json();
      setSelectedExam(data.exam_data);
      setShowPreviewModal(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi khi tải nội dung đề thi.");
    }
  };

  const handleDeleteExam = async () => {
    if (!examToDelete) return;

    try {
      setIsDeleting(true);
      setError(null);

      const response = await fetch(`${API_BASE_URL}/api/exam-markdown/${examToDelete}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        throw new Error(`Không thể xóa đề thi: ${response.statusText}`);
      }

      // Refresh the exam list
      refreshData();
      setShowDeleteModal(false);
      setExamToDelete(null);

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi khi xóa đề thi.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadMarkdown = (exam: ExamData) => {
    if (!selectedExam) return;

    const blob = new Blob([selectedExam.markdown_content], { type: 'text/markdown' });
    const filename = `${exam.exam_info.subject_name}_${exam.exam_info.exam_type}.md`.replace(/[^a-z0-9]/gi, '_');
    saveAs(blob, filename);
  };

  const buildEffectiveHeadersAndDescriptions = (exam: ExamFullData) => {
    const headerParts = [];
    if (exam.exam_info.institution_name) headerParts.push(`Institution Name: ${exam.exam_info.institution_name}`);
    if (exam.exam_info.subject_name) headerParts.push(`Subject: ${exam.exam_info.subject_name}`);
    if (exam.exam_info.exam_type) headerParts.push(`Exam Type: ${exam.exam_info.exam_type}`);
    if (exam.exam_info.exam_duration) headerParts.push(`Exam Duration: ${exam.exam_info.exam_duration}`);
    const effectiveQuestionHeader = headerParts.join(" - ") || "Exam Details";
    return { effectiveQuestionHeader };
  };

  const handleDownloadPdf = async (exam: ExamFullData, forceRegenerate: boolean = false) => {
    if (!exam.markdown_content) {
      setError("Không có nội dung để tải xuống PDF.");
      return;
    }

    setPdfGeneratingFor(exam.filename);
    setIsConvertingToPdf(true);
    setError(null);

    try {
      const { effectiveQuestionHeader } = buildEffectiveHeadersAndDescriptions(exam);

      let latexContent;

      if (forceRegenerate) {
        // Tải PDF (Tạo lại) - luôn tạo mới, bỏ qua cache
        console.log(`🔄 Tạo PDF mới (bỏ qua cache) cho đề thi: ${exam.exam_info.subject_name} (${exam.filename})`);
        
        const latexResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${exam.filename}/latex`, {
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
      } else {
        // Tải PDF - ưu tiên LaTeX có sẵn của đề thi này, fallback tạo mới
        console.log(`� Kiểm tra LaTeX có sẵn cho đề thi: ${exam.exam_info.subject_name} (${exam.filename})`);
        
        // Kiểm tra xem đề thi này đã có LaTeX chưa
        const checkLatexResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${exam.filename}/latex`);
        
        if (checkLatexResponse.ok) {
          const checkData = await checkLatexResponse.json();
          
          if (checkData.has_latex) {
            // Đề thi đã có LaTeX, dùng luôn
            latexContent = checkData.latex_content;
            console.log(`📁 Sử dụng LaTeX có sẵn cho đề thi: ${exam.exam_info.subject_name} (${exam.filename})`);
          } else {
            // Đề thi chưa có LaTeX, tạo mới
            console.log(`🔄 Tạo LaTeX mới cho đề thi: ${exam.exam_info.subject_name} (${exam.filename})`);
            
            const generateResponse = await fetch(`${API_BASE_URL}/api/exam-markdown/${exam.filename}/latex`, {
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
          throw new Error("Không thể kiểm tra LaTeX cache cho đề thi này");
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
      const safeFilename = effectiveQuestionHeader.replace(/[^a-z0-9]/gi, '_').toLowerCase().substring(0, 50) || "de_thi";
      const filename = forceRegenerate ? `${safeFilename}_new.pdf` : `${safeFilename}.pdf`;
      saveAs(blob, filename);

    } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo tệp PDF.");
    } finally {
        setIsConvertingToPdf(false);
        setPdfGeneratingFor(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    
    if (bytes < 1024) {
      return `${bytes} B`;
    } else if (bytes < 1024 * 1024) {
      const kb = (bytes / 1024).toFixed(2);
      return `${parseFloat(kb)} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      return `${parseFloat(mb)} MB`;
    } else {
      const gb = (bytes / (1024 * 1024 * 1024)).toFixed(2);
      return `${parseFloat(gb)} GB`;
    }
  };

  const getExamTypeColor = (type: string) => {
    const lowerType = type.toLowerCase();
    if (lowerType.includes('giữa kỳ') || lowerType.includes('giua ky')) return 'bg-gradient-to-r from-blue-500 to-blue-600';
    if (lowerType.includes('cuối kỳ') || lowerType.includes('cuoi ky')) return 'bg-gradient-to-r from-red-500 to-red-600';
    if (lowerType.includes('thực hành') || lowerType.includes('thuc hanh')) return 'bg-gradient-to-r from-green-500 to-green-600';
    return 'bg-gradient-to-r from-gray-500 to-gray-600';
  };

  return (
    <div className="bg-gradient-to-br from-gray-50 via-white to-blue-50 min-h-screen pt-16">
      {/* Page Title Section */}
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                <FileText className="h-6 w-6 text-white" />
              </div>
              <span className="text-2xl font-bold bg-gradient-to-r from-gray-700 to-gray-900 bg-clip-text text-transparent">
                Quản lý đề thi
              </span>
            </div>
            <Link href="/chat">
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl hover:from-blue-600 hover:to-purple-700 transition-all duration-200 font-medium shadow-lg flex items-center gap-2"
              >
                <FileText className="h-5 w-5" />
                Tạo đề thi mới
              </motion.div>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-12">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl p-8 shadow-lg border border-blue-100 hover:shadow-xl transition-all duration-300 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="w-14 h-14 bg-gradient-to-r from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
                <FileText className="h-7 w-7 text-white" />
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-gray-900 mb-1">{stats.total_files}</p>
                <p className="text-blue-600 font-medium">Tổng đề thi</p>
              </div>
            </div>
            <div className="h-2 bg-blue-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full w-full transform origin-left animate-pulse"></div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white rounded-2xl p-8 shadow-lg border border-green-100 hover:shadow-xl transition-all duration-300 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="w-14 h-14 bg-gradient-to-r from-green-500 to-green-600 rounded-2xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
                <CheckCircle className="h-7 w-7 text-white" />
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-gray-900 mb-1">{stats.valid_files}</p>
                <p className="text-green-600 font-medium">Đề thi hợp lệ</p>
              </div>
            </div>
            <div className="h-2 bg-green-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-green-500 to-green-600 rounded-full transform origin-left animate-pulse" style={{width: `${stats.total_files > 0 ? (stats.valid_files / stats.total_files * 100) : 0}%`}}></div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white rounded-2xl p-8 shadow-lg border border-purple-100 hover:shadow-xl transition-all duration-300 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="w-14 h-14 bg-gradient-to-r from-purple-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
                <Calendar className="h-7 w-7 text-white" />
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-gray-900 mb-1">
                  {stats.total_size > 0 
                    ? stats.total_size_unit === 'B' 
                      ? stats.total_size.toString()
                      : stats.total_size.toFixed(2)
                    : '0'
                  }
                </p>
                <p className="text-purple-600 font-medium">{stats.total_size_unit} dung lượng</p>
              </div>
            </div>
            <div className="h-2 bg-purple-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-purple-500 to-purple-600 rounded-full w-3/4 transform origin-left animate-pulse"></div>
            </div>
          </motion.div>
        </div>

        {/* Search and Filter Bar */}
        <div className="bg-white rounded-2xl p-8 shadow-lg border border-gray-200 mb-12">
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Search Input */}
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-4 top-4 h-5 w-5 text-gray-400" />
                <Input
                  placeholder="Tìm kiếm theo tên trường, môn học, loại thi..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-12 h-12 border-gray-200 focus:border-blue-400 focus:ring-blue-200 rounded-xl bg-gray-50 focus:bg-white transition-all duration-200 text-gray-900 placeholder-gray-500"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              {/* Filter Dropdown */}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition-all duration-200 min-w-48"
              >
                <option value="all">Tất cả loại thi</option>
                <option value="giữa kỳ">Giữa kỳ</option>
                <option value="cuối kỳ">Cuối kỳ</option>
                <option value="thực hành">Thực hành</option>
              </select>

              {/* Sort Dropdown */}
              <select
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split('-') as [typeof sortBy, typeof sortOrder];
                  setSortBy(field);
                  setSortOrder(order);
                }}
                className="px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition-all duration-200 min-w-40"
              >
                <option value="date-desc">Mới nhất</option>
                <option value="date-asc">Cũ nhất</option>
                <option value="name-asc">Tên A-Z</option>
                <option value="name-desc">Tên Z-A</option>
                <option value="type-asc">Loại A-Z</option>
                <option value="type-desc">Loại Z-A</option>
              </select>

              {/* Refresh Button */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={refreshData}
                disabled={isLoading}
                className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-medium shadow-md transition-all duration-200"
              >
                <RefreshCw className={`h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
                Làm mới
              </motion.button>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-50 border border-red-200 rounded-2xl p-6 mb-8 flex items-center gap-4"
          >
            <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
              <AlertTriangle className="h-5 w-5 text-red-500" />
            </div>
            <p className="text-red-700 flex-1 font-medium">{error}</p>
            <button
              onClick={() => setError(null)}
              className="w-8 h-8 flex items-center justify-center rounded-xl text-red-400 hover:text-red-600 hover:bg-red-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </motion.div>
        )}

        {/* Exam Grid */}
        {isLoading ? (
          <div className="flex flex-col justify-center items-center py-24">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mb-6">
              <RefreshCw className="h-8 w-8 animate-spin text-white" />
            </div>
            <span className="text-gray-600 text-lg font-medium">Đang tải danh sách đề thi...</span>
            <span className="text-gray-400 text-sm mt-2">Vui lòng chờ trong giây lát</span>
          </div>
        ) : filteredExams.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-24"
          >
            <div className="w-20 h-20 bg-gray-100 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <FileText className="h-10 w-10 text-gray-400" />
            </div>
            <h3 className="text-2xl font-bold text-gray-700 mb-3">
              {searchTerm || filterType !== "all" ? "Không tìm thấy đề thi nào" : "Chưa có đề thi nào"}
            </h3>
            <p className="text-gray-500 text-lg mb-8 max-w-md mx-auto">
              {searchTerm || filterType !== "all" 
                ? "Thử điều chỉnh bộ lọc hoặc từ khóa tìm kiếm để tìm đề thi phù hợp"
                : "Bắt đầu tạo đề thi đầu tiên của bạn với AI"}
            </p>
            {!searchTerm && filterType === "all" && (
              <Link href="/chat">
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all duration-200"
                >
                  <FileText className="h-5 w-5" />
                  Tạo đề thi đầu tiên
                </motion.div>
              </Link>
            )}
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
            <AnimatePresence>
              {filteredExams.map((exam, index) => (
                <motion.div
                  key={exam.filename}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-white rounded-2xl p-6 shadow-lg border border-gray-200 hover:shadow-xl hover:border-gray-300 transition-all duration-300 group"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex items-start space-x-4 flex-1">
                      <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
                        <BookOpen className="h-6 w-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h3 className="font-bold text-gray-900 text-lg leading-tight truncate">
                            {exam.exam_info.subject_name}
                          </h3>
                          {exam.has_latex && (
                            <div className="px-3 py-1 rounded-full bg-green-100 border border-green-200 flex-shrink-0">
                              <span className="text-xs text-green-700 font-semibold">PDF Ready</span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold text-white ${getExamTypeColor(exam.exam_info.exam_type)}`}>
                            {exam.exam_info.exam_type}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Institution */}
                  <div className="flex items-center space-x-3 mb-6 p-3 bg-gray-50 rounded-xl">
                    <div className="w-8 h-8 bg-gray-200 rounded-lg flex items-center justify-center">
                      <School className="h-4 w-4 text-gray-600" />
                    </div>
                    <span className="text-sm text-gray-700 truncate font-medium">
                      {exam.exam_info.institution_name.trim()}
                    </span>
                  </div>

                  {/* Exam Details */}
                  <div className="space-y-4 mb-6">
                    <div className="flex items-center justify-between p-3 bg-blue-50 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                          <Users className="h-4 w-4 text-blue-600" />
                        </div>
                        <span className="text-sm text-blue-700 font-medium">Số câu:</span>
                      </div>
                      <span className="text-sm text-blue-900 font-bold">
                        {exam.exam_info.total_questions} câu
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-3 bg-green-50 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                          <Clock className="h-4 w-4 text-green-600" />
                        </div>
                        <span className="text-sm text-green-700 font-medium">Thời gian:</span>
                      </div>
                      <span className="text-sm text-green-900 font-bold">
                        {exam.exam_info.exam_duration}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col items-center p-3 bg-purple-50 rounded-xl">
                        <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center mb-2">
                          <FileText className="h-4 w-4 text-purple-600" />
                        </div>
                        <span className="text-xs text-purple-700 font-medium mb-1">Kích thước</span>
                        <span className="text-sm text-purple-900 font-bold">
                          {formatFileSize(exam.file_size)}
                        </span>
                      </div>

                      <div className="flex flex-col items-center p-3 bg-orange-50 rounded-xl">
                        <div className="w-8 h-8 bg-orange-100 rounded-lg flex items-center justify-center mb-2">
                          <Calendar className="h-4 w-4 text-orange-600" />
                        </div>
                        <span className="text-xs text-orange-700 font-medium mb-1">Tạo lúc</span>
                        <span className="text-sm text-orange-900 font-bold">
                          {formatDate(exam.created_at).split(' ')[0]}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handlePreviewExam(exam.filename)}
                        className="px-4 py-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl text-blue-700 text-sm font-medium flex items-center justify-center gap-2 transition-all duration-200"
                      >
                        <Eye className="h-4 w-4" />
                        Xem chi tiết
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={async () => {
                          // Load full exam data first
                          const response = await fetch(`${API_BASE_URL}/api/exam-markdown/${exam.filename}`);
                          if (response.ok) {
                            const data = await response.json();
                            handleDownloadPdf(data.exam_data, false);
                          }
                        }}
                        disabled={isConvertingToPdf && pdfGeneratingFor === exam.filename}
                        className="px-4 py-3 bg-green-50 hover:bg-green-100 border border-green-200 rounded-xl text-green-700 text-sm font-medium flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {(isConvertingToPdf && pdfGeneratingFor === exam.filename) ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                        Tải PDF
                      </motion.button>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={async () => {
                          // Load full exam data first
                          const response = await fetch(`${API_BASE_URL}/api/exam-markdown/${exam.filename}`);
                          if (response.ok) {
                            const data = await response.json();
                            handleDownloadPdf(data.exam_data, true);
                          }
                        }}
                        disabled={isConvertingToPdf && pdfGeneratingFor === exam.filename}
                        className="px-4 py-3 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl text-purple-700 text-sm font-medium flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {(isConvertingToPdf && pdfGeneratingFor === exam.filename) ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                        PDF mới
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          setExamToDelete(exam.filename);
                          setShowDeleteModal(true);
                        }}
                        className="px-4 py-3 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl text-red-700 text-sm font-medium flex items-center justify-center gap-2 transition-all duration-200"
                      >
                        <Trash2 className="h-4 w-4" />
                        Xóa
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Preview Modal */}
        <AnimatePresence>
          {showPreviewModal && selectedExam && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
              onClick={() => setShowPreviewModal(false)}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white border border-gray-200 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gray-50 rounded-t-2xl">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center">
                      <BookOpen className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">
                        {selectedExam.exam_info.subject_name}
                      </h3>
                      <p className="text-sm text-gray-600">
                        {selectedExam.exam_info.institution_name} - {selectedExam.exam_info.exam_type}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleDownloadMarkdown(selectedExam)}
                      className="px-3 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 flex items-center gap-2"
                    >
                      <Download className="h-4 w-4" />
                      Tải MD
                    </button>
                    <button
                      onClick={() => handleDownloadPdf(selectedExam, false)}
                      disabled={isConvertingToPdf && pdfGeneratingFor === selectedExam.filename}
                      className="px-3 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
                      title="Tải PDF với cache (nếu đã có) - nhanh hơn"
                    >
                      {(isConvertingToPdf && pdfGeneratingFor === selectedExam.filename) ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileDown className="h-4 w-4" />
                      )}
                      Tải PDF
                    </button>
                    <button
                      onClick={() => handleDownloadPdf(selectedExam, true)}
                      disabled={isConvertingToPdf && pdfGeneratingFor === selectedExam.filename}
                      className="px-3 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2"
                      title="Tạo PDF mới hoàn toàn (bỏ qua cache) - chậm hơn nhưng luôn mới nhất"
                    >
                      {(isConvertingToPdf && pdfGeneratingFor === selectedExam.filename) ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      Tải PDF (Tạo mới)
                    </button>
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setShowPreviewModal(false)}
                      className="w-10 h-10 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl flex items-center justify-center transition-colors"
                    >
                      <X className="h-5 w-5" />
                    </motion.button>
                  </div>
                </div>

                {/* Modal Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-white">
                  <div className="prose prose-gray max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {selectedExam.markdown_content}
                    </ReactMarkdown>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Delete Confirmation Modal */}
        <AnimatePresence>
          {showDeleteModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-neutral-900 border border-neutral-700 rounded-lg p-6 max-w-md w-full"
              >
                <div className="flex items-center space-x-3 mb-4">
                  <div className="p-3 bg-red-600/20 rounded-full">
                    <Trash2 className="h-6 w-6 text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Xác nhận xóa</h3>
                    <p className="text-sm text-neutral-400">
                      Bạn có chắc chắn muốn xóa đề thi này không?
                    </p>
                  </div>
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => {
                      setShowDeleteModal(false);
                      setExamToDelete(null);
                    }}
                    disabled={isDeleting}
                    className="flex-1 px-4 py-2 bg-neutral-700 text-white rounded-md hover:bg-neutral-600 disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={handleDeleteExam}
                    disabled={isDeleting}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isDeleting && <RefreshCw className="h-4 w-4 animate-spin" />}
                    Xóa
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
