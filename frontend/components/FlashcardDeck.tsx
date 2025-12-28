"use client";
import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

type FCData = {
  deck_title: string;
  cards: Array<{
    id: string;
    type: "basic" | "cloze" | "image";
    front: string;
    back: string;
    cloze_hint?: string;
    image_evidence?: { page: number; desc: string };
    difficulty: "easy" | "medium" | "hard";
    tags: string[];
    evidence: Array<{ page: number; quote: string }>;
  }>;
};

export default function FlashcardDeck({ json }: { json: string }) {
  const data: FCData = useMemo(() => {
    try { return JSON.parse(json); } catch { return { deck_title: "", cards: [] } as any; }
  }, [json]);

  const cards = data?.cards ?? [];
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const c = cards[i];

  if (!c) return <div className="text-gray-500">Không có thẻ.</div>;

  const go = (dir: -1 | 1) => {
    setFlip(false);
    setI((prev) => Math.min(Math.max(prev + dir, 0), cards.length - 1));
  };

  const diffClass =
    c.difficulty === "easy"
      ? "bg-emerald-500/20 text-emerald-700"
      : c.difficulty === "medium"
      ? "bg-amber-500/20 text-amber-700"
      : "bg-rose-500/20 text-rose-700";

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold">{data.deck_title}</h3>
        <div className="text-sm text-gray-500">{i + 1}/{cards.length}</div>
      </div>

      <div className="relative">
        <div className="absolute inset-0 rounded-3xl blur-2xl opacity-60 -z-10"
             style={{ background: "radial-gradient(60% 60% at 50% 40%, rgb(99 102 241 / 0.25), transparent)" }} />
        <div className="rounded-3xl border bg-white/70 dark:bg-zinc-900/70 backdrop-blur shadow-sm">
          <div className="p-6 md:p-8">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <span className={`px-2 py-0.5 text-xs rounded ${diffClass}`}>
                {c.difficulty.toUpperCase()}
              </span>
              {c.tags?.slice(0, 3).map((t) => (
                <span key={t} className="px-2 py-0.5 text-xs rounded border border-gray-300/60 text-gray-600">
                  {t}
                </span>
              ))}
              {c.type === "cloze" && (
                <span className="px-2 py-0.5 text-xs rounded bg-indigo-500/10 text-indigo-600 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Cloze
                </span>
              )}
            </div>

            {/* 3D flip */}
            <div className="min-h-[180px] [perspective:1000px]">
              <motion.div
                className="relative"
                animate={{ rotateY: flip ? 180 : 0 }}
                transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
                style={{ transformStyle: "preserve-3d" }}
                onClick={() => setFlip((f) => !f)}
              >
                <Face shown={!flip}>
                  <p className="text-lg leading-relaxed text-center">
                    {c.type === "cloze" ? (c.front || "…") : c.front}
                  </p>
                  {c.cloze_hint && (
                    <p className="text-sm text-gray-500 text-center mt-2">
                      Gợi ý: {c.cloze_hint}
                    </p>
                  )}
                </Face>
                <Face shown={flip} back>
                  <p className="text-base leading-relaxed whitespace-pre-wrap text-center">
                    {c.back}
                  </p>
                </Face>
              </motion.div>
            </div>

            <div className="flex items-center justify-between mt-5">
              <button
                className="px-3 py-1 rounded border hover:bg-gray-50 dark:hover:bg-zinc-800"
                onClick={() => go(-1)}
              >
                <span className="inline-flex items-center gap-1">
                  <ChevronLeft className="w-4 h-4" /> Trước
                </span>
              </button>
              <button
                className="px-3 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700"
                onClick={() => setFlip((f) => !f)}
              >
                {flip ? "Xem mặt trước" : "Lật thẻ"}
              </button>
              <button
                className="px-3 py-1 rounded border hover:bg-gray-50 dark:hover:bg-zinc-800"
                onClick={() => go(1)}
              >
                <span className="inline-flex items-center gap-1">
                  Sau <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            </div>

            <details className="mt-4 cursor-pointer">
              <summary className="text-sm text-gray-500">Evidence</summary>
              <ul className="text-sm mt-2 space-y-1">
                {c.evidence?.map((e, idx) => (
                  <li key={idx} className="opacity-80">
                    <span className="font-medium">Trang {e.page}:</span> “{e.quote}”
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </div>

      <div className="h-1 rounded-full bg-gray-200 dark:bg-zinc-800 overflow-hidden">
        <div
          className="h-full bg-indigo-600 transition-all"
          style={{ width: `${((i + 1) / (cards.length || 1)) * 100}%` }}
        />
      </div>
    </div>
  );
}

function Face({
  children,
  shown,
  back,
}: {
  children: React.ReactNode;
  shown: boolean;
  back?: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center rounded-2xl border p-6 md:p-8 bg-white/70 dark:bg-zinc-900/70 backdrop-blur ${shown ? "z-10" : "z-0"}`}
      style={{
        transform: `rotateY(${back ? 180 : 0}deg)`,
        backfaceVisibility: "hidden",
      }}
    >
      {children}
    </div>
  );
}
