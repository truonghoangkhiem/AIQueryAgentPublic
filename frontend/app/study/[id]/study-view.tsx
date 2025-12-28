"use client";
import React from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import FlashcardDeck from "@/components/FlashcardDeck";
import PracticeTestRunner from "@/components/PracticeTestRunner";

export default function StudyView({ id }: { id: string }) {
  const review = useQuery(api.slideReviews.getById, { id: id as Id<"slideReviews"> });

  if (review === undefined) return <div className="p-6 text-gray-500">Đang tải...</div>;
  if (!review) return <div className="p-6 text-red-600">Không tìm thấy nội dung.</div>;
  if (review.visibility !== "student" || review.status !== "published") {
    return <div className="p-6 text-red-600">Nội dung chưa được xuất bản cho sinh viên.</div>;
  }

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">{review.title}</h1>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Study Guide</h2>
        <pre className="text-sm p-3 bg-gray-50 dark:bg-zinc-900/50 rounded border overflow-auto">
          {review.studyGuide}
        </pre>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Flashcards</h2>
        <FlashcardDeck json={review.flashcards || "{}"} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Practice Test</h2>
        <PracticeTestRunner json={review.practiceTest || "{}"} />
      </section>
    </div>
  );
}
