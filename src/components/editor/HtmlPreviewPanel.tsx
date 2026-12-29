"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  MonitorPlay,
  RotateCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  parsePreviewRuntimeError,
  PreviewRuntimeErrorPayload,
} from "@/lib/editor/htmlPreview";
import { Button } from "@/components/ui/Button";

export interface HtmlPreviewSnapshot {
  srcDoc: string;
  version: number;
  ranAt: string;
  fileName: string;
}

interface HtmlPreviewPanelProps {
  snapshot: HtmlPreviewSnapshot | null;
  errorMessage: string | null;
  onRefresh: () => void;
  onClear: () => void;
}

export function HtmlPreviewPanel({
  snapshot,
  errorMessage,
  onRefresh,
  onClear,
}: HtmlPreviewPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [runtimeError, setRuntimeError] =
    useState<PreviewRuntimeErrorPayload | null>(null);

  // Reset runtime errors whenever a new snapshot renders or preview clears
  useEffect(() => {
    setRuntimeError(null);
  }, [snapshot?.version]);

  // Listen for runtime error reports strictly from our own opaque-origin iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current) return;
      if (event.source !== iframeRef.current.contentWindow) return;

      const parsed = parsePreviewRuntimeError(event.origin, event.data);
      if (parsed) {
        setRuntimeError(parsed);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const ranTimeLabel = snapshot
    ? new Date(snapshot.ranAt).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9E6] bg-[#F6F7F6] px-4 py-2.5 dark:border-[#292D2A] dark:bg-[#0F1310]">
        <div className="flex min-w-0 items-center gap-2">
          <MonitorPlay className="h-4 w-4 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
          <span className="truncate text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
            Live Preview
          </span>
          <span
            className="inline-flex items-center gap-1 rounded border border-[#9EC61F]/60 bg-[#EBF7B8]/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#263600] dark:border-[#C6F52A]/35 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]"
            title="Rendered inside an isolated sandboxed iframe with outbound network requests blocked"
          >
            <ShieldCheck className="h-3 w-3" />
            Sandboxed
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh Preview"
            title="Re-render preview with the latest editor HTML"
            className="inline-flex items-center gap-1 rounded border border-[#D4D8D5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#181C19] transition-colors hover:border-[#A0A5A1] hover:bg-[#ECEEEC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:border-[#3A403C] dark:hover:bg-[#171C19] cursor-pointer"
          >
            <RotateCw className="h-3 w-3" />
            Refresh Preview
          </button>

          {snapshot && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear Preview"
              title="Clear rendered preview"
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#5E645F] transition-colors hover:bg-rose-50 hover:text-[#E5484D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:text-[#A0A5A1] dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Inline Validation Error */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Runtime Error Banner */}
      {runtimeError && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-words font-mono text-[11px]">
              Preview script error
              {runtimeError.line ? ` (line ${runtimeError.line})` : ""}:{" "}
              {runtimeError.message}
            </span>
          </div>
          <button
            type="button"
            aria-label="Dismiss preview error"
            onClick={() => setRuntimeError(null)}
            className="rounded p-0.5 hover:bg-amber-200/60 dark:hover:bg-[#EAB308]/20 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Preview Surface */}
      {snapshot ? (
        <div className="relative bg-white">
          <iframe
            ref={iframeRef}
            key={snapshot.version}
            title={`Sandboxed HTML Live Preview: ${snapshot.fileName}`}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={snapshot.srcDoc}
            className="h-[420px] w-full border-0 bg-white"
          />
        </div>
      ) : (
        <div className="flex h-[420px] flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DCDFD9] bg-[#F6F7F6] dark:border-[#292D2A] dark:bg-[#121614]">
            <MonitorPlay className="h-5 w-5 text-[#4D6B00] dark:text-[#C6F52A]" />
          </div>
          <div className="max-w-xs space-y-1">
            <p className="text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              Ready to preview HTML
            </p>
            <p className="text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
              Click <strong className="text-[#111512] dark:text-[#F5F5F5]">Run HTML</strong>{" "}
              beside Analyze Code to render your HTML, CSS, and client-side
              JavaScript safely inside a sandboxed preview.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={onRefresh}>
            Run HTML
          </Button>
          <p className="max-w-xs text-[11px] text-[#6E7470] dark:text-[#8E948F]">
            Updates only on Run HTML or Refresh Preview. Cookies, auth tokens,
            popups, and outbound network requests are blocked.
          </p>
        </div>
      )}

      {/* Footer Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E9E6] bg-[#F6F7F6] px-4 py-2 font-mono text-[11px] text-[#6E7470] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#A0A5A1]">
        <span>
          {snapshot && ranTimeLabel
            ? `Last run: ${ranTimeLabel}`
            : "Not yet executed"}
        </span>
        <span>sandbox=&quot;allow-scripts&quot; · network blocked</span>
      </div>
    </div>
  );
}
