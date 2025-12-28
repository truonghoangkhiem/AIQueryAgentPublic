"use client";
import React from "react";
import Image from "next/image";
import Link from "next/link";
import { About } from "./About";

export function Footer() {
  return (
    <footer className="bg-gradient-to-t from-gray-900 via-gray-800 to-gray-900 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Section */}
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center space-x-3 mb-4">
              <Image
                src="/logoteam.jpg"
                alt="Team Logo"
                width={48}
                height={48}
                className="rounded-full ring-2 ring-blue-500/30"
              />
              <div>
                <h3 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                  AlphaO1
                </h3>
                <p className="text-sm text-gray-400">AI Question Generator</p>
              </div>
            </div>
            <p className="text-gray-300 mb-6 max-w-md leading-relaxed">
              Nền tảng tạo câu hỏi thi bằng AI tiên tiến, giúp tự động hóa việc tạo đề thi tùy chỉnh 
              từ tài liệu PDF với độ chính xác cao và tính năng cá nhân hóa mạnh mẽ.
            </p>
            <div className="flex items-center space-x-2">
              <Image
                src="/Logo_UIT_Web_Transparent-218x261.png"
                alt="UIT Logo"
                width={32}
                height={32}
                className="opacity-80"
              />
              <span className="text-sm text-gray-400">
                Được phát triển tại trường Đại học Công nghệ Thông tin - ĐHQG HCM
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-lg font-semibold mb-4 text-white">Tính năng</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/chat" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Tạo đề thi
                </Link>
              </li>
              <li>
                <Link href="/exams" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Quản lí đề thi
                </Link>
              </li>
              {/* <li>
                <Link href="/slide-review" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Review Slides
                </Link>
              </li> */}
              {/* <li>
                <Link href="/study" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Học tập
                </Link>
              </li> */}
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-lg font-semibold mb-4 text-white">Hỗ trợ</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/docs" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Tài liệu
                </Link>
              </li>
              <li>
                <Link href="/tutorial" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Hướng dẫn
                </Link>
              </li>
              <li>
                <Link href="/faq" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-gray-300 hover:text-blue-400 transition-colors duration-200">
                  Liên hệ
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-gray-700 mt-8 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center space-x-4 mb-4 md:mb-0">
              <p className="text-gray-400 text-sm">Phát triển bởi:</p>
              <div className="flex items-center space-x-2">
                <Image
                  src="/logoteam.jpg"
                  alt="AlphaO Team Logo"
                  width={24}
                  height={24}
                  className="rounded-full"
                />
                <span className="text-white text-sm font-medium">AlphaO team</span>
              </div>
            </div>
            <div className="text-center md:text-right">
              <p className="text-gray-400 text-sm">
                © 2025 AlphaO1. Tất cả quyền được bảo lưu.
              </p>
              <p className="text-gray-500 text-xs mt-1">
                Công nghệ AI tiên tiến cho giáo dục
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}