"use client";

import React, { useRef, useState } from "react";
import { Upload, FileCode2, AlertCircle, CheckCircle2 } from "lucide-react";
import { AnalysisLanguage, LANGUAGE_DESCRIPTORS } from "@/lib/analysis/types";
import {
  ALLOWED_EXTENSIONS,
  EXTENSION_TO_LANGUAGE,
  MAX_SOURCE_BYTES,
  extractFileExtension,
} from "@/lib/analysis/validation";
import { Button } from "@/components/ui/Button";

interface FileUploadZoneProps {
  onFileLoaded: (payload: {
    file: File;
    fileName: string;
    content: string;
    language: AnalysisLanguage;
    sizeBytes: number;
  }) => void;
}

export function FileUploadZone({ onFileLoaded }: FileUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedMeta, setUploadedMeta] = useState<{
    name: string;
    sizeKb: string;
    language: AnalysisLanguage;
  } | null>(null);

  const processFile = (file: File) => {
    setError(null);

    const extension = extractFileExtension(file.name);
    const detectedLanguage = EXTENSION_TO_LANGUAGE[extension];

    if (!detectedLanguage) {
      setError(
        `Unsupported file format "${extension || "unknown"}". Supported formats: ${ALLOWED_EXTENSIONS.join(", ")}.`
      );
      return;
    }

    if (file.size === 0) {
      setError(
        "The selected file is empty. Please choose a non-empty source file."
      );
      return;
    }

    if (file.size > MAX_SOURCE_BYTES) {
      setError(
        `File exceeds the ${Math.round(MAX_SOURCE_BYTES / 1024)} KB limit (${(
          file.size / 1024
        ).toFixed(1)} KB selected). Server validation also enforces this limit.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      if (content.includes("\0")) {
        setError(
          "Binary file content detected. Please upload a plain UTF-8 source file."
        );
        return;
      }

      setUploadedMeta({
        name: file.name,
        sizeKb: (file.size / 1024).toFixed(1),
        language: detectedLanguage,
      });
      onFileLoaded({
        file,
        fileName: file.name,
        content,
        language: detectedLanguage,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => {
      setError("Unable to read the selected file. Please try again.");
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${
          dragging
            ? "border-[#C6F52A] bg-[#C6F52A]/10"
            : "border-[#CFD4D0] bg-[#F6F7F6] hover:border-[#A0A5A1] dark:border-[#292D2A] dark:bg-[#0D100E] dark:hover:border-[#3A403C]"
        }`}
      >
        <input
          ref={inputRef}
          id="source-file-upload"
          name="sourceFile"
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload source code file"
        />

        <div className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#DCDFD9] bg-white text-[#4D6B00] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#C6F52A]">
          <Upload className="h-5 w-5" />
        </div>

        <p className="mt-3 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
          Drag and drop a source file here
        </p>
        <p className="mt-1 max-w-lg text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          Supports JS, TS, Python, Java, C, C++, HTML, and CSS up to{" "}
          {Math.round(MAX_SOURCE_BYTES / 1024)} KB (re-validated on the server)
        </p>

        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => inputRef.current?.click()}
        >
          <FileCode2 className="h-3.5 w-3.5" />
          Browse Files
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-[#FF5C5C]/35 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {uploadedMeta && !error && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#C6F52A]/40 bg-[#EBF7B8]/70 px-3.5 py-2.5 text-xs text-[#263600] dark:border-[#C6F52A]/35 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Loaded <strong className="font-mono">{uploadedMeta.name}</strong> (
              {uploadedMeta.sizeKb} KB · auto-detected{" "}
              {LANGUAGE_DESCRIPTORS[uploadedMeta.language].label})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
