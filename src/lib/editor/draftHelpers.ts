import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
} from "@/lib/analysis/types";

export const SAVED_EDITOR_DRAFT_KEY = "codenexa-saved-editor-draft";

export interface EditorDraftSnapshot {
  language: AnalysisLanguage;
  fileName: string;
  code: string;
}

export interface PersistedEditorDraft extends EditorDraftSnapshot {
  savedAt: string;
}

const INVALID_FILENAME_CHARS_RE = /[\/\\:*?"<>|\x00-\x1F\x7F]/;
const WINDOWS_RESERVED_RE =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const MAX_FILENAME_LENGTH = 120;

export function getDefaultFileName(language: AnalysisLanguage): string {
  return `untitled${LANGUAGE_DESCRIPTORS[language].defaultExtension}`;
}

export function normalizeAndValidateFileName(
  rawName: string,
  language: AnalysisLanguage
): { ok: true; fileName: string } | { ok: false; error: string } {
  const descriptor = LANGUAGE_DESCRIPTORS[language];
  const trimmed = rawName.trim();

  if (!trimmed) {
    return { ok: false, error: "File name cannot be empty." };
  }

  if (trimmed.length > MAX_FILENAME_LENGTH) {
    return {
      ok: false,
      error: `File name must be ${MAX_FILENAME_LENGTH} characters or fewer.`,
    };
  }

  if (trimmed.includes("..")) {
    return {
      ok: false,
      error: 'File name cannot contain ".." path segments.',
    };
  }

  if (INVALID_FILENAME_CHARS_RE.test(trimmed)) {
    return {
      ok: false,
      error: 'File name cannot contain / \\ : * ? " < > | or control characters.',
    };
  }

  // Separate stem and extension (if any)
  const lastDot = trimmed.lastIndexOf(".");
  let stem = lastDot > 0 ? trimmed.slice(0, lastDot).trim() : trimmed;
  const rawExt = lastDot > 0 ? trimmed.slice(lastDot).toLowerCase() : "";

  if (!stem || /^\.+$/.test(stem)) {
    return { ok: false, error: "Please enter a valid file name before the extension." };
  }

  // Strip trailing dots/spaces from stem (invalid on Windows)
  stem = stem.replace(/[\s.]+$/, "");
  if (!stem) {
    return { ok: false, error: "Please enter a valid file name." };
  }

  if (WINDOWS_RESERVED_RE.test(stem)) {
    return {
      ok: false,
      error: `"${stem}" is a reserved operating system file name.`,
    };
  }

  // Preserve extension if it is already valid for the active language; otherwise enforce default
  const ext = (descriptor.extensions as readonly string[]).includes(rawExt)
    ? rawExt
    : descriptor.defaultExtension;

  const finalName = `${stem}${ext}`;
  if (finalName.length > MAX_FILENAME_LENGTH) {
    return {
      ok: false,
      error: `File name must be ${MAX_FILENAME_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, fileName: finalName };
}

export function isDraftDirty(
  current: EditorDraftSnapshot,
  savedSnapshot: EditorDraftSnapshot | null
): boolean {
  if (!savedSnapshot) {
    return current.code.trim().length > 0;
  }
  return (
    current.language !== savedSnapshot.language ||
    current.fileName !== savedSnapshot.fileName ||
    current.code !== savedSnapshot.code
  );
}

export function parseSavedEditorDraft(
  raw: string | null
): PersistedEditorDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedEditorDraft>;
    if (!parsed || typeof parsed !== "object") return null;
    if (
      !parsed.language ||
      !(ANALYSIS_LANGUAGES as readonly string[]).includes(parsed.language)
    ) {
      return null;
    }
    if (typeof parsed.fileName !== "string" || !parsed.fileName.trim()) {
      return null;
    }
    if (typeof parsed.code !== "string") return null;
    return {
      language: parsed.language,
      fileName: parsed.fileName.trim(),
      code: parsed.code,
      savedAt:
        typeof parsed.savedAt === "string"
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
