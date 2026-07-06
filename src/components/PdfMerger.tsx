"use client";

import { useCallback, useRef, useState } from "react";

const MAX_FILES = 100;

interface PickedFile {
  id: string;
  file: File;
}

export default function PdfMerger() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isMerging, setIsMerging] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      setError(null);

      const incomingArr = Array.from(incoming);
      const nonPdf = incomingArr.filter(
        (f) => f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")
      );
      if (nonPdf.length > 0) {
        setError(`Only PDF files are allowed. Ignored: ${nonPdf.map((f) => f.name).join(", ")}`);
      }

      const pdfOnly = incomingArr.filter(
        (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
      );

      setFiles((prev) => {
        const combined = [
          ...prev,
          ...pdfOnly.map((file) => ({
            id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
            file,
          })),
        ];

        if (combined.length > MAX_FILES) {
          setError(`You can merge a maximum of ${MAX_FILES} PDFs. Extra files were not added.`);
          return combined.slice(0, MAX_FILES);
        }
        return combined;
      });
    },
    []
  );

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
  }

  function removeFile(id: string) {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  function moveFile(index: number, direction: -1 | 1) {
    setFiles((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function clearAll() {
    setFiles([]);
    setError(null);
  }

  async function handleMerge() {
    if (files.length === 0) {
      setError("Add at least one PDF to merge.");
      return;
    }

    setIsMerging(true);
    setError(null);

    try {
      const formData = new FormData();
      files.forEach(({ file }) => formData.append("files", file));

      const res = await fetch("/api/merge", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Failed to merge PDFs" }));
        throw new Error(data.error ?? "Failed to merge PDFs");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "merged.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to merge PDFs");
    } finally {
      setIsMerging(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
          isDragging ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-white hover:border-indigo-400"
        }`}
      >
        <p className="text-base font-medium text-slate-700">
          Drag & drop PDFs here, or click to browse
        </p>
        <p className="mt-1 text-sm text-slate-500">Up to {MAX_FILES} files per merge</p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={handleInputChange}
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {files.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <span className="text-sm font-medium text-slate-700">
              {files.length} / {MAX_FILES} files selected
            </span>
            <button onClick={clearAll} className="text-sm text-red-600 hover:underline">
              Clear all
            </button>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {files.map(({ id, file }, index) => (
              <li key={id} className="flex items-center justify-between gap-3 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-800">
                    {index + 1}. {file.name}
                  </p>
                  <p className="text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => moveFile(index, -1)}
                    disabled={index === 0}
                    className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => moveFile(index, 1)}
                    disabled={index === files.length - 1}
                    className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => removeFile(id)}
                    className="rounded px-2 py-1 text-sm text-red-500 hover:bg-red-50"
                    aria-label="Remove file"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        onClick={handleMerge}
        disabled={isMerging || files.length === 0}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
      >
        {isMerging ? "Merging..." : `Merge ${files.length || ""} PDF${files.length === 1 ? "" : "s"}`.trim()}
      </button>
    </div>
  );
}
