import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { PDFDocument } from "pdf-lib";
import { authOptions } from "@/lib/auth";

const MAX_FILES = 100;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ error: "No files were uploaded" }, { status: 400 });
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `You can merge a maximum of ${MAX_FILES} PDFs at once` },
        { status: 400 }
      );
    }

    const nonPdf = files.find(
      (f) => f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")
    );
    if (nonPdf) {
      return NextResponse.json(
        { error: `"${nonPdf.name}" is not a PDF file` },
        { status: 400 }
      );
    }

    const mergedPdf = await PDFDocument.create();

    for (const file of files) {
      const arrayBuffer = await file.arrayBuffer();
      let sourcePdf;
      try {
        sourcePdf = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      } catch {
        return NextResponse.json(
          { error: `Could not read "${file.name}". It may be corrupted or password-protected.` },
          { status: 400 }
        );
      }
      const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const mergedBytes = await mergedPdf.save();

    return new NextResponse(Buffer.from(mergedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="merged.pdf"`,
      },
    });
  } catch (err) {
    console.error("Merge error:", err);
    return NextResponse.json({ error: "Failed to merge PDFs. Please try again." }, { status: 500 });
  }
}
