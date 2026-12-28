"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Check, Copy, RotateCcw, Trash2, Code2 } from "lucide-react";
import { AnalysisLanguage, LANGUAGE_DESCRIPTORS } from "@/lib/analysis/types";
import { useTheme } from "@/context/ThemeContext";
import { Badge } from "@/components/ui/Badge";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center bg-[#F6F7F6] font-mono text-xs text-[#6E7470] dark:bg-[#080A09] dark:text-[#A0A5A1]">
      Loading Monaco Editor...
    </div>
  ),
});

interface MonacoEditorInstance {
  revealLineInCenter: (lineNumber: number) => void;
  setPosition: (pos: { lineNumber: number; column: number }) => void;
  focus: () => void;
}

export interface EditorJumpTarget {
  line: number;
  column: number;
  nonce: number;
}

interface CodeEditorPanelProps {
  code: string;
  onChange: (value: string) => void;
  language: AnalysisLanguage;
  fileName: string;
  onFileNameChange: (name: string) => void;
  onLoadSample: () => void;
  onClear: () => void;
  jumpToTarget?: EditorJumpTarget | null;
}

export function CodeEditorPanel({
  code,
  onChange,
  language,
  fileName,
  onFileNameChange,
  onLoadSample,
  onClear,
  jumpToTarget,
}: CodeEditorPanelProps) {
  const { theme, editorFontSize } = useTheme();
  const [copied, setCopied] = useState(false);
  const [usePlainEditor, setUsePlainEditor] = useState(false);
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const descriptor = LANGUAGE_DESCRIPTORS[language];
  const lineCount = code ? code.split("\n").length : 0;
  const charCount = code.length;

  useEffect(() => {
    if (!jumpToTarget) return;
    if (!usePlainEditor && editorRef.current) {
      editorRef.current.revealLineInCenter(jumpToTarget.line);
      editorRef.current.setPosition({
        lineNumber: jumpToTarget.line,
        column: Math.max(1, jumpToTarget.column),
      });
      editorRef.current.focus();
    } else if (usePlainEditor && textareaRef.current) {
      const lines = code.split("\n");
      let offset = 0;
      for (let i = 0; i < Math.min(jumpToTarget.line - 1, lines.length); i++) {
        offset += (lines[i]?.length ?? 0) + 1;
      }
      offset += Math.max(0, jumpToTarget.column - 1);
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(offset, offset);
    }
  }, [jumpToTarget, usePlainEditor, code]);

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Editor Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9E6] bg-[#F6F7F6] px-4 py-2.5 dark:border-[#292D2A] dark:bg-[#0F1310]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Code2 className="h-4 w-4 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
          <input
            type="text"
            aria-label="Source file name"
            value={fileName}
            onChange={(e) => onFileNameChange(e.target.value)}
            placeholder={`untitled${descriptor.defaultExtension}`}
            className="w-44 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs font-medium text-[#111512] transition-colors hover:border-[#CFD4D0] focus:border-[#C6F52A] focus:bg-white focus:outline-none sm:w-56 dark:text-[#F5F5F5] dark:hover:border-[#292D2A] dark:focus:bg-[#080A09]"
          />
          <Badge variant={language}>{descriptor.label}</Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUsePlainEditor((prev) => !prev)}
            className="rounded px-2 py-1 text-xs font-medium text-[#5E645F] transition-colors hover:bg-[#E6E9E6] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:bg-[#171C19] dark:hover:text-[#F5F5F5] cursor-pointer"
            title="Switch between Monaco and Plain Text mode"
          >
            {usePlainEditor ? "Monaco Mode" : "Plain Mode"}
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#5E645F] transition-colors hover:bg-[#E6E9E6] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:bg-[#171C19] dark:hover:text-[#F5F5F5] cursor-pointer"
            title="Reset to sample code for this language"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Sample
          </button>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!code}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#5E645F] transition-colors hover:bg-[#E6E9E6] hover:text-[#111512] disabled:opacity-40 dark:text-[#A0A5A1] dark:hover:bg-[#171C19] dark:hover:text-[#F5F5F5] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#4D6B00] dark:text-[#C6F52A]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={!code}
            aria-label="Clear code editor"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#5E645F] transition-colors hover:bg-rose-50 hover:text-[#E5484D] disabled:opacity-40 dark:text-[#A0A5A1] dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      <div className="relative">
        {usePlainEditor ? (
          <textarea
            ref={textareaRef}
            aria-label="Code input editor"
            value={code}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            placeholder={`Paste your ${descriptor.label} code here...`}
            style={{ fontSize: `${editorFontSize}px` }}
            className="h-[420px] w-full resize-y bg-white p-4 font-mono leading-relaxed text-[#111512] focus:outline-none dark:bg-[#080A09] dark:text-[#F5F5F5]"
          />
        ) : (
          <MonacoEditor
            height="420px"
            language={descriptor.monacoId}
            theme={theme === "dark" ? "vs-dark" : "vs-light"}
            value={code}
            onChange={(val) => onChange(val ?? "")}
            onMount={(editor) => {
              editorRef.current = editor as unknown as MonacoEditorInstance;
            }}
            options={{
              minimap: { enabled: false },
              fontSize: editorFontSize,
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              wordWrap: "on",
              automaticLayout: true,
              padding: { top: 14, bottom: 14 },
              tabSize: descriptor.tabSize,
              renderLineHighlight: "line",
            }}
          />
        )}
      </div>

      {/* Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E9E6] bg-[#F6F7F6] px-4 py-2 font-mono text-[11px] text-[#6E7470] dark:border-[#292D2A] dark:bg-[#0F1310] dark:text-[#A0A5A1]">
        <div className="flex items-center gap-3">
          <span>{lineCount} lines</span>
          <span>{charCount} chars</span>
          <span>UTF-8</span>
        </div>
        <span>
          Editor font: {editorFontSize}px ·{" "}
          {usePlainEditor ? "Plain Text" : "Monaco Editor"}
        </span>
      </div>
    </div>
  );
}
