"use client";
import React, { useRef, useState } from "react";
import { X, Loader2, RotateCcw } from "lucide-react";

export default function RerunDrawer({
  kind,            // "sg"|"fc"|"pt"|"rr"
  originalJson,
  onResult,        // (json: string) => void
}: {
  kind: "sg"|"fc"|"pt"|"rr";
  originalJson: string;
  onResult: (json: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"quick"|"augmented"|"prompt-guided">("quick");
  const [loading, setLoading] = useState(false);
  const [prompt, setPrompt] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (reason: "quick"|"augmented"|"prompt-guided") => {
    try {
      setLoading(true);
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("reason", reason);
      fd.append("original_json", originalJson);
      if (reason === "prompt-guided") fd.append("user_prompt", prompt);
      if (reason === "augmented" && fileRef.current?.files?.length) {
        Array.from(fileRef.current.files).forEach(f => fd.append("extra_files", f));
      }
      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL!;
      const res = await fetch(`${baseUrl}/api/slide-review/rerun`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      onResult(data.result);
      setOpen(false);
    } catch (e) {
      console.error(e);
      alert("Rerun thất bại");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        className="px-2 py-1 rounded border hover:bg-gray-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
        onClick={() => setOpen(true)}
      >
        <RotateCcw className="w-4 h-4" /> Rerun
      </button>

      {open && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-md bg-white dark:bg-zinc-900 shadow-xl">
            <div className="flex items-center justify-between p-4 border-b">
              <div className="font-semibold">Rerun – {kind.toUpperCase()}</div>
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-zinc-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Tabs */}
              <div className="flex border rounded overflow-hidden w-full">
                {(["quick","augmented","prompt-guided"] as const).map(k => (
                  <button
                    key={k}
                    className={`flex-1 px-3 py-2 text-sm ${tab===k ? "bg-indigo-600 text-white" : "hover:bg-gray-50 dark:hover:bg-zinc-800"}`}
                    onClick={() => setTab(k)}
                  >
                    {k.replace("-", " ")}
                  </button>
                ))}
              </div>

              {tab === "quick" && (
                <div className="text-sm text-gray-600">
                  Tạo lại phần hiện tại, giữ nguyên input ban đầu.
                </div>
              )}

              {tab === "augmented" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Upload thêm PDF (tuỳ chọn)</label>
                  <input ref={fileRef} type="file" multiple accept=".pdf" />
                  <p className="text-xs text-gray-500">
                    Nếu không chọn file, hệ thống vẫn chạy với dữ kiện cũ.
                  </p>
                </div>
              )}

              {tab === "prompt-guided" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Prompt bổ sung</label>
                  <textarea
                    rows={5}
                    value={prompt}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>)=>setPrompt(e.target.value)}
                    placeholder="VD: Bổ sung ví dụ thực tế cho Section 2; tăng tỉ lệ câu hard."
                    className="w-full rounded border p-2 bg-white dark:bg-zinc-900"
                  />
                </div>
              )}
            </div>

            <div className="p-4 border-t">
              <button
                disabled={loading}
                onClick={() => submit(tab)}
                className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 inline-flex items-center"
              >
                {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Rerun
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
