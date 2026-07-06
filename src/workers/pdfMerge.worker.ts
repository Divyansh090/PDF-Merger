import { PDFDocument } from "pdf-lib";

export interface WorkerFileInput {
  name: string;
  buffer: ArrayBuffer;
}

export type WorkerRequest = {
  type: "merge";
  files: WorkerFileInput[];
};

export type WorkerResponse =
  | { type: "progress"; current: number; total: number; fileName: string }
  | { type: "done"; buffer: ArrayBuffer }
  | { type: "error"; message: string };

const ctx = self as unknown as Worker;

ctx.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const { files } = e.data;

  try {
    const mergedPdf = await PDFDocument.create();
    const total = files.length;

    for (let i = 0; i < total; i++) {
      const { name, buffer } = files[i];

      let sourcePdf;
      try {
        sourcePdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
      } catch {
        ctx.postMessage({
          type: "error",
          message: `Could not read "${name}". It may be corrupted or password-protected.`,
        } satisfies WorkerResponse);
        return;
      }

      const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));

      ctx.postMessage({
        type: "progress",
        current: i + 1,
        total,
        fileName: name,
      } satisfies WorkerResponse);
    }

    const mergedBytes = await mergedPdf.save();
    // Slice out a plain ArrayBuffer we can transfer back with zero copy.
    const outBuffer = mergedBytes.buffer.slice(
      mergedBytes.byteOffset,
      mergedBytes.byteOffset + mergedBytes.byteLength
    ) as ArrayBuffer;

    ctx.postMessage({ type: "done", buffer: outBuffer } satisfies WorkerResponse, [outBuffer]);
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : "Failed to merge PDFs",
    } satisfies WorkerResponse);
  }
};

export {};