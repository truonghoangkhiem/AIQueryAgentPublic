/* eslint-disable @typescript-eslint/no-unused-expressions */
import { cn } from "@/lib/utils";
import React, { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";
import { IconUpload, IconX } from "@tabler/icons-react";
import { useDropzone } from "react-dropzone";

export const FileUpload = ({
  onChange,
}: {
  onChange?: (files: File[]) => void;
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);


  useEffect(() => {
    if (onChange) {
      onChange(files);
    }
  }, [files, onChange]); // Phụ thuộc vào `files` và `onChange`

  // Hàm này bây giờ CHỈ CẬP NHẬT STATE NỘI BỘ
  const handleFileChange = (newFiles: File[]) => {
    setFiles((prevFiles) => [...prevFiles, ...newFiles]);
  };

  // Hàm này cũng CHỈ CẬP NHẬT STATE NỘI BỘ
  const handleRemoveFile = (indexToRemove: number) => {
    setFiles((prevFiles) => prevFiles.filter((_, index) => index !== indexToRemove));
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const { getRootProps } = useDropzone({
    multiple: true,
    noClick: true,
    onDrop: handleFileChange,
    accept: { 
      'application/pdf': ['.pdf'],
      'application/vnd.ms-powerpoint': ['.ppt'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx']
    }
  });

  return (
    <div className="w-full" {...getRootProps()}>
      <motion.div
        onClick={handleClick}
        className="p-10 group/file block rounded-lg cursor-pointer w-full relative overflow-hidden border-2 border-dashed border-gray-300 hover:border-gray-400 bg-gray-50 hover:bg-gray-100 transition-all duration-200"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.ppt,.pptx"
          onChange={(e) => {
            if (e.target.files) {
              handleFileChange(Array.from(e.target.files));
            }
            e.target.value = '';
          }}
          className="hidden"
        />
        <div className="flex flex-col items-center justify-center">
          <p className="relative z-20 font-sans font-bold text-black text-base">
            Tải lên tệp PDF hoặc PowerPoint
          </p>
          <p className="relative z-20 font-sans font-normal text-black text-base mt-2">
            Hỗ trợ định dạng: PDF, PPT, PPTX
          </p>
          <p className="relative z-20 font-sans font-normal text-gray-700 text-sm mt-1">
            Kéo và thả tệp của bạn vào đây hoặc nhấp để tải lên
          </p>
          <div className="relative w-full mt-10 max-w-xl mx-auto">
            {files.map((file, idx) => (
              <motion.div
                key={"file" + file.name + idx}
                className="relative overflow-hidden z-40 bg-white border border-gray-200 flex flex-col items-start justify-start p-4 mt-4 w-full mx-auto rounded-md shadow-sm"
              >
                <div className="flex justify-between w-full items-center gap-4">
                  <div className="flex flex-col">
                    <p className="text-base text-black truncate max-w-xs">
                      {file.name}
                    </p>
                    <p className="text-xs text-gray-600">
                      {file.name.toLowerCase().endsWith('.ppt') || file.name.toLowerCase().endsWith('.pptx') 
                        ? 'PowerPoint (sẽ được chuyển đổi sang PDF)' 
                        : 'PDF'}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveFile(idx);
                    }}
                    className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                  >
                    <IconX className="h-4 w-4 text-gray-600" />
                  </button>
                </div>
                <div className="flex text-sm items-center w-full mt-2 justify-between text-gray-600">
                  <p className="px-1 py-0.5 rounded-md bg-gray-100">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </motion.div>
            ))}
            {!files.length && (
              <motion.div className="flex items-center justify-center h-32 mt-4 w-full max-w-[8rem] mx-auto">
                <IconUpload className="h-8 w-8 text-black" />
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};