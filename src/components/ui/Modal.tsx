"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  maxWidthClass = "max-w-2xl",
  children,
  footer,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-lg border border-[#D4D8D5] bg-white shadow-2xl dark:border-[#292D2A] dark:bg-[#0D100E] ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E9E6] px-5 py-4 sm:px-6 dark:border-[#292D2A]">
          <div>
            <h2
              id="modal-title"
              className="text-base font-semibold text-[#111512] dark:text-[#F5F5F5]"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#6E7470] transition-colors hover:bg-[#ECEEEC] hover:text-[#111512] dark:hover:bg-[#171C19] dark:hover:text-[#F5F5F5] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {children}
        </div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[#E6E9E6] bg-[#F6F7F6] px-5 py-3.5 sm:px-6 dark:border-[#292D2A] dark:bg-[#0A0D0B]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
