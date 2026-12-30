"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  maxWidthClass = "max-w-2xl",
  returnFocusRef,
  children,
  footer,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;

    const activeAtOpen = document.activeElement;
    previousFocusRef.current =
      returnFocusRef?.current ??
      (activeAtOpen instanceof HTMLElement &&
      !dialogRef.current?.contains(activeAtOpen)
        ? activeAtOpen
        : null);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move initial focus inside dialog unless a child requested autoFocus
    const timer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      if (!container.contains(document.activeElement)) {
        const firstFocusable =
          container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        (firstFocusable ?? container).focus();
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);

      if (focusable.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const target = previousFocusRef.current;
      if (target && target.isConnected) {
        target.focus();
      }
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-lg border border-[#D4D8D5] bg-white shadow-2xl outline-none dark:border-[#292D2A] dark:bg-[#0D100E] ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E6E9E6] px-5 py-4 sm:px-6 dark:border-[#292D2A]">
          <div>
            <h2
              id={titleId}
              className="text-base font-semibold text-[#111512] dark:text-[#F5F5F5]"
            >
              {title}
            </h2>
            {description && (
              <p
                id={descriptionId}
                className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]"
              >
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#6E7470] transition-colors hover:bg-[#ECEEEC] hover:text-[#111512] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:hover:bg-[#171C19] dark:hover:text-[#F5F5F5] cursor-pointer"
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
