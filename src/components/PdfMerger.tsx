"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkerRequest, WorkerResponse } from "@/workers/pdfMerge.worker";

const MAX_FILES = 100;

interface PickedFile {
  id: string;
  file: File;
}

type Phase = "idle" | "reading" | "merging" | "done" | "error";

export default function PdfMerger() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<{ current: number; total: number; fileName: string } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);

  // Always terminate any in-flight worker if the component unmounts mid-merge.
  useEffect(() => {
    return () => workerRef.current?.terminate();
  }, []);

  const addFiles = useCallback((incoming: FileList | File[]) => {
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
  }, []);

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
    if (phase === "reading" || phase === "merging") return; // don't allow clearing mid-merge
    setFiles([]);
    setError(null);
    setPhase("idle");
    setProgress(null);
  }

  async function handleMerge() {
    if (files.length === 0) {
      setError("Add at least one PDF to merge.");
      return;
    }

    setError(null);
    setProgress(null);
    setPhase("reading");

    try {
      // Reading files into memory happens on the main thread (fast, I/O bound),
      // then the actual CPU-heavy merge runs in a Web Worker so the page never
      // freezes or looks like it's stuck, even for large batches.
      const fileInputs = await Promise.all(
        files.map(async ({ file }) => ({
          name: file.name,
          buffer: await file.arrayBuffer(),
        }))
      );

      setPhase("merging");
      setProgress({ current: 0, total: fileInputs.length, fileName: "" });

      const worker = new Worker(new URL("../workers/pdfMerge.worker.ts", import.meta.url));
      workerRef.current = worker;

      const transferList = fileInputs.map((f) => f.buffer);

      const mergedBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
          const msg = e.data;
          if (msg.type === "progress") {
            setProgress({ current: msg.current, total: msg.total, fileName: msg.fileName });
          } else if (msg.type === "done") {
            resolve(msg.buffer);
          } else if (msg.type === "error") {
            reject(new Error(msg.message));
          }
        };
        worker.onerror = (e) => reject(new Error(e.message || "Worker crashed unexpectedly"));

        const request: WorkerRequest = { type: "merge", files: fileInputs };
        worker.postMessage(request, transferList);
      });

      worker.terminate();
      workerRef.current = null;

      const blob = new Blob([mergedBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "merged.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setPhase("done");
    } catch (err) {
      workerRef.current?.terminate();
      workerRef.current = null;
      setError(err instanceof Error ? err.message : "Failed to merge PDFs");
      setPhase("error");
    }
  }

  const isBusy = phase === "reading" || phase === "merging";
  const percent = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div
        onDragOver={(e) => {
          if (isBusy) return;
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          if (isBusy) return;
          handleDrop(e);
        }}
        onClick={() => !isBusy && inputRef.current?.click()}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
          isBusy ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60" : "cursor-pointer border-slate-300 bg-white hover:border-indigo-400"
        } ${isDragging ? "border-indigo-500 bg-indigo-50" : ""}`}
      >
        <p className="text-base font-medium text-slate-700">
          Drag & drop PDFs here, or click to browse
        </p>
        <p className="mt-1 text-sm text-slate-500">Up to {MAX_FILES} files per merge · merged entirely in your browser</p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          disabled={isBusy}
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
            <button
              onClick={clearAll}
              disabled={isBusy}
              className="text-sm text-red-600 hover:underline disabled:opacity-40"
            >
              Clear all
            </button>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {files.map(({ id, file }, index) => {
              const isCurrent = isBusy && progress && progress.fileName === file.name;
              const isProcessed = isBusy && progress && index < progress.current;
              return (
                <li
                  key={id}
                  className={`flex items-center justify-between gap-3 px-4 py-2 ${
                    isCurrent ? "bg-indigo-50" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-slate-800">
                      {isProcessed ? "✓ " : ""}
                      {index + 1}. {file.name}
                    </p>
                    <p className="text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                  {!isBusy && (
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
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isBusy && (
        <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-4">
          <div className="flex items-center justify-between text-sm font-medium text-indigo-800">
            <span>
              {phase === "reading"
                ? "Reading files…"
                : `Merging ${progress?.current ?? 0} of ${progress?.total ?? files.length}…`}
            </span>
            {phase === "merging" && <span>{percent}%</span>}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-200"
              style={{ width: phase === "reading" ? "8%" : `${Math.max(percent, 4)}%` }}
            />
          </div>
          {progress?.fileName && phase === "merging" && (
            <p className="truncate text-xs text-indigo-600">Currently processing: {progress.fileName}</p>
          )}
          <p className="text-xs text-indigo-500">
            This runs in your browser — larger batches take longer but the page stays responsive.
          </p>
        </div>
      )}

      <button
        onClick={handleMerge}
        disabled={isBusy || files.length === 0}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
      >
        {isBusy
          ? "Working…"
          : `Merge ${files.length || ""} PDF${files.length === 1 ? "" : "s"}`.trim()}
      </button>
    </div>
  );
}