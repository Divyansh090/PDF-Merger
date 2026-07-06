import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Navbar from "@/components/Navbar";
import PdfMerger from "@/components/PdfMerger";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  return (
    <main className="min-h-screen bg-slate-50">
      <Navbar userName={session.user.name ?? session.user.email ?? "there"} />
      <div className="px-4 py-10">
        <h1 className="mb-2 text-center text-2xl font-bold">Merge your PDFs</h1>
        <p className="mb-8 text-center text-sm text-slate-600">
          Select or drop up to 100 PDF files, arrange the order, then merge.
        </p>
        <PdfMerger />
      </div>
    </main>
  );
}
