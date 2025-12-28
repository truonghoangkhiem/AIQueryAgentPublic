"use client";

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Brain, Target } from 'lucide-react';

export default function FlashcardsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/study-guide"
            className="inline-flex items-center text-blue-600 hover:text-blue-800 mb-4"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Quay lại Study Guide
          </Link>
          
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">
              Flashcards Learning
            </h1>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Hệ thống flashcards thông minh để ôn tập và ghi nhớ kiến thức hiệu quả
            </p>
          </div>
        </div>

        {/* Coming Soon Content */}
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-12 text-center">
          <div className="max-w-2xl mx-auto">
            <div className="mb-8">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-r from-green-100 to-blue-100 rounded-full mb-6">
                <Brain className="h-10 w-10 text-blue-600" />
              </div>
              
              <h2 className="text-3xl font-bold text-gray-900 mb-4">
                🚧 Đang phát triển
              </h2>
              
              <p className="text-lg text-gray-600 mb-8">
                Tính năng Flashcards đang được phát triển. Sẽ bao gồm:
              </p>
            </div>

            {/* Features Preview */}
            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <div className="p-6 bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl">
                <BookOpen className="h-8 w-8 text-blue-600 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 mb-2">
                  Tạo Flashcards từ Study Guide
                </h3>
                <p className="text-sm text-gray-600">
                  Tự động tạo flashcards từ nội dung Study Guide đã được tạo
                </p>
              </div>
              
              <div className="p-6 bg-gradient-to-br from-green-50 to-blue-50 rounded-xl">
                <Brain className="h-8 w-8 text-green-600 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 mb-2">
                  Thuật toán Spaced Repetition
                </h3>
                <p className="text-sm text-gray-600">
                  Hệ thống thông minh điều chỉnh tần suất ôn tập theo hiệu quả ghi nhớ
                </p>
              </div>
              
              <div className="p-6 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl">
                <Target className="h-8 w-8 text-purple-600 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 mb-2">
                  Theo dõi tiến độ
                </h3>
                <p className="text-sm text-gray-600">
                  Thống kê và phân tích tiến độ học tập chi tiết
                </p>
              </div>
            </div>

            {/* Back Button */}
            <Link
              href="/study-guide"
              className="inline-flex items-center px-8 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold text-lg rounded-xl hover:from-blue-700 hover:to-purple-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
            >
              <ArrowLeft className="mr-3 h-6 w-6" />
              Quay lại Study Guide
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}