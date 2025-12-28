"use client";
import React from "react";
import { Integrations } from "@/components/eldoraui/integrations";
import { BackgroundBeamsWithCollision } from "@/components/ui/background-beams-with-collision";
import { InteractiveHoverButton } from "@/components/eldoraui/interactivebutton";
import { ColourfulText } from "@/components/ui/colourful-text";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";

function HomePage() {
  const features = [
    {
      icon: "🤖",
      title: "AI Thông minh",
      description: "Sử dụng công nghệ AI tiên tiến để phân tích và tạo câu hỏi từ tài liệu"
    },
    {
      icon: "⚡",
      title: "Tạo nhanh chóng",
      description: "Tạo đề thi trong vài phút với độ chính xác cao và đa dạng loại câu hỏi"
    },
    {
      icon: "⚙️",
      title: "Tùy chỉnh linh hoạt",
      description: "Cá nhân hóa theo yêu cầu: loại câu hỏi, độ khó, số lượng và format"
    },
    {
      icon: "💰",
      title: "Chi phí thấp",
      description: "Chi phí chỉ khoảng 3000 VNĐ/đề thi 50 câu, tiết kiệm thời gian và nguồn lực"
    }
  ];

  return (
    <div className="pt-16"> {/* Padding top để tránh fixed header */}
      {/* Hero Section */}
      <BackgroundBeamsWithCollision className="min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <motion.div 
              className="space-y-8"
              initial={{ opacity: 0, x: -50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
            >
              <div className="flex items-center space-x-4 mb-6">
                <div className="flex items-center space-x-3">
                  <Image 
                    src="/logoteam.jpg" 
                    alt="Team Logo" 
                    width={56} 
                    height={56} 
                    className="rounded-full ring-4 ring-blue-500/30 shadow-lg"
                  />
                  <Image 
                    src="/Logo_UIT_Web_Transparent-218x261.png" 
                    alt="UIT Logo" 
                    width={56} 
                    height={56} 
                    className="opacity-80"
                  />
                </div>
                <div className="h-8 w-px bg-gradient-to-b from-blue-500 to-purple-500"></div>
                <span className="text-sm text-gray-600 font-medium">
                  trường Đại học Công nghệ Thông tin
                </span>
              </div>

              <div>
                <h1 className="text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
                  <ColourfulText text="AlphaO1" />
                  <br />
                  <span className="text-4xl lg:text-5xl bg-gradient-to-r from-gray-200 to-gray-400 bg-clip-text text-transparent">
                    Trình tạo câu hỏi thi bằng AI
                  </span>
                </h1>
                <p className="text-xl text-gray-300 leading-relaxed max-w-2xl">
                  Nền tảng AI tiên tiến giúp tự động hóa việc tạo đề thi tùy chỉnh từ tài liệu PDF và Powerpoint. 
                  Tiết kiệm thời gian, nâng cao chất lượng giáo dục với công nghệ hiện đại.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-4 sm:space-y-0 sm:space-x-6">
                <Link href="/chat">
                  <InteractiveHoverButton />
                </Link>
                {/* <Link
                  href="/slide-review"
                  className="group relative inline-flex items-center justify-center px-8 py-4 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-white font-semibold text-lg transition-all duration-300 ease-in-out transform hover:scale-105 hover:bg-white/20 hover:shadow-2xl hover:shadow-white/10"
                >
                  <span className="flex items-center">
                    <svg className="w-5 h-5 mr-3 transition-transform duration-300 ease-in-out group-hover:rotate-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Review Slides
                  </span>
                </Link> */}
              </div>

              <div className="flex items-center space-x-8 pt-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">1000+</div>
                  <div className="text-sm text-gray-400">Đề thi đã tạo</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">5+</div>
                  <div className="text-sm text-gray-400">Người dùng</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">95% </div>
                  <div className="text-sm text-gray-400">Độ chính xác</div>
                </div>
              </div>
            </motion.div>

            {/* Right Content */}
            <motion.div
              className="relative"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              <div className="relative z-10 h-[600px] w-full overflow-hidden rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10 shadow-2xl">
                <Integrations />
              </div>
              {/* Decorative elements */}
              <div className="absolute -top-4 -right-4 w-72 h-72 bg-gradient-to-r from-blue-500/20 to-purple-500/20 rounded-full blur-3xl"></div>
              <div className="absolute -bottom-4 -left-4 w-72 h-72 bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-full blur-3xl"></div>
            </motion.div>
          </div>
        </div>
      </BackgroundBeamsWithCollision>

      {/* Features Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Tại sao chọn AlphaO1?
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Trải nghiệm công nghệ AI hàng đầu trong việc tạo đề thi và đánh giá học tập
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                className="text-center group"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                viewport={{ once: true }}
              >
                <div className="relative mx-auto w-16 h-16 mb-6">
                  <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl rotate-6 group-hover:rotate-12 transition-transform duration-300"></div>
                  <div className="relative bg-white rounded-2xl w-full h-full flex items-center justify-center text-2xl shadow-lg">
                    {feature.icon}
                  </div>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-3">
                  {feature.title}
                </h3>
                <p className="text-gray-600 leading-relaxed">
                  {feature.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-4xl font-bold text-white mb-6">
              Sẵn sàng trải nghiệm AI tạo đề thi?
            </h2>
            <p className="text-xl text-blue-100 mb-8 max-w-2xl mx-auto">
              Bắt đầu tạo đề thi chuyên nghiệp ngay hôm nay với công nghệ AI tiên tiến
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center space-y-4 sm:space-y-0 sm:space-x-6">
              <Link
                href="/chat"
                className="bg-white text-blue-600 px-8 py-4 rounded-full font-semibold text-lg hover:bg-gray-100 transition-colors duration-300 transform hover:scale-105 shadow-lg"
              >
                Bắt đầu miễn phí
              </Link>
              <Link
                href="/demo"
                className="border-2 border-white text-white px-8 py-4 rounded-full font-semibold text-lg hover:bg-white hover:text-blue-600 transition-all duration-300 transform hover:scale-105"
              >
                Xem demo
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}

export default HomePage;