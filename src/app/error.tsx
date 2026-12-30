"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F7F6] px-6 py-16 text-[#111512] dark:bg-[#080A09] dark:text-[#F5F5F5]">
      <div className="w-full max-w-md rounded-lg border border-[#DCDFD9] bg-white p-7 text-center shadow-sm dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
          <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-[#FF7A7A]" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-[#5E645F] dark:text-[#A0A5A1]">
          An unexpected error occurred while rendering this page. Your saved
          code reviews and account data are safe.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[11px] text-[#6E7470] dark:text-[#8E948F]">
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C6F52A] px-4 py-2 text-xs font-semibold text-[#080A09] transition-colors hover:bg-[#d3fa4b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D8D5] bg-white px-4 py-2 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#171C19]"
          >
            <Home className="h-3.5 w-3.5" />
            Go Home
          </Link>
        </div>
      </div>
    </main>
  );
}
