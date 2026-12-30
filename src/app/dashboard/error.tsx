"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, LayoutDashboard, RotateCcw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-lg flex-col items-center rounded-lg border border-[#DCDFD9] bg-white px-6 py-10 text-center dark:border-[#292D2A] dark:bg-[#0D100E]"
    >
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
        <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-[#FF7A7A]" />
      </div>
      <h2 className="text-base font-semibold tracking-tight text-[#111512] dark:text-[#F5F5F5]">
        Unable to load this dashboard view
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
        A temporary error interrupted loading. Your submissions and review
        history remain safely stored.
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
          Retry
        </button>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D8D5] bg-white px-4 py-2 text-xs font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#171C19]"
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          Back to Overview
        </Link>
      </div>
    </div>
  );
}
