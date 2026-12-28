"use client";

import React from "react";
import { CheckCircle2, Info, AlertTriangle, AlertCircle, X } from "lucide-react";

interface ToastProps {
  message: string;
  type?: "success" | "info" | "warning" | "error";
  onDismiss?: () => void;
}

export function Toast({ message, type = "info", onDismiss }: ToastProps) {
  const styles = {
    success:
      "border-[#C6F52A]/40 bg-[#EBF7B8]/70 text-[#263600] dark:border-[#C6F52A]/35 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]",
    info:
      "border-[#CFD4D0] bg-[#ECEEEC] text-[#181C19] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#D6DBD7]",
    warning:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-[#EAB308]/35 dark:bg-[#EAB308]/10 dark:text-[#FACC15]",
    error:
      "border-rose-300 bg-rose-50 text-rose-900 dark:border-[#FF5C5C]/35 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A]",
  }[type];

  const Icon = {
    success: CheckCircle2,
    info: Info,
    warning: AlertTriangle,
    error: AlertCircle,
  }[type];

  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
