"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Check,
  Code2,
  Copy,
  History,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { AnalysisLanguage, LANGUAGE_DESCRIPTORS } from "@/lib/analysis/types";
import { normalizeAndValidateFileName } from "@/lib/editor/draftHelpers";
import { useTheme } from "@/context/ThemeContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";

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
  onSaveDraft: () => void;
  onRestoreDraft?: () => void;
  isDirty?: boolean;
  hasSavedDraft?: boolean;
  lastSavedAt?: string | null;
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
  onSaveDraft,
  onRestoreDraft,
  isDirty = false,
  hasSavedDraft = false,
  lastSavedAt = null,
  jumpToTarget,
}: CodeEditorPanelProps) {
  const { theme, editorFontSize } = useTheme();
  const [copied, setCopied] = useState(false);
  const [usePlainEditor, setUsePlainEditor] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameInput, setRenameInput] = useState(fileName);
  const [renameError, setRenameError] = useState<string | null>(null);
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const renameButtonRef = useRef<HTMLButtonElement | null>(null);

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

  const openRenameDialog = () => {
    setRenameInput(fileName);
    setRenameError(null);
    setRenameOpen(true);
  };

  const handleConfirmRename = (e: React.FormEvent) => {
    e.preventDefault();
    const result = normalizeAndValidateFileName(renameInput, language);
    if (!result.ok) {
      setRenameError(result.error);
      return;
    }
    onFileNameChange(result.fileName);
    setRenameOpen(false);
    setRenameError(null);
  };

  const savedTimeLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="overflow-hidden rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Editor Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9E6] bg-[#F6F7F6] px-4 py-2.5 dark:border-[#292D2A] dark:bg-[#0F1310]">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
          <span
            className="max-w-[180px] truncate font-mono text-xs font-medium text-[#111512] sm:max-w-[240px] dark:text-[#F5F5F5]"
            title={fileName}
          >
            {fileName || `untitled${descriptor.defaultExtension}`}
          </span>

          <button
            ref={renameButtonRef}
            type="button"
            onClick={openRenameDialog}
            aria-label={`Rename ${fileName}`}
            title="Rename file"
            className="inline-flex items-center gap-1 rounded border border-[#D4D8D5] bg-white px-2 py-1 text-[11px] font-medium text-[#181C19] transition-colors hover:border-[#A0A5A1] hover:bg-[#ECEEEC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:border-[#3A403C] dark:hover:bg-[#171C19] cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            Rename
          </button>

          <button
            type="button"
            onClick={onSaveDraft}
            aria-label="Save local draft"
            title="Save current code, filename, and language as a local browser draft"
            className="inline-flex items-center gap-1 rounded border border-[#9EC61F] bg-[#EBF7B8]/70 px-2 py-1 text-[11px] font-semibold text-[#263600] transition-colors hover:bg-[#C6F52A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:border-[#C6F52A]/45 dark:bg-[#C6F52A]/12 dark:text-[#C6F52A] dark:hover:bg-[#C6F52A]/20 cursor-pointer"
          >
            <Save className="h-3 w-3" />
            Save
          </button>

          <Badge variant={language}>{descriptor.label}</Badge>

          <span
            role="status"
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-medium ${
              isDirty
                ? "text-amber-700 dark:text-[#FACC15]"
                : "text-[#4D6B00] dark:text-[#C6F52A]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isDirty ? "bg-amber-500 dark:bg-[#FACC15]" : "bg-[#6B9100] dark:bg-[#C6F52A]"
              }`}
              aria-hidden="true"
            />
            {isDirty ? "Unsaved" : "Saved"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasSavedDraft && onRestoreDraft && (
            <button
              type="button"
              onClick={onRestoreDraft}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#4D6B00] transition-colors hover:bg-[#EBF7B8]/60 dark:text-[#C6F52A] dark:hover:bg-[#C6F52A]/10 cursor-pointer"
              title="Restore last saved local draft"
            >
              <History className="h-3.5 w-3.5" />
              Restore Draft
            </button>
          )}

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
            id="plain-code-editor"
            name="sourceCode"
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
        <div className="flex flex-wrap items-center gap-3">
          <span>{lineCount} lines</span>
          <span>{charCount} chars</span>
          <span>UTF-8</span>
          {savedTimeLabel && <span>Draft saved {savedTimeLabel}</span>}
        </div>
        <span>
          Editor font: {editorFontSize}px ·{" "}
          {usePlainEditor ? "Plain Text" : "Monaco Editor"}
        </span>
      </div>

      {/* Rename File Dialog */}
      <Modal
        open={renameOpen}
        onClose={() => {
          setRenameOpen(false);
          setRenameError(null);
        }}
        returnFocusRef={renameButtonRef}
        title="Rename source file"
        description={`Valid extensions for ${descriptor.label}: ${descriptor.extensions.join(
          ", "
        )}. Mismatched extensions are updated to ${descriptor.defaultExtension}.`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRenameOpen(false);
                setRenameError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="codenexa-rename-form"
            >
              Rename File
            </Button>
          </>
        }
      >
        <form
          id="codenexa-rename-form"
          onSubmit={handleConfirmRename}
          className="space-y-2"
        >
          <Input
            id="rename-file-input"
            name="fileName"
            label="New file name"
            autoFocus
            value={renameInput}
            onChange={(e) => {
              setRenameInput(e.target.value);
              if (renameError) setRenameError(null);
            }}
            placeholder={`myFile${descriptor.defaultExtension}`}
            error={renameError ?? undefined}
            autoComplete="off"
          />
        </form>
      </Modal>
    </div>
  );
}
