import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "AlphaO1 - Trình tạo câu hỏi thi bằng AI",
  description:
    "AlphaO1 là nền tảng tạo câu hỏi thi bằng AI tiên tiến, tự động tạo đề thi tùy chỉnh từ nội dung PDF do người dùng tải lên, cung cấp các tùy chọn cá nhân hóa cho loại câu hỏi, điểm số và nhận diện thương hiệu.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.MathJax = {
                tex: {
                  inlineMath: [['$', '$'], ['\\\\(', '\\\\)']],
                  displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']]
                },
                svg: {
                  fontCache: 'global'
                }
              };
            `,
          }}
        />
        <script
          async
          src="https://polyfill.io/v3/polyfill.min.js?features=es6"
        />
        <script
          async
          id="MathJax-script"
          src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js"
        />
      </head>
      <body className="bg-gray-50">
        <Providers>
          <div className="min-h-screen flex flex-col">
            <Header />
            <main className="flex-1">
              {children}
            </main>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  );
}