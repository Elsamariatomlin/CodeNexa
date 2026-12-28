import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
  SubmissionMethod,
} from "@/lib/analysis/types";

export const MAX_SOURCE_BYTES = 256 * 1024; // 256 KB
export const MAX_SOURCE_CHARS = 250_000;
export const MAX_LINE_COUNT = 10_000;
export const MAX_FILENAME_LENGTH = 255;

export const EXTENSION_TO_LANGUAGE: Record<string, AnalysisLanguage> = {
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".py": "python",
  ".java": "java",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".hh": "cpp",
  ".hxx": "cpp",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
};

export const ALLOWED_EXTENSIONS = Object.keys(EXTENSION_TO_LANGUAGE);

const ALLOWED_MIME_TYPES = new Set([
  "",
  "text/plain",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "text/jsx",
  "text/typescript",
  "application/typescript",
  "text/x-typescript",
  "text/tsx",
  "text/x-python",
  "text/x-python-script",
  "application/x-python-code",
  "text/x-java-source",
  "text/x-java",
  "text/x-c",
  "text/x-csrc",
  "text/x-chdr",
  "text/x-c++",
  "text/x-c++src",
  "text/x-c++hdr",
  "text/html",
  "text/css",
  // Windows browsers frequently report empty or generic octet-stream for .ts/.py/.cpp/.java
  "application/octet-stream",
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function isAnalysisLanguage(value: unknown): value is AnalysisLanguage {
  return (
    typeof value === "string" &&
    (ANALYSIS_LANGUAGES as readonly string[]).includes(value)
  );
}

export function extractFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastSlash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const base = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed;
  const dotIndex = base.lastIndexOf(".");
  if (dotIndex <= 0) return "";
  return base.slice(dotIndex).toLowerCase();
}

export function hasPathTraversalAttempt(rawFileName: string): boolean {
  if (!rawFileName) return false;
  return (
    rawFileName.includes("..") ||
    rawFileName.includes("/") ||
    rawFileName.includes("\\") ||
    rawFileName.includes("\0")
  );
}

export function sanitizeFileName(
  rawFileName: string | null | undefined,
  fallbackLanguage: AnalysisLanguage = "javascript"
): string {
  const defaultExt = LANGUAGE_DESCRIPTORS[fallbackLanguage].defaultExtension;
  if (!rawFileName || typeof rawFileName !== "string") {
    return `snippet${defaultExt}`;
  }

  // Extract basename only and remove control characters, traversal tokens, and unsafe punctuation
  const strippedPath = rawFileName
    .replace(/\0/g, "")
    .split(/[/\\]/)
    .pop() ?? "";

  const cleaned = strippedPath
    .replace(/\.\.+/g, ".")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, MAX_FILENAME_LENGTH)
    .trim();

  if (!cleaned || cleaned === ".") {
    return `snippet${defaultExt}`;
  }

  return cleaned;
}

export function validateMimeType(mimeType: string | null | undefined): {
  valid: boolean;
  reason?: string;
} {
  if (!mimeType) return { valid: true };
  const normalized = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_MIME_TYPES.has(normalized)) {
    return { valid: true };
  }
  if (normalized.startsWith("text/")) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: `Unsupported MIME type "${normalized}". Only plain-text source code files are accepted.`,
  };
}

export function containsBinaryContent(input: string): boolean {
  if (input.includes("\0")) return true;
  const sampleLen = Math.min(input.length, 4096);
  if (sampleLen === 0) return false;

  let suspiciousControl = 0;
  for (let i = 0; i < sampleLen; i++) {
    const code = input.charCodeAt(i);
    // Allow tab (9), LF (10), CR (13), and printable / Unicode chars (>= 32)
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      suspiciousControl++;
    }
  }
  return suspiciousControl / sampleLen > 0.05;
}

export interface ValidatedSubmissionInput {
  code: string;
  fileName: string;
  submissionMethod: SubmissionMethod;
  declaredLanguage: AnalysisLanguage | null;
  fileSizeBytes: number;
  lineCount: number;
}

export type ValidationResult =
  | { ok: true; data: ValidatedSubmissionInput }
  | { ok: false; status: number; code: string; message: string };

export function validateCodeSubmission(params: {
  code: unknown;
  fileName?: unknown;
  declaredLanguage?: unknown;
  submissionMethod?: unknown;
  mimeType?: string | null;
  declaredSizeBytes?: number;
}): ValidationResult {
  const submissionMethod: SubmissionMethod =
    params.submissionMethod === "upload" ? "upload" : "paste";

  if (typeof params.code !== "string") {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CODE_TYPE",
      message: "Source code must be provided as UTF-8 text.",
    };
  }

  const rawFileName =
    typeof params.fileName === "string" ? params.fileName.trim() : "";

  if (rawFileName && hasPathTraversalAttempt(rawFileName)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_FILENAME",
      message:
        "Filename contains disallowed path separators or traversal sequences.",
    };
  }

  if (rawFileName.length > MAX_FILENAME_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: "FILENAME_TOO_LONG",
      message: `Filename exceeds the maximum length of ${MAX_FILENAME_LENGTH} characters.`,
    };
  }

  if (submissionMethod === "upload") {
    const mimeCheck = validateMimeType(params.mimeType);
    if (!mimeCheck.valid) {
      return {
        ok: false,
        status: 415,
        code: "UNSUPPORTED_MIME_TYPE",
        message: mimeCheck.reason ?? "Unsupported file MIME type.",
      };
    }

    const ext = extractFileExtension(rawFileName);
    if (!ext || !EXTENSION_TO_LANGUAGE[ext]) {
      return {
        ok: false,
        status: 400,
        code: "UNSUPPORTED_FILE_EXTENSION",
        message: `Unsupported file extension "${ext || "none"}". Supported extensions: ${ALLOWED_EXTENSIONS.join(", ")}.`,
      };
    }
  }

  let declaredLanguage: AnalysisLanguage | null = null;
  if (
    params.declaredLanguage !== undefined &&
    params.declaredLanguage !== null &&
    params.declaredLanguage !== ""
  ) {
    if (!isAnalysisLanguage(params.declaredLanguage)) {
      return {
        ok: false,
        status: 400,
        code: "UNSUPPORTED_LANGUAGE",
        message: `Unsupported language "${String(params.declaredLanguage)}". Supported languages: ${ANALYSIS_LANGUAGES.join(", ")}.`,
      };
    }
    declaredLanguage = params.declaredLanguage;
  }

  const byteLength =
    typeof params.declaredSizeBytes === "number" &&
    params.declaredSizeBytes > 0
      ? Math.max(
          params.declaredSizeBytes,
          new TextEncoder().encode(params.code).byteLength
        )
      : new TextEncoder().encode(params.code).byteLength;

  if (byteLength === 0 || params.code.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      code: "EMPTY_SUBMISSION",
      message: "Source code cannot be empty. Provide code or upload a non-empty file.",
    };
  }

  if (byteLength > MAX_SOURCE_BYTES || params.code.length > MAX_SOURCE_CHARS) {
    return {
      ok: false,
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: `Source submission exceeds the ${Math.round(MAX_SOURCE_BYTES / 1024)} KB size limit.`,
    };
  }

  if (containsBinaryContent(params.code)) {
    return {
      ok: false,
      status: 400,
      code: "BINARY_CONTENT_REJECTED",
      message:
        "Binary or non-text file content detected. Only UTF-8 source code files are accepted.",
    };
  }

  const normalizedCode = params.code.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lineCount = normalizedCode.split("\n").length;

  if (lineCount > MAX_LINE_COUNT) {
    return {
      ok: false,
      status: 413,
      code: "TOO_MANY_LINES",
      message: `Submission exceeds the maximum limit of ${MAX_LINE_COUNT.toLocaleString()} lines.`,
    };
  }

  const extLang = rawFileName
    ? EXTENSION_TO_LANGUAGE[extractFileExtension(rawFileName)]
    : undefined;
  const fallbackLang = declaredLanguage ?? extLang ?? "javascript";
  const sanitizedName = sanitizeFileName(rawFileName, fallbackLang);

  return {
    ok: true,
    data: {
      code: normalizedCode,
      fileName: sanitizedName,
      submissionMethod,
      declaredLanguage,
      fileSizeBytes: byteLength,
      lineCount,
    },
  };
}
