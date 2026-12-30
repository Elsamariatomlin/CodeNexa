"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-[#080A09] px-6 py-16 font-sans text-[#F5F5F5] antialiased">
        <div className="w-full max-w-md rounded-lg border border-[#292D2A] bg-[#0D100E] p-7 text-center">
          <h1 className="text-lg font-semibold tracking-tight">
            Application Error
          </h1>
          <p className="mt-2 text-sm text-[#A0A5A1]">
            CodeNexa encountered a critical error while loading. Please retry to
            restore your session.
          </p>
          {error.digest && (
            <p className="mt-3 font-mono text-[11px] text-[#8E948F]">
              Reference: {error.digest}
            </p>
          )}
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-md bg-[#C6F52A] px-4 py-2 text-xs font-semibold text-[#080A09] transition-colors hover:bg-[#d3fa4b] cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
