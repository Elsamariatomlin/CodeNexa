import React from "react";
import Link from "next/link";
import { FileQuestion, Home, LayoutDashboard } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F7F6] px-6 py-16 text-[#111512] dark:bg-[#080A09] dark:text-[#F5F5F5]">
      <div className="w-full max-w-md rounded-lg border border-[#DCDFD9] bg-white p-7 text-center shadow-sm dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#9EC61F]/60 bg-[#EBF7B8]/70 dark:border-[#C6F52A]/35 dark:bg-[#C6F52A]/10">
          <FileQuestion className="h-5 w-5 text-[#4D6B00] dark:text-[#C6F52A]" />
        </div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#4D6B00] dark:text-[#C6F52A]">
          404
        </p>
        <h1 className="mt-1 text-lg font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[#5E645F] dark:text-[#A0A5A1]">
          The page you requested does not exist or may have been moved.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C6F52A] px-4 py-2 text-xs font-semibold text-[#080A09] transition-colors hover:bg-[#d3fa4b]"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Open Dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D8D5] bg-white px-4 py-2 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#171C19]"
          >
            <Home className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
