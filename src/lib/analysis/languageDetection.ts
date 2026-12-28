import {
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
  LanguageSource,
} from "@/lib/analysis/types";
import {
  EXTENSION_TO_LANGUAGE,
  extractFileExtension,
} from "@/lib/analysis/validation";

export interface LanguageDetectionResult {
  language: AnalysisLanguage;
  source: LanguageSource;
  extensionLanguage: AnalysisLanguage | null;
  heuristicLanguage: AnalysisLanguage | null;
  mismatchWarning?: string;
}

export function detectLanguageFromExtension(
  fileName: string | null | undefined
): AnalysisLanguage | null {
  if (!fileName) return null;
  const ext = extractFileExtension(fileName);
  return EXTENSION_TO_LANGUAGE[ext] ?? null;
}

export function detectLanguageFromContent(
  code: string
): AnalysisLanguage | null {
  const sample = code.slice(0, 8000);
  const trimmed = sample.trim();
  if (!trimmed) return null;

  // 1. Shebang inspection
  const firstLine = trimmed.split("\n")[0] ?? "";
  if (/^#!.*\bpython[23]?\b/i.test(firstLine)) return "python";
  if (/^#!.*\b(node|deno|bun)\b/i.test(firstLine)) return "javascript";

  // 2. HTML document / markup signatures
  if (
    /^<!doctype\s+html/i.test(trimmed) ||
    /<html[\s>]/i.test(sample) ||
    (/(<(?:head|body|div|section|main|header|footer|button|form|input|img)\b[^>]*>)/i.test(
      sample
    ) &&
      !/\b(import\s+React|export\s+(default\s+)?function|const\s+\w+\s*=\s*\()/m.test(
        sample
      ))
  ) {
    return "html";
  }

  // 3. C / C++ preprocessor & standard headers
  if (/^\s*#\s*include\s*[<"]/m.test(sample)) {
    if (
      /\b(std::|iostream|vector|string|namespace\s+\w+|template\s*<|class\s+\w+\s*[:{]|nullptr|std::cout)\b/.test(
        sample
      )
    ) {
      return "cpp";
    }
    return "c";
  }

  // 4. Java signatures
  if (
    /\b(public|private|protected)\s+(final\s+|abstract\s+)?class\s+[A-Z]\w*/.test(
      sample
    ) ||
    /\bpublic\s+static\s+void\s+main\s*\(\s*String\b/.test(sample) ||
    /^\s*package\s+[a-z0-9_.]+;/m.test(sample) ||
    /^\s*import\s+java\./m.test(sample)
  ) {
    return "java";
  }

  // 5. Python signatures
  if (
    /^\s*def\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*(->\s*[^:]+)?:/m.test(sample) ||
    /^\s*from\s+[a-zA-Z_][\w.]*\s+import\s+/m.test(sample) ||
    /^\s*elif\s+.+:/m.test(sample) ||
    /\bif\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(sample)
  ) {
    return "python";
  }

  // 6. CSS ruleset signatures (only when not JS/TS/Java/C)
  if (
    !/\b(function|const|let|var|class|def|import\s+\w+\s+from)\b/.test(sample) &&
    (/^@(?:media|import|keyframes|layer|supports|font-face)\b/m.test(sample) ||
      /^[.#a-zA-Z*][^{};]*\{[\s\S]*?[a-z-]+\s*:\s*[^;{}]+;/m.test(trimmed))
  ) {
    return "css";
  }

  // 7. TypeScript vs JavaScript signatures
  if (
    /\b(interface\s+[A-Z]\w*\s*\{|type\s+[A-Z]\w*\s*=|implements\s+[A-Z]\w*|\bas\s+const\b|:\s*(string|number|boolean|unknown|never|void|Record<|Promise<|Array<))/.test(
      sample
    )
  ) {
    return "typescript";
  }

  if (
    /\b(const|let|var|function|export\s+(default|const|function|async)|module\.exports|require\s*\(|console\.log\s*\(|=>)\b/.test(
      sample
    )
  ) {
    return "javascript";
  }

  return null;
}

export function detectLanguage(params: {
  fileName?: string | null;
  declaredLanguage?: AnalysisLanguage | null;
  code: string;
}): LanguageDetectionResult {
  const extensionLanguage = detectLanguageFromExtension(params.fileName);
  const heuristicLanguage = detectLanguageFromContent(params.code);

  let language: AnalysisLanguage;
  let source: LanguageSource;

  if (params.declaredLanguage) {
    language = params.declaredLanguage;
    source = "user";
  } else if (extensionLanguage) {
    language = extensionLanguage;
    source = "extension";
  } else if (heuristicLanguage) {
    language = heuristicLanguage;
    source = "content_heuristic";
  } else {
    language = "javascript";
    source = "content_heuristic";
  }

  let mismatchWarning: string | undefined;

  // Flag meaningful discrepancy between explicit user choice and file extension
  if (
    params.declaredLanguage &&
    extensionLanguage &&
    params.declaredLanguage !== extensionLanguage
  ) {
    const compatibleHeader =
      (params.declaredLanguage === "cpp" &&
        extractFileExtension(params.fileName ?? "") === ".h") ||
      (params.declaredLanguage === "typescript" &&
        extensionLanguage === "javascript");

    if (!compatibleHeader) {
      mismatchWarning = `Selected language (${LANGUAGE_DESCRIPTORS[params.declaredLanguage].label}) differs from file extension (${LANGUAGE_DESCRIPTORS[extensionLanguage].label}). Analyzed using ${LANGUAGE_DESCRIPTORS[params.declaredLanguage].label}.`;
    }
  } else if (
    !params.declaredLanguage &&
    extensionLanguage &&
    heuristicLanguage &&
    extensionLanguage !== heuristicLanguage
  ) {
    const compatiblePair =
      (extensionLanguage === "typescript" && heuristicLanguage === "javascript") ||
      (extensionLanguage === "javascript" && heuristicLanguage === "typescript") ||
      (extensionLanguage === "c" && heuristicLanguage === "cpp") ||
      (extensionLanguage === "cpp" && heuristicLanguage === "c");

    if (!compatiblePair) {
      mismatchWarning = `File extension indicates ${LANGUAGE_DESCRIPTORS[extensionLanguage].label}, while code syntax resembles ${LANGUAGE_DESCRIPTORS[heuristicLanguage].label}. Verify language selection if diagnostics look unexpected.`;
    }
  }

  return {
    language,
    source,
    extensionLanguage,
    heuristicLanguage,
    mismatchWarning,
  };
}
