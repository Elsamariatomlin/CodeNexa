import { MAX_SOURCE_BYTES, MAX_SOURCE_CHARS } from "@/lib/analysis/validation";

export const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-src 'none'",
].join("; ");

export type HtmlPreviewErrorCode = "EMPTY_HTML" | "HTML_TOO_LARGE";

export type BuildHtmlPreviewResult =
  | {
      ok: true;
      srcDoc: string;
      byteLength: number;
      isFragment: boolean;
    }
  | {
      ok: false;
      errorCode: HtmlPreviewErrorCode;
      message: string;
    };

/**
 * Lightweight plain-text error forwarder injected into the sandboxed preview.
 * Uses only standard DOM listeners and postMessage (no eval / new Function).
 */
const PREVIEW_ERROR_BRIDGE = `<script>(function(){function s(m,l){try{window.parent.postMessage({type:"codenexa-preview-error",message:String(m||"Runtime error").slice(0,300),line:typeof l==="number"&&isFinite(l)?l:null},"*");}catch(_){}}window.addEventListener("error",function(e){s(e&&e.message?e.message:"Script error",e&&e.lineno);});window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;s(r&&r.message?r.message:String(r||"Unhandled promise rejection"),null);});})();<\/script>`;

function buildHeadInjection(): string {
  return `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}" />${PREVIEW_ERROR_BRIDGE}`;
}

function getUtf8ByteLength(value: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).byteLength;
  }
  return Buffer.byteLength(value, "utf8");
}

/**
 * Prepares untrusted user HTML for safe rendering inside an opaque-origin
 * sandboxed iframe (`sandbox="allow-scripts"` via `srcDoc`).
 *
 * - Never executes HTML via eval() or new Function().
 * - Prepends a restrictive CSP <meta> policy before user markup so inline
 *   HTML, CSS, and client-side JS work while outbound network requests,
 *   form navigation, object embeds, and nested frames are blocked.
 */
export function buildSandboxedHtmlDocument(
  source: string
): BuildHtmlPreviewResult {
  if (typeof source !== "string" || source.trim().length === 0) {
    return {
      ok: false,
      errorCode: "EMPTY_HTML",
      message:
        "Add some HTML markup in the editor before clicking Run HTML to preview it.",
    };
  }

  const byteLength = getUtf8ByteLength(source);
  if (source.length > MAX_SOURCE_CHARS || byteLength > MAX_SOURCE_BYTES) {
    return {
      ok: false,
      errorCode: "HTML_TOO_LARGE",
      message: `HTML exceeds the ${Math.round(MAX_SOURCE_BYTES / 1024)} KB preview limit. Reduce the file size and try again.`,
    };
  }

  const injection = buildHeadInjection();

  // Check if input is already a full HTML document (doctype or <html> root)
  const hasHtmlTag = /<html(?:\s[^>]*)?>/i.test(source);
  const hasDoctype = /^\s*<!doctype\s+html/i.test(source);

  if (hasHtmlTag || hasDoctype) {
    // Inject immediately after opening <head ...> if present before <body>
    const bodyMatch = /<body(?:\s[^>]*)?>/i.exec(source);
    const headMatch = /<head(?:\s[^>]*)?>/i.exec(source);

    if (
      headMatch &&
      headMatch.index !== undefined &&
      (!bodyMatch || headMatch.index < bodyMatch.index)
    ) {
      const insertAt = headMatch.index + headMatch[0].length;
      const srcDoc = `${source.slice(0, insertAt)}\n${injection}\n${source.slice(insertAt)}`;
      return { ok: true, srcDoc, byteLength, isFragment: false };
    }

    if (hasHtmlTag) {
      const htmlMatch = /<html(?:\s[^>]*)?>/i.exec(source);
      if (htmlMatch && htmlMatch.index !== undefined) {
        const insertAt = htmlMatch.index + htmlMatch[0].length;
        const srcDoc = `${source.slice(0, insertAt)}\n<head><meta charset="utf-8" />\n${injection}</head>\n${source.slice(insertAt)}`;
        return { ok: true, srcDoc, byteLength, isFragment: false };
      }
    }

    // Doctype present without explicit <html>/<head>
    const doctypeMatch = /^\s*<!doctype\s+html[^>]*>/i.exec(source);
    if (doctypeMatch) {
      const insertAt = doctypeMatch[0].length;
      const srcDoc = `${source.slice(0, insertAt)}\n<html lang="en"><head><meta charset="utf-8" />\n${injection}</head><body>${source.slice(insertAt)}</body></html>`;
      return { ok: true, srcDoc, byteLength, isFragment: false };
    }
  }

  // Wrap HTML fragments in a clean standalone HTML5 document shell
  const srcDoc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${injection}
<style>
  body {
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 16px;
    margin: 0;
    color: #111512;
    background: #ffffff;
  }
</style>
</head>
<body>
${source}
</body>
</html>`;

  return { ok: true, srcDoc, byteLength, isFragment: true };
}

export interface PreviewRuntimeErrorPayload {
  type: "codenexa-preview-error";
  message: string;
  line: number | null;
}

/**
 * Strictly validates postMessage payloads received from the sandboxed iframe.
 */
export function parsePreviewRuntimeError(
  eventOrigin: string,
  data: unknown
): PreviewRuntimeErrorPayload | null {
  if (eventOrigin !== "null") return null;
  if (!data || typeof data !== "object") return null;

  const candidate = data as Record<string, unknown>;
  if (candidate.type !== "codenexa-preview-error") return null;
  if (typeof candidate.message !== "string") return null;

  const message = candidate.message.trim().slice(0, 300);
  if (!message) return null;

  const line =
    typeof candidate.line === "number" &&
    Number.isFinite(candidate.line) &&
    candidate.line > 0
      ? Math.floor(candidate.line)
      : null;

  return { type: "codenexa-preview-error", message, line };
}
