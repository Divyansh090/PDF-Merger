"use client";

import { signOut } from "next-auth/react";

export default function Navbar({ userName }: { userName: string }) {
  return (
    <nav className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
      <span className="text-lg font-semibold">PDF Merger</span>
      <div className="flex items-center gap-4">
        <span className="text-sm text-slate-600">Hi, {userName}</span>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
