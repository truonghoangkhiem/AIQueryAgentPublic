"use client";

import React, { useState, useCallback, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Upload, FileText, Play, RotateCcw, ArrowRight, AlertTriangle, CheckCircle, ChevronDown, Zap, FileUp, MessageSquare, X, Loader2, FileIcon as DocumentIcon, Trash2, ExternalLink } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { useConvex } from "convex/react";
import { uploadFilesAndGetUrls } from "@/lib/file-upload-utils";

// MathJax configuration
declare global {
  interface Window {
    MathJax: any;
  }
}

// New Study Guide interfaces based on the updated prompt schema
interface StudyGuideOutline {
  id: number;
  title: string;
  title_src: string;
  slides: number[];
  state: "ok" | "unclear" | "missing";
  state_reasons: string[];
}

interface StudyGuideBullet {
  text: string;
  text_vi?: string;
  content?: string; // Added for rendering compatibility
  mode: "copy" | "light-edit" | "translate" | "translate+light-edit";
  state: "ok" | "unclear" | "missing";
  state_reasons: string[];
  src: any[];
}

interface StudyGuideFormula {
  latex: string;
  context?: string;
  context_vi?: string;
  description?: string; // Added for rendering compatibility
  state: "ok" | "unclear" | "missing";
  state_reasons: string[];
  src: any[];
}

interface StudyGuideFigure {
  kind: string;
  src_vi: {slide: number, vi_id: any};  // NEW: Structured src_vi
  bbox: number[];
  desc: string;
  caption_lines: string[];
  caption_lines_vi?: string[];
  study?: {                            // NEW: Study metadata
    revise: boolean;
    role: "core" | "example" | "reference" | "decorative" | "logo" | "screenshot";
    why: string;
    confidence: "low" | "med" | "high";
  };
  state: "ok" | "unclear" | "missing";
  state_reasons: string[];
}

interface StudyGuideSection {
  id: number;
  title: string;
  title_src: string;
  content?: string;              // Added for legacy compatibility
  slides: number[];
  skipped_slides?: number[];     // NEW: Slides skipped in this section
  highlights?: string[];         // Made optional
  highlights_vi?: string[];
  bullets?: StudyGuideBullet[];  // Made optional
  formulas?: StudyGuideFormula[]; // Made optional
  figures?: StudyGuideFigure[];  // Made optional
  examples?: any[];              // Made optional
  qa?: any[];                    // Made optional
  notes?: string[];              // Made optional
  notes_vi?: string[];
  gaps?: any[];                  // Legacy field
}

interface NewStudyGuideData {
  meta: {
    source: string;
    slides_count: number;
    generated_at: string;
    version: string;
    doc_title?: string;           // NEW: Document title from slides[0].m.t
    doc_title_src?: string;       // NEW: Exact slides[0] title
    skipped_fixed?: number[];     // NEW: Always [0,1]
  };
  outline: StudyGuideOutline[];  // Array of outline items
  sections: StudyGuideSection[]; // Direct array of sections
  unresolved?: {                 // NEW: Structured unresolved object
    slides_with_empty_title?: number[];
    noncontent_slides?: Array<{slide: number, kind: string}>;
    orphan_visuals?: Array<{slide: number, vi_id: any, kind: string, bbox: number[]}>;
    non_textual_math_detected?: number[];
    notes?: string;
  };
  u?: any[];                     // Global flags
}

// Legacy interface for backward compatibility
interface LegacyStudyGuideSection {
  title: string;
  content: string;
  concepts?: string[];
  warnings?: string[];
}

interface LegacyStudyGuideData {
  title: string;
  overview: string;
  sections: LegacyStudyGuideSection[];
  total_sections: number;
}

// New Study Guide Renderer Component
const NewStudyGuideRenderer = ({ 
  data, 
  renderMathContent,
  cleanTitle,
  formatCreationTime,
  onShowSlide,
  isEditMode = false,
  onUpdateContent
}: { 
  data: NewStudyGuideData; 
  renderMathContent: (content: string) => string;
  cleanTitle: (title: string) => string;
  formatCreationTime: (timestamp: number | string | undefined) => string;
  onShowSlide: (slideIndex: number) => void;
  isEditMode?: boolean;
  onUpdateContent?: (sectionId: string, newContent: string) => void;
}) => {
  // Extract title from meta.doc_title or first outline item or use default
  const title = (data.meta.doc_title || 
                (data.outline && data.outline.length > 0 && data.outline[0].title) || 
                "Study Guide")
                .replace(/\*\*/g, "").replace(/^Title:\s*/i, "").trim();
  
  return (
    <div className="bg-gradient-to-br from-white via-blue-50 to-purple-50 rounded-2xl shadow-xl border border-blue-100 p-8">
      {/* Header with gradient background */}
      <div className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 rounded-xl p-6 mb-8 text-white">
        <h2 className="text-3xl font-bold text-center mb-2">
          📚 {cleanTitle(title)}
        </h2>
        <p className="text-blue-100 text-center">Tài liệu học tập được tạo tự động</p>
      </div>
      
      {/* Metadata with colorful cards */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-r from-emerald-400 to-teal-500 rounded-lg p-4 text-white shadow-lg">
          <div className="text-2xl font-bold">{data.meta?.slides_count || 0}</div>
          <div className="text-emerald-100 text-sm">Slides</div>
        </div>
        <div className="bg-gradient-to-r from-blue-400 to-indigo-500 rounded-lg p-4 text-white shadow-lg">
          <div className="text-2xl font-bold">{data.meta?.version || 'v1.0'}</div>
          <div className="text-blue-100 text-sm">Phiên bản</div>
        </div>
        <div className="bg-gradient-to-r from-purple-400 to-pink-500 rounded-lg p-4 text-white shadow-lg">
          <div className="text-2xl font-bold">{data.meta?.source || 'PDF'}</div>
          <div className="text-purple-100 text-sm">Nguồn</div>
        </div>
        <div className="bg-gradient-to-r from-orange-400 to-red-500 rounded-lg p-4 text-white shadow-lg">
          <div className="text-xl font-bold">
            {formatCreationTime(data.meta?.generated_at)}
          </div>
          <div className="text-orange-100 text-sm">Thời gian tạo</div>
        </div>
      </div>

      {/* Outline with colorful design */}
      {data.outline && data.outline.length > 0 && (
        <div className="mb-8 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl p-6 border border-indigo-200 shadow-lg">
          <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
            <span className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-full w-8 h-8 flex items-center justify-center mr-3 text-sm font-bold">📋</span>
            Cấu trúc nội dung
          </h3>
          <div className="grid gap-3">
            {data.outline.map((item: any, index: number) => (
              <div 
                key={index} 
                className="bg-white rounded-lg p-4 shadow-md border-l-4 border-gradient-to-b from-blue-400 to-purple-400 hover:shadow-lg transition-all cursor-pointer hover:bg-blue-50"
                onClick={() => {
                  const sectionElement = document.getElementById(`section-${index}`);
                  if (sectionElement) {
                    sectionElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <span className="bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold">
                      {item.id || index + 1}
                    </span>
                    <span className="font-medium text-gray-800">{cleanTitle(item.title || item.title_src || `Mục ${index + 1}`)}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded-full text-xs font-medium">
                      {item.slides?.length || 0} slides
                    </span>
                    {item.state && item.state !== 'ok' && (
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                        item.state === 'missing' 
                          ? 'bg-red-100 text-red-600' 
                          : 'bg-yellow-100 text-yellow-600'
                      }`}>
                        {item.state}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unresolved Issues Section */}
      {data.unresolved && (
        (data.unresolved.slides_with_empty_title && data.unresolved.slides_with_empty_title.length > 0) || 
        (data.unresolved.noncontent_slides && data.unresolved.noncontent_slides.length > 0) ||
        (data.unresolved.orphan_visuals && data.unresolved.orphan_visuals.length > 0) ||
        (data.unresolved.non_textual_math_detected && data.unresolved.non_textual_math_detected.length > 0) ||
        data.unresolved.notes
      ) && (
        <div className="bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl p-6 border border-yellow-200 shadow-md">
          <h3 className="text-xl font-bold text-yellow-800 mb-4 flex items-center">
            <span className="mr-2">⚠️</span>
            Vấn đề cần lưu ý
          </h3>
          
          <div className="space-y-3">
            {data.unresolved.slides_with_empty_title && data.unresolved.slides_with_empty_title.length > 0 && (
              <div className="bg-white rounded-lg p-3 border border-yellow-200">
                <div className="font-medium text-yellow-800 mb-1">Slides không có tiêu đề:</div>
                <div className="text-sm text-yellow-700">
                  Slides {data.unresolved.slides_with_empty_title.join(', ')} không có tiêu đề rõ ràng
                </div>
              </div>
            )}
            
            {data.unresolved.noncontent_slides && data.unresolved.noncontent_slides.length > 0 && (
              <div className="bg-white rounded-lg p-3 border border-yellow-200">
                <div className="font-medium text-yellow-800 mb-1">Slides không chứa nội dung học tập:</div>
                <div className="text-sm text-yellow-700">
                  {data.unresolved.noncontent_slides.map((item: any, idx: number) => (
                    <div key={idx}>Slide {item.slide}: {item.kind}</div>
                  ))}
                </div>
              </div>
            )}
            
            {data.unresolved.orphan_visuals && data.unresolved.orphan_visuals.length > 0 && (
              <div className="bg-white rounded-lg p-3 border border-yellow-200">
                <div className="font-medium text-yellow-800 mb-1">Hình ảnh không có mô tả:</div>
                <div className="text-sm text-yellow-700">
                  {data.unresolved.orphan_visuals.map((item: any, idx: number) => (
                    <div key={idx}>Slide {item.slide}: {item.kind}</div>
                  ))}
                </div>
              </div>
            )}
            
            {data.unresolved.non_textual_math_detected && data.unresolved.non_textual_math_detected.length > 0 && (
              <div className="bg-white rounded-lg p-3 border border-yellow-200">
                <div className="font-medium text-yellow-800 mb-1">Công thức toán không đọc được:</div>
                <div className="text-sm text-yellow-700">
                  Slides {data.unresolved.non_textual_math_detected.join(', ')} có công thức toán dạng hình ảnh
                </div>
              </div>
            )}
            
            {data.unresolved.notes && (
              <div className="bg-white rounded-lg p-3 border border-yellow-200">
                <div className="font-medium text-yellow-800 mb-1">Ghi chú thêm:</div>
                <div className="text-sm text-yellow-700">{data.unresolved.notes}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sections with enhanced design */}
      {data.sections && data.sections.length > 0 ? (
        <div className="space-y-8">
          {data.sections.map((section: any, index: number) => (
            <div 
              key={index} 
              id={`section-${index}`}
              className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden hover:shadow-xl transition-shadow"
            >
              {/* Section Header */}
              <div className="bg-gradient-to-r from-slate-700 via-gray-700 to-slate-800 p-6">
                <h3 className="text-2xl font-bold text-white flex items-center">
                  <span className="bg-white text-gray-800 rounded-full w-8 h-8 flex items-center justify-center mr-4 text-sm font-bold">
                    {index + 1}
                  </span>
                  {cleanTitle(section.title || `Phần ${index + 1}`)}
                </h3>
              </div>
              
              <div className="p-6 space-y-6">
                {/* Section Content */}
                {section.content && (
                  <div className="prose prose-lg max-w-none">
                    {isEditMode ? (
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-gray-700">Nội dung chính:</label>
                        <textarea
                          value={section.content}
                          onChange={(e) => onUpdateContent && onUpdateContent(`section-${index}-content`, e.target.value)}
                          className="w-full h-32 p-3 border border-gray-300 rounded-lg resize-vertical focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          placeholder="Nhập nội dung chính của phần này..."
                        />
                      </div>
                    ) : (
                      <div 
                        className="text-gray-700 leading-relaxed bg-gradient-to-r from-gray-50 to-blue-50 rounded-lg p-4"
                        dangerouslySetInnerHTML={{ 
                          __html: renderMathContent(section.content) 
                        }}
                      />
                    )}
                  </div>
                )}

                {/* Bullets */}
                {section.bullets && section.bullets.length > 0 && (
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-5 border-l-4 border-blue-400 shadow-sm">
                    {isEditMode && (
                      <label className="block text-sm font-medium text-blue-700 mb-2">Các điểm chính:</label>
                    )}
                    <ul className="space-y-2">
                      {section.bullets.map((bullet: any, bIndex: number) => (
                        <li key={bIndex} className="flex items-start">
                          <div className="flex items-center mr-3 mt-0.5">
                            <span className="bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold flex-shrink-0 shadow-md">
                              •
                            </span>
                            {bullet.state && bullet.state !== 'ok' && (
                              <span className={`ml-1 text-xs px-1 rounded ${
                                bullet.state === 'missing' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'
                              }`}>
                                {bullet.state}
                              </span>
                            )}
                          </div>
                          {isEditMode ? (
                            <textarea
                              value={bullet.text_vi}
                              onChange={(e) => {
                                if (onUpdateContent) {
                                  // Create a deep copy and update the specific bullet
                                  const updatedBullets = [...section.bullets];
                                  updatedBullets[bIndex] = {
                                    ...bullet,
                                    text_vi: e.target.value
                                  };
                                  onUpdateContent(`section-${index}-bullets-${bIndex}`, e.target.value);
                                }
                              }}
                              className="w-full p-2 border border-blue-300 rounded resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              rows={2}
                            />
                          ) : (
                            <div 
                              className="text-gray-700 flex-1"
                              dangerouslySetInnerHTML={{ 
                                __html: renderMathContent(bullet.text_vi) 
                              }}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Formulas */}
                {section.formulas && section.formulas.length > 0 && (
                  <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-5 border-l-4 border-purple-400 shadow-sm">
                    <h4 className="font-bold text-purple-800 mb-3 flex items-center">
                      <span className="mr-2">🧮</span>
                      Công thức
                    </h4>
                    <div className="space-y-3">
                      {section.formulas.map((formula: any, fIndex: number) => (
                        <div key={fIndex} className="bg-white rounded-lg p-4 border border-purple-200 shadow-sm">
                          <div 
                            className="font-mono text-lg text-purple-900"
                            dangerouslySetInnerHTML={{ 
                              __html: renderMathContent(formula.latex) 
                            }}
                          />
                          {(formula.context_vi) && (
                            <p className="text-sm text-purple-600 mt-2 bg-purple-50 p-2 rounded">
                              {formula.context_vi}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Highlights */}
                {section.highlights && section.highlights.length > 0 && (
                  <div className="bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl p-5 border-l-4 border-yellow-400 shadow-sm">
                    {isEditMode && (
                      <label className="block text-sm font-medium text-yellow-700 mb-2">Điểm nổi bật:</label>
                    )}
                    <ul className="space-y-2">
                      {section.highlights.map((highlight: string, hIndex: number) => (
                        <li key={hIndex} className="flex items-start">
                          <span className="bg-gradient-to-r from-yellow-400 to-orange-400 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0 shadow-md">
                            ⭐
                          </span>
                          {isEditMode ? (
                            <input
                              type="text"
                              value={highlight}
                              onChange={(e) => onUpdateContent && onUpdateContent(`section-${index}-highlights-${hIndex}`, e.target.value)}
                              className="flex-1 p-2 border border-yellow-300 rounded focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                            />
                          ) : (
                            <span className="text-yellow-800 font-medium">{highlight}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Examples */}
                {section.examples && section.examples.length > 0 && (
                  <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-5 border-l-4 border-green-400 shadow-sm">
                    <h4 className="font-bold text-green-800 mb-3 flex items-center">
                      <span className="mr-2">💡</span>
                      Ví dụ
                    </h4>
                    <div className="space-y-3">
                      {section.examples.map((example: any, eIndex: number) => (
                        <div key={eIndex} className="bg-white rounded-lg p-4 border border-green-200 shadow-sm">
                          {example.title && (
                            <h5 className="font-semibold text-green-800 mb-2">{example.title}</h5>
                          )}
                          {example.lines && example.lines.map((line: string, lIndex: number) => (
                            <p key={lIndex} className="text-green-700 mb-1">{line}</p>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Figures */}
                {section.figures && section.figures.length > 0 && (
                  <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-5 border-l-4 border-purple-400 shadow-sm">
                    <div className="space-y-3">
                      {section.figures.map((figure: any, fIndex: number) => (
                        <div 
                          key={fIndex} 
                          className="bg-white rounded-lg p-4 border border-purple-200 shadow-sm cursor-pointer hover:bg-purple-50 transition-colors"
                          onClick={() => {
                            if (figure.src_vi && figure.src_vi.slide !== undefined) {
                              onShowSlide(figure.src_vi.slide);
                            }
                          }}
                        >
                          <div className="flex items-center">
                            <span className="bg-gradient-to-r from-purple-400 to-pink-400 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mr-3 flex-shrink-0 shadow-md">
                              🖼️
                            </span>
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <h5 className="font-semibold text-purple-800">{figure.kind} - Click để xem slide</h5>
                                {figure.study && figure.study.role && (
                                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                                    figure.study.role === 'core' ? 'bg-red-100 text-red-600' :
                                    figure.study.role === 'reference' ? 'bg-blue-100 text-blue-600' :
                                    figure.study.role === 'example' ? 'bg-green-100 text-green-600' :
                                    'bg-gray-100 text-gray-600'
                                  }`}>
                                    {figure.study.role}
                                  </span>
                                )}
                                {figure.study && figure.study.revise && (
                                  <span className="text-xs px-2 py-1 bg-orange-100 text-orange-600 rounded-full font-medium">
                                    📝 Cần ôn tập
                                  </span>
                                )}
                              </div>
                              {figure.desc && (
                                <p className="text-sm text-purple-600 mt-1">{figure.desc}</p>
                              )}
                              {figure.study && figure.study.why && (
                                <p className="text-xs text-purple-500 mt-1 italic">{figure.study.why}</p>
                              )}
                              {figure.caption_lines && figure.caption_lines.length > 0 && (
                                <div className="text-sm text-purple-700 mt-2">
                                  {figure.caption_lines.map((line: string, lIndex: number) => (
                                    <p key={lIndex}>{line}</p>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                {section.notes && section.notes.length > 0 && (
                  <div className="bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl p-5 border-l-4 border-blue-400 shadow-sm">
                    <ul className="space-y-2">
                      {section.notes.map((note: string, nIndex: number) => (
                        <li key={nIndex} className="flex items-start">
                          <span className="bg-gradient-to-r from-blue-400 to-cyan-400 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0 shadow-md">
                            📝
                          </span>
                          <span className="text-blue-800">{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8">
          <AlertTriangle className="h-12 w-12 text-yellow-500 mx-auto mb-4" />
          <p className="text-gray-600">Không có nội dung sections để hiển thị</p>
        </div>
      )}

      {/* Show unresolved issues if any */}
      {data.unresolved && Object.keys(data.unresolved).length > 0 && (
        <div className="mt-8 p-4 bg-orange-50 rounded-lg border-l-4 border-orange-500">
          <h4 className="font-medium text-orange-800 mb-2">⚠️ Vấn đề cần xem xét:</h4>
          <div className="text-sm text-orange-700 space-y-1">
            {data.unresolved.slides_with_empty_title && data.unresolved.slides_with_empty_title.length > 0 && (
              <div>• {data.unresolved.slides_with_empty_title.length} slide không có tiêu đề</div>
            )}
            {data.unresolved.orphan_visuals && data.unresolved.orphan_visuals.length > 0 && (
              <div>• {data.unresolved.orphan_visuals.length} visual không có text</div>
            )}
            {data.unresolved.non_textual_math_detected && data.unresolved.non_textual_math_detected.length > 0 && (
              <div>• {data.unresolved.non_textual_math_detected.length} công thức không đọc được</div>
            )}
            {data.unresolved.notes && (
              <div>• {data.unresolved.notes}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Legacy Study Guide Renderer Component
const LegacyStudyGuideRenderer = ({ 
  data, 
  editingSection,
  setEditingSection,
  onSectionEdit,
  renderMathContent 
}: { 
  data: LegacyStudyGuideData; 
  editingSection: number | null;
  setEditingSection: (index: number | null) => void;
  onSectionEdit: (index: number, content: string) => void;
  renderMathContent: (content: string) => string;
}) => {
  return (
    <div className="bg-white rounded-xl shadow-lg p-8">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">
        {data.title}
      </h2>
      
      {data.overview && (
        <p className="mt-3 text-gray-700 leading-relaxed">
          {data.overview}
        </p>
      )}

      <div className="grid gap-6 mt-8">
        {data.sections.map((section, index) => (
          <div key={index} className="bg-gray-50 rounded-lg p-6">
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-xl font-semibold text-gray-800">
                {section.title}
              </h3>
              <button
                onClick={() => setEditingSection(editingSection === index ? null : index)}
                className="text-blue-600 hover:text-blue-800 text-sm font-medium"
              >
                {editingSection === index ? 'Hủy' : 'Chỉnh sửa'}
              </button>
            </div>

            {section.warnings && section.warnings.length > 0 && (
              <div className="mb-4 p-3 bg-yellow-100 border border-yellow-400 rounded-md">
                <p className="text-yellow-800 font-medium">⚠️ Cảnh báo:</p>
                <ul className="text-yellow-700 text-sm mt-1 list-disc list-inside">
                  {section.warnings.map((warning, wIndex) => (
                    <li key={wIndex}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            {editingSection === index ? (
              <div className="space-y-4">
                <textarea
                  className="w-full h-40 p-3 border border-gray-300 rounded-md resize-vertical focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  defaultValue={section.content}
                  onBlur={(e) => onSectionEdit(index, e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const textarea = document.querySelector(`textarea`) as HTMLTextAreaElement;
                      if (textarea) {
                        onSectionEdit(index, textarea.value);
                      }
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Lưu
                  </button>
                  <button
                    onClick={() => setEditingSection(null)}
                    className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            ) : (
              <div className="prose prose-gray max-w-none">
                <div className="space-y-4">
                  {section.content.split('\n').map((paragraph: string, pIndex: number) => (
                    <p 
                      key={pIndex} 
                      className="text-gray-700 leading-relaxed"
                      dangerouslySetInnerHTML={{ 
                        __html: renderMathContent(paragraph) 
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {section.concepts && section.concepts.length > 0 && (
              <div className="mt-6">
                <h4 className="font-medium text-gray-800 mb-3">
                  🎯 Khái niệm chính:
                </h4>
                <div className="grid gap-3">
                  {section.concepts.map((concept: any, idx: number) => (
                    <div key={idx} className="bg-blue-50 p-3 rounded-md border-l-4 border-blue-500">
                      <span className="font-medium text-blue-900">{concept}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section.warnings && section.warnings.length > 0 && (
              <div className="mt-6">
                <h4 className="font-medium text-red-800 mb-3">
                  ⚠️ Lưu ý quan trọng:
                </h4>
                <div className="grid gap-2">
                  {section.warnings.map((warning: any, idx: number) => (
                    <div key={idx} className="bg-red-50 p-3 rounded-md border-l-4 border-red-500">
                      <span className="text-red-800">{warning}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default function StudyGuidePage() {
  const convex = useConvex();
  const [files, setFiles] = useState<File[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  const [studyGuideData, setStudyGuideData] = useState<NewStudyGuideData | LegacyStudyGuideData | null>(null);
  const [editingSection, setEditingSection] = useState<number | null>(null);
  const [rawJsonData, setRawJsonData] = useState<string>('');
  const [vlmExtractionData, setVlmExtractionData] = useState<string>('');
  const [showVlmModal, setShowVlmModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showRerunOptions, setShowRerunOptions] = useState(false);
  const [rerunLoading, setRerunLoading] = useState(false);
  const [rerunType, setRerunType] = useState<'quick' | 'augmented' | 'prompt-guided' | null>(null);
  const [userPrompt, setUserPrompt] = useState('');
  const [canGenerate, setCanGenerate] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [studyGuideGeneratedAt, setStudyGuideGeneratedAt] = useState<string>('');
  const [showSlideViewer, setShowSlideViewer] = useState(false);
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Utility function to clean title format
  const cleanTitle = (title: string) => {
    return title
      .replace(/^\*\*Title:\*\*\s*/i, '')
      .replace(/^\*\*title:\*\*\s*/i, '')
      .replace(/^\*\*\s*title\s*:\s*\*\*\s*/i, '')
      .replace(/^\*\*\s*/i, '')
      .replace(/\s*\*\*$/i, '')
      .trim();
  };

  // Utility function to format creation time
  const formatCreationTime = (timestamp: number | string | undefined) => {
    // Use actual generation time if available, otherwise use provided timestamp
    if (studyGuideGeneratedAt) {
      return new Date(studyGuideGeneratedAt).toLocaleTimeString('vi-VN');
    }
    
    if (!timestamp) return new Date().toLocaleTimeString('vi-VN');
    
    // Handle both Unix timestamp (seconds) and JavaScript timestamp (milliseconds)
    const date = typeof timestamp === 'string' 
      ? new Date(timestamp)
      : new Date(timestamp > 1000000000000 ? timestamp : timestamp * 1000);
    
    return date.toLocaleTimeString('vi-VN');
  };

  // Handle showing slide in viewer
  const handleShowSlide = (slideIndex: number) => {
    setCurrentSlideIndex(slideIndex);
    setShowSlideViewer(true);
  };

  // Handle save functionality
  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Here you would typically save to your backend/database
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate API call
      setHasUnsavedChanges(false);
      setIsEditMode(false);
      alert('✅ Study Guide đã được lưu thành công!');
    } catch (error) {
      console.error('Error saving:', error);
      alert('❌ Có lỗi khi lưu Study Guide');
    } finally {
      setIsSaving(false);
    }
  };

  // Progress mapping for different processes
  const getProgressInfo = (stage: string, isVlmExtraction: boolean) => {
    if (isVlmExtraction) {
      const vlmStages = {
        'vlm_step1': { percent: 25, label: '🔍 Phân tích tài liệu PDF' },
        'vlm_step2': { percent: 50, label: '🤖 Trích xuất với Vision AI' },
        'vlm_step3': { percent: 75, label: '📊 Cấu trúc và tổ chức dữ liệu' },
        'vlm_step4': { percent: 100, label: '✅ Hoàn tất trích xuất VLM' }
      };
      return vlmStages[stage as keyof typeof vlmStages] || { percent: 0, label: 'Đang xử lý...' };
    } else {
      const sgStages = {
        'sg_step1': { percent: 20, label: '📚 Khởi tạo Study Guide Agent' },
        'sg_step2': { percent: 40, label: '🔍 Chuẩn bị và phân tích dữ liệu' },
        'sg_step3': { percent: 60, label: '🧠 Phân tích và cấu trúc nội dung' },
        'sg_step4': { percent: 90, label: '📝 Đang tạo Study Guide hoàn chỉnh' },
        'sg_complete': { percent: 100, label: '✅ Study Guide đã hoàn thành' }
      };
      return sgStages[stage as keyof typeof sgStages] || { percent: 0, label: 'Đang tạo Study Guide...' };
    }
  };

  // Check if data is legacy format
  const isLegacyData = (data: any): data is LegacyStudyGuideData => {
    console.log('🔍 [TYPE CHECK] Checking isLegacyData:', data);
    const result = data && typeof data.title === 'string' && Array.isArray(data.sections) && 
           data.sections.length > 0 && typeof data.sections[0].content === 'string';
    console.log('🔍 [TYPE CHECK] isLegacyData result:', result);
    return result;
  };

  // Check if data is new format
  const isNewData = (data: any): data is NewStudyGuideData => {
    console.log('🔍 [TYPE CHECK] Checking isNewData:', data);
    
    // Check for new format: has meta, outline array, and sections array
    const hasBasicStructure = data && data.meta && Array.isArray(data.outline) && Array.isArray(data.sections);
    console.log('🔍 [TYPE CHECK] Has basic structure:', hasBasicStructure);
    
    if (!hasBasicStructure) {
      const result = false;
      console.log('🔍 [TYPE CHECK] isNewData result:', result);
      return result;
    }
    
    // Check if meta has the required fields indicating new format
    const hasValidMeta = data.meta.source && data.meta.version;
    console.log('🔍 [TYPE CHECK] Has valid meta:', hasValidMeta);
    
    // Check if it has outline array (could be empty)
    const hasOutline = Array.isArray(data.outline);
    console.log('🔍 [TYPE CHECK] Has outline array:', hasOutline);
    
    // Check if sections array exists (could be empty or have various structures)
    const hasSections = Array.isArray(data.sections);
    console.log('🔍 [TYPE CHECK] Has sections array:', hasSections);
    
    const result = hasValidMeta && hasOutline && hasSections;
    console.log('🔍 [TYPE CHECK] isNewData result:', result);
    return result;
  };

  // Initialize MathJax
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://polyfill.io/v3/polyfill.min.js?features=es6';
    document.head.appendChild(script);

    const script2 = document.createElement('script');
    script2.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js';
    script2.async = true;
    document.head.appendChild(script2);

    script2.onload = () => {
      window.MathJax = {
        tex: {
          inlineMath: [['$', '$'], ['\\(', '\\)']],
          displayMath: [['$$', '$$'], ['\\[', '\\]']]
        },
        options: {
          skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre']
        }
      };
    };

    return () => {
      document.head.removeChild(script);
      document.head.removeChild(script2);
    };
  }, []);

  // Render math content
  const renderMathContent = (content: string) => {
    if (!content) return '';
    
    // Convert LaTeX expressions to proper MathJax format
    let processedContent = content
      // Handle display math ($$...$$)
      .replace(/\$\$(.*?)\$\$/g, (match, formula) => {
        return `$$${formula}$$`;
      })
      // Handle inline math ($...$)
      .replace(/(?<!\$)\$(?!\$)(.*?)(?<!\$)\$(?!\$)/g, (match, formula) => {
        return `$${formula}$`;
      })
      // Handle \frac expressions
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '\\frac{$1}{$2}')
      // Handle common LaTeX commands
      .replace(/\\sum/g, '\\sum')
      .replace(/\\int/g, '\\int')
      .replace(/\\alpha/g, '\\alpha')
      .replace(/\\beta/g, '\\beta')
      .replace(/\\gamma/g, '\\gamma')
      .replace(/\\delta/g, '\\delta')
      .replace(/\\theta/g, '\\theta')
      .replace(/\\lambda/g, '\\lambda')
      .replace(/\\mu/g, '\\mu')
      .replace(/\\sigma/g, '\\sigma')
      .replace(/\\pi/g, '\\pi');

    // Trigger MathJax typesetting after content is rendered
    if (typeof window !== 'undefined' && window.MathJax && window.MathJax.typesetPromise) {
      setTimeout(() => {
        window.MathJax.typesetPromise().catch((err: any) => console.log('MathJax error:', err));
      }, 100);
    }
    
    return processedContent;
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setFiles(acceptedFiles);
  }, []);

  const removeFile = useCallback((indexToRemove: number) => {
    setFiles(prevFiles => {
      const newFiles = prevFiles.filter((_, index) => index !== indexToRemove);
      
      // Clear VLM data if files are removed, since the extracted data is no longer valid
      if (newFiles.length !== prevFiles.length) {
        setVlmExtractionData('');
        setStudyGuideData(null);
        setRawJsonData('');
        setCanGenerate(false);
      }
      
      return newFiles;
    });
  }, []);

  const clearAllFiles = useCallback(() => {
    setShowClearConfirm(true);
  }, []);

  const confirmClearAll = useCallback(() => {
    setFiles([]);
    setVlmExtractionData('');
    setStudyGuideData(null);
    setRawJsonData('');
    setCanGenerate(false);
    setShowClearConfirm(false);
  }, []);

  // Handle ESC key for closing dialogs
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showClearConfirm) {
          setShowClearConfirm(false);
        } else if (showVlmModal) {
          setShowVlmModal(false);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showClearConfirm, showVlmModal]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
    },
    multiple: true,
  });

  const extractVlmContent = async () => {
    if (files.length === 0) return;
    
    setIsExtracting(true);
    setProgress(0);
    setProgressMessage('Đang trích xuất nội dung từ PDF...');

    try {
      // Upload files to Convex first
      const { fileUrls } = await uploadFilesAndGetUrls(files, convex);
      
      const formData = new FormData();
      fileUrls.forEach((url: string) => {
        formData.append('file_urls', url);
      });

      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';
      const response = await fetch(`${baseUrl}/api/slide-review/extract-vlm`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const eventData = JSON.parse(line.slice(6));
                
                if (eventData.type === 'progress') {
                  const progressInfo = getProgressInfo(eventData.stage, true);
                  setProgress(progressInfo.percent);
                  setProgressMessage(eventData.msg || progressInfo.label);
                } else if (eventData.type === 'vlm_raw') {
                  // VLM extraction complete
                  setVlmExtractionData(eventData.data);
                  setCanGenerate(true);
                  setProgress(100);
                  setProgressMessage('Trích xuất hoàn tất!');
                  setTimeout(() => setIsExtracting(false), 1000);
                } else if (eventData.type === 'error') {
                  throw new Error(eventData.data || 'Có lỗi xảy ra');
                }
              } catch (parseError) {
                console.error('Error parsing VLM extraction data:', parseError);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error extracting VLM content:', error);
      alert('Có lỗi xảy ra khi trích xuất nội dung: ' + (error as Error).message);
      setIsExtracting(false);
    }
  };

  const generateStudyGuide = async () => {
    if (!vlmExtractionData) return;
    
    // Record the actual generation time
    const generationTime = new Date().toISOString();
    setStudyGuideGeneratedAt(generationTime);
    
    // Clear previous Study Guide data when starting new generation
    setStudyGuideData(null);
    setRawJsonData('');
    setIsGenerating(true);
    setProgress(0);
    setProgressMessage('Đang tạo Study Guide...');

    try {
      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';
      const response = await fetch(`${baseUrl}/api/slide-review/generate-study-guide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          vlm_data: vlmExtractionData
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const eventData = JSON.parse(line.slice(6));
                
                if (eventData.type === 'progress') {
                  const progressInfo = getProgressInfo(eventData.stage, false);
                  setProgress(progressInfo.percent);
                  setProgressMessage(eventData.msg || progressInfo.label);
                } else if (eventData.type === 'sg') {
                  // Study Guide data received - parse more carefully
                  console.log('🔄 [SG DATA] Received Study Guide data from backend');
                  console.log('🔄 [SG DATA] Raw event data:', eventData);
                  
                  try {
                    const sgData = JSON.parse(eventData.data);
                    console.log('✅ [SG DATA] Successfully parsed Study Guide data:', sgData);
                    console.log('🔍 [SG DATA] Data structure keys:', Object.keys(sgData));
                    console.log('🔍 [SG DATA] Data type:', typeof sgData);
                    
                    setStudyGuideData(sgData);
                    setRawJsonData(eventData.data);
                    setProgress(100);
                    setProgressMessage('Hoàn thành!');
                  } catch (jsonError) {
                    console.error('❌ [SG DATA] JSON parsing error:', jsonError, 'Raw data:', eventData.data);
                    // Try to clean the JSON string
                    const cleanedData = eventData.data.replace(/;\s*}/g, '}').replace(/;\s*]/g, ']');
                    try {
                      const sgData = JSON.parse(cleanedData);
                      console.log('✅ [SG DATA] Successfully parsed cleaned data:', sgData);
                      setStudyGuideData(sgData);
                      setRawJsonData(cleanedData);
                      setProgress(100);
                      setProgressMessage('Hoàn thành!');
                    } catch (secondError) {
                      console.error('Second JSON parsing failed:', secondError);
                      throw new Error('Không thể parse JSON response từ server');
                    }
                  }
                } else if (eventData.type === 'error') {
                  throw new Error(eventData.data || 'Có lỗi xảy ra');
                } else if (eventData.type === 'done') {
                  break;
                }
              } catch (parseError) {
                console.error('Error parsing SSE data:', parseError);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error generating study guide:', error);
      alert('Có lỗi xảy ra khi tạo Study Guide: ' + (error as Error).message);
    } finally {
      setIsGenerating(false);
    }
  };

  // Render Study Guide component
  const renderStudyGuide = () => {
    console.log('🎨 [RENDER] renderStudyGuide called with data:', studyGuideData);
    
    if (!studyGuideData) {
      console.log('🎨 [RENDER] No studyGuideData, returning null');
      return null;
    }

    console.log('🎨 [RENDER] Data type check - isNewData:', isNewData(studyGuideData));
    console.log('🎨 [RENDER] Data type check - isLegacyData:', isLegacyData(studyGuideData));

    if (isNewData(studyGuideData)) {
      console.log('🎨 [RENDER] Rendering as NewStudyGuideRenderer');
      return <NewStudyGuideRenderer 
        data={studyGuideData} 
        renderMathContent={renderMathContent} 
        cleanTitle={cleanTitle}
        formatCreationTime={formatCreationTime}
        onShowSlide={handleShowSlide}
        isEditMode={isEditMode}
        onUpdateContent={handleNewContentUpdate}
      />;
    } else if (isLegacyData(studyGuideData)) {
      console.log('🎨 [RENDER] Rendering as LegacyStudyGuideRenderer');
      return <LegacyStudyGuideRenderer 
        data={studyGuideData} 
        editingSection={editingSection}
        setEditingSection={setEditingSection}
        onSectionEdit={handleSectionEdit}
        renderMathContent={renderMathContent}
      />;
    }

    console.log('🎨 [RENDER] Data format not recognized, showing debug info');
    console.log('🎨 [RENDER] Data structure:', JSON.stringify(studyGuideData, null, 2));
    
    // Fallback renderer for unrecognized format
    return (
      <div className="bg-white rounded-xl shadow-lg p-8">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Study Guide (Debug Mode)</h2>
        <div className="mb-4 p-4 bg-yellow-50 border border-yellow-400 rounded-md">
          <p className="text-yellow-800 font-medium">⚠️ Định dạng dữ liệu không được nhận diện</p>
          <p className="text-yellow-700 text-sm mt-1">Đang hiển thị dữ liệu raw để debug</p>
        </div>
        <pre className="bg-gray-100 p-4 rounded-lg overflow-x-auto text-sm">
          {JSON.stringify(studyGuideData, null, 2)}
        </pre>
      </div>
    );
  };

  const handleSectionEdit = (sectionIndex: number, newContent: string) => {
    if (!studyGuideData || !isLegacyData(studyGuideData)) return;
    
    const updatedSections = [...studyGuideData.sections];
    updatedSections[sectionIndex] = {
      ...updatedSections[sectionIndex],
      content: newContent
    };
    
    setStudyGuideData({
      ...studyGuideData,
      sections: updatedSections
    });
    setEditingSection(null);
    setHasUnsavedChanges(true); // Mark as having unsaved changes
  };

  const handleNewContentUpdate = (sectionId: string, newContent: string) => {
    if (!studyGuideData || !isNewData(studyGuideData)) return;
    
    // Parse section ID to get section index and field
    const parts = sectionId.split('-');
    if (parts.length < 3) return;
    
    const sectionIndex = parseInt(parts[1]);
    const field = parts[2];
    
    const updatedSections = [...studyGuideData.sections];
    
    if (field === 'content') {
      updatedSections[sectionIndex] = {
        ...updatedSections[sectionIndex],
        content: newContent
      };
    } else if (field === 'bullets' && parts.length >= 4) {
      const bulletIndex = parseInt(parts[3]);
      const updatedBullets = [...(updatedSections[sectionIndex].bullets || [])];
      if (updatedBullets[bulletIndex]) {
        updatedBullets[bulletIndex] = {
          ...updatedBullets[bulletIndex],
          content: newContent,
          text: newContent,
          text_vi: newContent
        };
        updatedSections[sectionIndex] = {
          ...updatedSections[sectionIndex],
          bullets: updatedBullets
        };
      }
    } else if (field === 'highlights' && parts.length >= 4) {
      const highlightIndex = parseInt(parts[3]);
      const updatedHighlights = [...(updatedSections[sectionIndex].highlights || [])];
      if (updatedHighlights[highlightIndex] !== undefined) {
        updatedHighlights[highlightIndex] = newContent;
        updatedSections[sectionIndex] = {
          ...updatedSections[sectionIndex],
          highlights: updatedHighlights
        };
      }
    }
    
    setStudyGuideData({
      ...studyGuideData,
      sections: updatedSections
    });
    setHasUnsavedChanges(true);
  };

  const handleRerun = async (type: 'quick' | 'augmented' | 'prompt-guided') => {
    setRerunLoading(true);
    setRerunType(type);
    
    try {
      const formData = new FormData();
      formData.append('kind', 'sg');
      formData.append('reason', type);
      formData.append('original_json', rawJsonData);
      
      if (type === 'prompt-guided') {
        formData.append('user_prompt', userPrompt);
      } else if (type === 'augmented' && fileRef.current?.files?.length) {
        // Upload extra files to Convex first
        const extraFiles = Array.from(fileRef.current.files);
        const { fileUrls } = await uploadFilesAndGetUrls(extraFiles, convex);
        fileUrls.forEach((url: string) => formData.append('extra_file_urls', url));
      }

      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';
      const response = await fetch(`${baseUrl}/api/slide-review/rerun`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const newStudyGuideData = JSON.parse(data.result);
      setStudyGuideData(newStudyGuideData);
      setRawJsonData(data.result);
      setShowRerunOptions(false);
      setUserPrompt('');
    } catch (error) {
      console.error('Error rerunning study guide:', error);
      alert('Có lỗi xảy ra khi chạy lại: ' + (error as Error).message);
    } finally {
      setRerunLoading(false);
      setRerunType(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Logo and System Title */}
            <div className="flex items-center space-x-4">
              <Image 
                src="/Logo_UIT_Web_Transparent-218x261.png" 
                alt="UIT Logo" 
                width={48} 
                height={48} 
                className="rounded-lg"
              />
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  AlphaO1
                </h1>
                <p className="text-sm text-gray-600">AI Study Assistant</p>
              </div>
            </div>

            {/* Page Title */}
            <div className="flex-1 text-center">
              <h2 className="text-3xl font-bold text-gray-800">Study Guide</h2>
            </div>

            {/* Navigation */}
            {/* <div className="text-right">
              <Link 
                href="/slide-review" 
                className="text-lg font-semibold text-gray-600 hover:text-blue-600 transition-colors"
              >
                Slides Review
              </Link>
            </div> */}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex">
        {/* Study Guide Content */}
        <main className={`mx-auto px-6 py-8 space-y-8 transition-all duration-300 ${
          showSlideViewer ? 'max-w-4xl' : 'max-w-7xl'
        }`}>
        
        {/* File Upload Section */}
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-8">
          <h3 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
            <Upload className="mr-3 text-blue-600" />
            Upload PDF Files
          </h3>
          
          <div 
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-all duration-300 cursor-pointer
              ${isDragActive 
                ? 'border-blue-400 bg-blue-50 scale-105' 
                : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
              }`}
          >
            <input {...getInputProps()} />
            <FileText className="mx-auto h-16 w-16 text-gray-400 mb-4" />
            {isDragActive ? (
              <p className="text-xl text-blue-600 font-semibold">Drop the files here...</p>
            ) : (
              <div>
                <p className="text-xl text-gray-600 mb-2">Drag & drop PDF files here</p>
                <p className="text-gray-500">or click to select files</p>
              </div>
            )}
          </div>

          {files.length > 0 && (
            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-gray-700">Selected Files:</h4>
                <button
                  onClick={clearAllFiles}
                  className="text-sm text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-1 rounded-lg transition-colors flex items-center gap-1"
                >
                  <X className="h-3 w-3" />
                  Clear All
                </button>
              </div>
              <div className="space-y-2">
                {files.map((file, index) => (
                  <div key={index} className="flex items-center p-3 bg-gray-50 rounded-lg border border-gray-200 hover:bg-gray-100 hover:border-gray-300 transition-all duration-200 group">
                    <FileText className="h-5 w-5 text-blue-600 mr-3 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="text-gray-700 truncate block">{file.name}</span>
                    </div>
                    <span className="text-sm text-gray-500 mr-3 flex-shrink-0">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </span>
                    <button
                      onClick={() => removeFile(index)}
                      className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all duration-200 opacity-0 group-hover:opacity-100 flex-shrink-0 hover:scale-110"
                      title="Xóa file này"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex justify-center items-center space-x-4">
          {/* VLM Extraction Button */}
          <button
            onClick={extractVlmContent}
            disabled={files.length === 0 || isExtracting || isGenerating}
            className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold text-lg rounded-xl hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
          >
            <FileText className="mr-3 h-5 w-5" />
            {isExtracting ? 'Đang trích xuất...' : 'Xem nội dung trích xuất'}
          </button>

          {/* Generate Study Guide Button */}
          <button
            onClick={generateStudyGuide}
            disabled={!canGenerate || isGenerating || isExtracting}
            className={`inline-flex items-center px-8 py-3 font-semibold text-lg rounded-xl transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl ${
              canGenerate 
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700' 
                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
            }`}
          >
            <Play className="mr-3 h-6 w-6" />
            {isGenerating ? 'Đang tạo...' : 'Generate Study Guide'}
          </button>
        </div>

        {/* VLM Extraction Results - Structured Display */}
        {vlmExtractionData && (
          <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 border-b border-gray-200">
              <h3 className="text-2xl font-bold text-gray-800 flex items-center">
                <DocumentIcon className="mr-3 text-blue-600" />
                Nội dung đã trích xuất
              </h3>
              <p className="mt-2 text-gray-600">Kết quả phân tích VLM từ các tài liệu PDF</p>
            </div>
            
            <div className="p-6">
              {(() => {
                try {
                  const vlmData = JSON.parse(vlmExtractionData);
                  
                  return (
                    <div className="space-y-6">
                      {/* Summary Stats */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="bg-blue-50 p-4 rounded-lg text-center border border-blue-200">
                          <div className="text-2xl font-bold text-blue-600">{vlmData.total_documents || 0}</div>
                          <div className="text-sm text-gray-600">Tài liệu</div>
                        </div>
                        <div className="bg-green-50 p-4 rounded-lg text-center border border-green-200">
                          <div className="text-2xl font-bold text-green-600">{vlmData.total_pages || 0}</div>
                          <div className="text-sm text-gray-600">Trang</div>
                        </div>
                        <div className="bg-purple-50 p-4 rounded-lg text-center border border-purple-200">
                          <div className="text-2xl font-bold text-purple-600">{vlmData.total_word_count || 0}</div>
                          <div className="text-sm text-gray-600">Từ</div>
                        </div>
                        <div className="bg-orange-50 p-4 rounded-lg text-center border border-orange-200">
                          <div className="text-2xl font-bold text-orange-600">
                            {vlmData.extraction_timestamp 
                              ? new Date(vlmData.extraction_timestamp * 1000).toLocaleTimeString() 
                              : 'N/A'
                            }
                          </div>
                          <div className="text-sm text-gray-600">Thời gian</div>
                        </div>
                      </div>

                      {/* Content Display - Single Scrollable Area */}
                      {vlmData.raw_content ? (
                        <div className="space-y-4">
                          <h4 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">
                            Nội dung trích xuất:
                          </h4>
                          <div className="bg-gray-50 border border-gray-200 rounded-lg">
                            <div className="max-h-96 overflow-y-auto p-4">
                              <div className="text-sm text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
                                {vlmData.raw_content}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : vlmData.documents && vlmData.documents.length > 0 ? (
                        <div className="space-y-4">
                          <h4 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">
                            Nội dung trích xuất:
                          </h4>
                          <div className="bg-gray-50 border border-gray-200 rounded-lg">
                            <div className="max-h-96 overflow-y-auto p-4">
                              <div className="text-sm text-gray-700 whitespace-pre-wrap space-y-4">
                                {vlmData.documents.map((doc: any, docIndex: number) => (
                                  <div key={doc.document_id || docIndex}>
                                    <div className="font-semibold text-blue-600 mb-2">
                                      📄 {doc.filename || `Document ${docIndex + 1}`} ({doc.page_count || 0} trang)
                                    </div>
                                    {doc.pages && doc.pages.map((page: any, pageIndex: number) => (
                                      <div key={page.page_number || pageIndex} className="mb-3">
                                        {page.content && (
                                          <div>{page.content}</div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-8">
                          <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <p className="text-gray-500">Không có dữ liệu tài liệu có cấu trúc</p>
                          <button
                            onClick={() => setShowVlmModal(true)}
                            className="mt-3 text-blue-600 hover:text-blue-700 underline"
                          >
                            Xem dữ liệu raw JSON
                          </button>
                        </div>
                      )}

                    </div>
                  );
                } catch (error) {
                  return (
                    <div className="text-center py-8">
                      <AlertTriangle className="h-12 w-12 text-yellow-500 mx-auto mb-4" />
                      <p className="text-gray-600 mb-4">Lỗi phân tích dữ liệu VLM</p>
                      <button
                        onClick={() => setShowVlmModal(true)}
                        className="text-blue-600 hover:text-blue-700 underline"
                      >
                        Xem raw JSON để debug
                      </button>
                    </div>
                  );
                }
              })()}
            </div>
          </div>
        )}

        {/* Clear All Confirmation Dialog */}
        {showClearConfirm && (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 transition-opacity duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowClearConfirm(false);
              }
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden transform transition-all duration-200 scale-100">
              <div className="p-6">
                <div className="flex items-center justify-center w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full">
                  <Trash2 className="h-8 w-8 text-red-600" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 text-center mb-2">
                  Xóa tất cả files?
                </h3>
                <p className="text-gray-600 text-center mb-6 leading-relaxed">
                  Bạn có chắc muốn xóa tất cả <span className="font-semibold text-gray-800">{files.length}</span> file{files.length > 1 ? 's' : ''} đã chọn?
                </p>
                <div className="flex space-x-3">
                  <button
                    onClick={() => setShowClearConfirm(false)}
                    className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-all duration-200 font-medium transform hover:scale-105"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={confirmClearAll}
                    className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-all duration-200 font-medium transform hover:scale-105 flex items-center justify-center gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Xóa tất cả
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VLM Modal */}
        {showVlmModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-hidden">
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <h3 className="text-xl font-bold text-gray-800">Dữ liệu trích xuất VLM (Raw JSON)</h3>
                <button
                  onClick={() => setShowVlmModal(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto max-h-[60vh]">
                <pre className="bg-gray-50 p-4 rounded-lg overflow-x-auto text-sm">
                  <code>{JSON.stringify(JSON.parse(vlmExtractionData || '{}'), null, 2)}</code>
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* Modern Progress Indicator */}
        {(isGenerating || isExtracting) && (
          <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-8">
            <div className="text-center mb-6">
              <h3 className="text-2xl font-bold text-gray-800 mb-2">
                {isExtracting ? 'Đang trích xuất nội dung' : 'Đang tạo Study Guide'}
              </h3>
              <p className="text-gray-600">{progressMessage}</p>
            </div>
            
            {/* Circular Progress */}
            <div className="flex justify-center mb-6">
              <div className="relative w-32 h-32">
                <svg className="w-32 h-32 transform -rotate-90" viewBox="0 0 120 120">
                  {/* Background Circle */}
                  <circle
                    cx="60"
                    cy="60"
                    r="54"
                    stroke="currentColor"
                    strokeWidth="8"
                    fill="none"
                    className="text-gray-200"
                  />
                  {/* Progress Circle */}
                  <circle
                    cx="60"
                    cy="60"
                    r="54"
                    stroke="url(#gradient)"
                    strokeWidth="8"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 54}`}
                    strokeDashoffset={`${2 * Math.PI * 54 * (1 - progress / 100)}`}
                    className="transition-all duration-500 ease-out"
                  />
                  <defs>
                    <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#3B82F6" />
                      <stop offset="100%" stopColor="#8B5CF6" />
                    </linearGradient>
                  </defs>
                </svg>
                {/* Percentage Text */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold text-gray-800">{Math.round(progress)}%</span>
                </div>
              </div>
            </div>

            {/* Progress Steps - Dynamic based on current operation */}
            <div className="space-y-3">
              {isExtracting ? (
                // VLM Extraction Steps
                <>
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 25 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 25 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 25 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 25 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      🔍 Phân tích tài liệu PDF
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 50 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 50 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 50 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 50 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      🤖 Trích xuất với Vision AI
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 75 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 75 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 75 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 75 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      📊 Cấu trúc và tổ chức dữ liệu
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 100 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 100 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 100 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 100 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      ✅ Hoàn tất trích xuất VLM
                    </span>
                  </div>
                </>
              ) : (
                // Study Guide Generation Steps
                <>
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 25 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 25 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 25 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 25 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      📚 Khởi tạo Study Guide Agent
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 50 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 50 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 50 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 50 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      🔍 Chuẩn bị và phân tích dữ liệu
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 75 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 75 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 75 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 75 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      🧠 Phân tích và cấu trúc nội dung
                    </span>
                  </div>
                  
                  <div className={`flex items-center space-x-3 p-3 rounded-lg transition-all duration-300 ${
                    progress >= 100 ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                  }`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      progress >= 100 ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      {progress >= 100 ? (
                        <CheckCircle className="w-4 h-4 text-white" />
                      ) : (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                    <span className={progress >= 100 ? 'text-green-700 font-medium' : 'text-gray-600'}>
                      📝 Tạo Study Guide hoàn chỉnh
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Study Guide Results */}
        {(() => {
          console.log('🎨 [RENDER SECTION] Checking if should render Study Guide');
          console.log('🎨 [RENDER SECTION] studyGuideData exists:', !!studyGuideData);
          console.log('🎨 [RENDER SECTION] studyGuideData:', studyGuideData);
          
          if (studyGuideData) {
            const renderedComponent = renderStudyGuide();
            console.log('🎨 [RENDER SECTION] renderStudyGuide() returned:', renderedComponent);
            return renderedComponent;
          } else {
            console.log('🎨 [RENDER SECTION] No studyGuideData, not rendering anything');
            return null;
          }
        })()}

        {/* Unsaved Changes Notification */}
        {hasUnsavedChanges && (
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-l-4 border-amber-400 p-4 rounded-lg shadow-sm">
            <div className="flex items-center">
              <AlertTriangle className="h-5 w-5 text-amber-600 mr-3" />
              <div className="flex-1">
                <p className="text-amber-800 font-medium">Có thay đổi chưa được lưu</p>
                <p className="text-amber-700 text-sm">Nhớ click "Lưu thay đổi" để lưu các chỉnh sửa của bạn.</p>
              </div>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="ml-4 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 flex items-center"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Lưu...
                  </>
                ) : (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Lưu ngay
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {studyGuideData && (
          <div className="flex justify-center items-center space-x-4">
            {/* Rerun Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowRerunOptions(!showRerunOptions)}
                disabled={rerunLoading}
                className="inline-flex items-center px-6 py-3 bg-orange-100 text-orange-600 rounded-xl hover:bg-orange-200 transition-all duration-300 font-semibold disabled:opacity-50"
              >
                <RotateCcw className="mr-2 h-5 w-5" />
                Rerun
                <ChevronDown className="ml-2 h-4 w-4" />
              </button>

              {showRerunOptions && (
                <div className="absolute bottom-full mb-2 left-0 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-10 min-w-[200px]">
                  <button
                    onClick={() => handleRerun('quick')}
                    disabled={rerunLoading}
                    className="w-full px-4 py-3 text-left hover:bg-gray-50 flex items-center disabled:opacity-50"
                  >
                    <Zap className="mr-3 h-4 w-4 text-blue-500" />
                    <div>
                      <div className="font-medium">Quick Rerun</div>
                      <div className="text-sm text-gray-500">Chạy lại nhanh với cùng dữ liệu</div>
                    </div>
                  </button>
                  
                  <button
                    onClick={() => handleRerun('augmented')}
                    disabled={rerunLoading}
                    className="w-full px-4 py-3 text-left hover:bg-gray-50 flex items-center disabled:opacity-50"
                  >
                    <FileUp className="mr-3 h-4 w-4 text-green-500" />
                    <div>
                      <div className="font-medium">Augmented Rerun</div>
                      <div className="text-sm text-gray-500">Thêm file bổ sung</div>
                    </div>
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept=".pdf"
                      className="hidden"
                      onChange={() => handleRerun('augmented')}
                    />
                  </button>
                  
                  <div className="px-4 py-2 border-t border-gray-100">
                    <div className="flex items-center mb-2">
                      <MessageSquare className="mr-2 h-4 w-4 text-purple-500" />
                      <span className="font-medium">Prompt-guided Rerun</span>
                    </div>
                    <textarea
                      value={userPrompt}
                      onChange={(e) => setUserPrompt(e.target.value)}
                      placeholder="Nhập yêu cầu cụ thể..."
                      className="w-full p-2 border border-gray-300 rounded text-sm resize-none"
                      rows={2}
                    />
                    <button
                      onClick={() => handleRerun('prompt-guided')}
                      disabled={rerunLoading || !userPrompt.trim()}
                      className="w-full mt-2 px-3 py-1 bg-purple-600 text-white rounded text-sm hover:bg-purple-700 disabled:opacity-50"
                    >
                      Chạy với prompt
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Edit Mode Toggle */}
            <button
              onClick={() => setIsEditMode(!isEditMode)}
              className={`inline-flex items-center px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                isEditMode 
                  ? 'bg-blue-600 text-white hover:bg-blue-700' 
                  : 'bg-blue-100 text-blue-600 hover:bg-blue-200'
              }`}
            >
              <FileText className="mr-2 h-5 w-5" />
              {isEditMode ? 'Thoát Edit' : 'Edit Mode'}
            </button>

            {/* Save Button */}
            {hasUnsavedChanges && (
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-emerald-600 to-green-600 text-white font-semibold rounded-xl hover:from-emerald-700 hover:to-green-700 transition-all duration-300 transform hover:scale-105 shadow-lg disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <CheckCircle className="mr-2 h-5 w-5" />
                    Lưu thay đổi
                  </>
                )}
              </button>
            )}

            {/* Continue to Flashcards */}
            <Link
              href="/flashcards"
              className="inline-flex items-center px-8 py-3 bg-gradient-to-r from-green-600 to-blue-600 text-white font-semibold text-lg rounded-xl hover:from-green-700 hover:to-blue-700 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
            >
              Continue to Flashcards
              <ArrowRight className="ml-3 h-6 w-6" />
            </Link>
          </div>
        )}

      </main>

      {/* Slide Viewer */}
      {showSlideViewer && (
        <div className="w-1/2 bg-white border-l border-gray-200 flex flex-col">
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-800">Slide Preview</h3>
            <button
              onClick={() => setShowSlideViewer(false)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="h-5 w-5 text-gray-500" />
            </button>
          </div>
          <div className="flex-1 p-4 overflow-auto bg-gray-50">
            <div className="text-center">
              <div className="text-4xl mb-4">🖼️</div>
              <p className="text-gray-600">
                Slide {currentSlideIndex !== null ? currentSlideIndex + 1 : '?'}
              </p>
              <p className="text-sm text-gray-500 mt-2">
                Chức năng hiển thị slide đang được phát triển
              </p>
            </div>
          </div>
        </div>
      )}
      
      </div>
    </div>
  );
}