"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Label } from "@/components/ui/label";
import { Inputp as SingleLineInput } from "@/components/ui/apikeyinput";
import { Input } from "@/components/ui/input";
import { InteractiveHoverButton } from "@/components/eldoraui/interactivebutton";
import { CheckCircle, XCircle } from "lucide-react";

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

interface ExtractedDataEditorProps {
  extractedData: ExtractedData;
  onConfirm: (editedData: ExtractedData) => void;
  onCancel: () => void;
  isProcessing: boolean;
}

export function ExtractedDataEditor({ 
  extractedData, 
  onConfirm, 
  onCancel, 
  isProcessing 
}: ExtractedDataEditorProps) {
  const [editedData, setEditedData] = useState<ExtractedData>(extractedData);

  const handleInputChange = (field: keyof ExtractedData, value: string | number) => {
    setEditedData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleConfirm = () => {
    onConfirm(editedData);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-6xl mx-auto p-8 bg-white border border-gray-200 rounded-2xl shadow-lg"
    >
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
            <CheckCircle className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-3xl font-bold bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text text-transparent">
              Kiểm tra và chỉnh sửa thông tin trích xuất
            </h2>
            <p className="text-gray-600 mt-1">
              Hệ thống đã trích xuất 12 trường thông tin từ yêu cầu của bạn. Vui lòng kiểm tra và chỉnh sửa nếu cần thiết.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Basic Information */}
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-6 rounded-xl border border-blue-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-md">
              <div className="w-4 h-4 bg-white rounded-sm"></div>
            </div>
            <h3 className="text-2xl font-bold text-gray-900">
              Thông tin cơ bản
            </h3>
          </div>
          
          <div className="space-y-5">
            <div>
              <Label htmlFor="institutionName" className="text-gray-900 font-semibold text-sm mb-2 block">Tên trường</Label>
              <SingleLineInput
                id="institutionName"
                value={editedData.InstitutionName}
                onChange={(e) => handleInputChange('InstitutionName', e.target.value)}
                className="mt-2 bg-white/80 border-2 border-blue-200 focus:border-blue-500 focus:ring-blue-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="subjectName" className="text-gray-900 font-semibold text-sm mb-2 block">Môn học</Label>
              <SingleLineInput
                id="subjectName"
                value={editedData.SubjectName}
                onChange={(e) => handleInputChange('SubjectName', e.target.value)}
                className="mt-2 bg-white/80 border-2 border-blue-200 focus:border-blue-500 focus:ring-blue-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="examType" className="text-gray-900 font-semibold text-sm mb-2 block">Loại kỳ thi</Label>
              <SingleLineInput
                id="examType"
                value={editedData.ExamType}
                onChange={(e) => handleInputChange('ExamType', e.target.value)}
                className="mt-2 bg-white/80 border-2 border-blue-200 focus:border-blue-500 focus:ring-blue-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="examDuration" className="text-gray-900 font-semibold text-sm mb-2 block">Thời gian làm bài</Label>
              <SingleLineInput
                id="examDuration"
                value={editedData.ExamDuration}
                onChange={(e) => handleInputChange('ExamDuration', e.target.value)}
                className="mt-2 bg-white/80 border-2 border-blue-200 focus:border-blue-500 focus:ring-blue-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
          </div>
        </div>

        {/* Question Details */}
        <div className="bg-gradient-to-br from-purple-50 to-pink-50 p-6 rounded-xl border border-purple-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-purple-600 rounded-xl flex items-center justify-center shadow-md">
              <div className="w-4 h-4 bg-white rounded-full"></div>
            </div>
            <h3 className="text-2xl font-bold text-gray-900">
              Chi tiết câu hỏi
            </h3>
          </div>
          
          <div className="space-y-5">
            <div>
              <Label htmlFor="totalQuestions" className="text-gray-900 font-semibold text-sm mb-2 block">Tổng số câu hỏi</Label>
              <SingleLineInput
                id="totalQuestions"
                type="number"
                value={editedData.TotalQuestions.toString()}
                onChange={(e) => handleInputChange('TotalQuestions', parseInt(e.target.value) || 0)}
                className="mt-2 bg-white/80 border-2 border-purple-200 focus:border-purple-500 focus:ring-purple-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="numMCQ" className="text-gray-900 font-semibold text-sm mb-2 block">Số câu trắc nghiệm</Label>
              <SingleLineInput
                id="numMCQ"
                type="number"
                value={editedData.NumMCQ.toString()}
                onChange={(e) => handleInputChange('NumMCQ', parseInt(e.target.value) || 0)}
                className="mt-2 bg-white/80 border-2 border-purple-200 focus:border-purple-500 focus:ring-purple-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="numEssayQuestions" className="text-gray-900 font-semibold text-sm mb-2 block">Số câu tự luận</Label>
              <SingleLineInput
                id="numEssayQuestions"
                type="number"
                value={editedData.NumEssayQuestions.toString()}
                onChange={(e) => handleInputChange('NumEssayQuestions', parseInt(e.target.value) || 0)}
                className="mt-2 bg-white/80 border-2 border-purple-200 focus:border-purple-500 focus:ring-purple-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="numShortAnswerQuestions" className="text-gray-900 font-semibold text-sm mb-2 block">Số câu trả lời ngắn</Label>
              <SingleLineInput
                id="numShortAnswerQuestions"
                type="number"
                value={editedData.NumShortAnswerQuestions.toString()}
                onChange={(e) => handleInputChange('NumShortAnswerQuestions', parseInt(e.target.value) || 0)}
                className="mt-2 bg-white/80 border-2 border-purple-200 focus:border-purple-500 focus:ring-purple-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
            
            <div>
              <Label htmlFor="totalMarks" className="text-gray-900 font-semibold text-sm mb-2 block">Tổng điểm</Label>
              <SingleLineInput
                id="totalMarks"
                type="number"
                value={editedData.TotalMarks.toString()}
                onChange={(e) => handleInputChange('TotalMarks', parseInt(e.target.value) || 0)}
                className="mt-2 bg-white/80 border-2 border-purple-200 focus:border-purple-500 focus:ring-purple-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Additional Information */}
      <div className="mt-8">
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-6 rounded-xl border border-green-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 bg-gradient-to-r from-green-500 to-green-600 rounded-xl flex items-center justify-center shadow-md">
              <div className="w-4 h-4 bg-white rounded-sm rotate-45"></div>
            </div>
            <h3 className="text-2xl font-bold text-gray-900">
              Thông tin bổ sung
            </h3>
          </div>
          
          <div className="space-y-6">
            <div>
              <Label htmlFor="examFocusDescription" className="text-gray-900 font-semibold text-sm mb-2 block">Mô tả/Trọng tâm đề thi</Label>
              <Input
                id="examFocusDescription"
                value={editedData.ExamFocusDescription}
                onChange={(e) => handleInputChange('ExamFocusDescription', e.target.value)}
                className="mt-2 h-24 bg-white/80 border-2 border-green-200 focus:border-green-500 focus:ring-green-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 resize-none transition-all duration-200"
                rows={3}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <Label htmlFor="difficultyLevels" className="text-gray-900 font-semibold text-sm mb-2 block">Mức độ khó</Label>
                <SingleLineInput
                  id="difficultyLevels"
                  value={editedData.DifficultyLevels}
                  onChange={(e) => handleInputChange('DifficultyLevels', e.target.value)}
                  className="mt-2 bg-white/80 border-2 border-green-200 focus:border-green-500 focus:ring-green-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 transition-all duration-200"
                  placeholder="Ví dụ: Dễ, Trung bình, Khó"
                />
              </div>
              
              <div>
                <Label htmlFor="specificTopics" className="text-gray-900 font-semibold text-sm mb-2 block">Chủ đề cụ thể</Label>
                <Input
                  id="specificTopics"
                  value={editedData.SpecificTopics}
                  onChange={(e) => handleInputChange('SpecificTopics', e.target.value)}
                  className="mt-2 h-12 bg-white/80 border-2 border-green-200 focus:border-green-500 focus:ring-green-200 text-gray-900 font-medium placeholder-gray-500 rounded-lg px-4 py-3 resize-none transition-all duration-200"
                  rows={2}
                  placeholder="Ví dụ: Chương 1-3, Machine Learning, Deep Learning"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-center gap-6 mt-10 pt-6 border-t border-gray-200">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onCancel}
          disabled={isProcessing}
          className="px-8 py-3 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium border border-gray-200 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5" />
            Hủy bỏ
          </div>
        </motion.button>
        
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleConfirm}
          disabled={isProcessing}
          className="px-8 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium shadow-lg"
        >
          <div className="flex items-center gap-2">
            {isProcessing ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="h-5 w-5 border-2 border-white border-t-transparent rounded-full"
              />
            ) : (
              <CheckCircle className="h-5 w-5" />
            )}
            {isProcessing ? "Đang xử lý..." : "Xác nhận & Tạo câu hỏi"}
          </div>
        </motion.button>
      </div>
    </motion.div>
  );
}
