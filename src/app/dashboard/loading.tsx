import React from "react";

export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="space-y-6 animate-pulse"
    >
      <div className="rounded-lg border border-[#DCDFD9] bg-white p-5 dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div className="h-5 w-48 rounded bg-[#E6E9E6] dark:bg-[#1A1F1C]" />
        <div className="mt-2 h-3.5 w-72 max-w-full rounded bg-[#ECEEEC] dark:bg-[#151A17]" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-lg border border-[#DCDFD9] bg-white p-5 dark:border-[#292D2A] dark:bg-[#0D100E]"
          >
            <div className="h-3 w-24 rounded bg-[#E6E9E6] dark:bg-[#1A1F1C]" />
            <div className="mt-3 h-7 w-16 rounded bg-[#ECEEEC] dark:bg-[#151A17]" />
          </div>
        ))}
      </div>

      <div className="h-64 rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]" />
      <span className="sr-only">Loading dashboard content...</span>
    </div>
  );
}
