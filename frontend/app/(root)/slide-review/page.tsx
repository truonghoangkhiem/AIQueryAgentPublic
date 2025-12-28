"use client";
import React, { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SlideReviewPage() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to home page
    router.push("/");
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-800 mb-4">Trang không khả dụng</h1>
        <p className="text-gray-600 mb-4">Đang chuyển hướng về trang chủ...</p>
      </div>
    </div>
  );
}
