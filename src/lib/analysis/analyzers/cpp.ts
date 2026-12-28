import {
  AnalysisLanguage,
  LanguageAnalyzer,
  RawAnalyzerOutput,
} from "@/lib/analysis/types";
import {
  checkCLikeDelimiterBalance,
  findHardcodedSecretPatterns,
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

function analyzeCOrCpp(code: string, language: "c" | "cpp"): RawAnalyzerOutput {
  const findings: RawFinding[] = [];
  const prefix = language === "c" ? "CNX-C" : "CNX-CPP";

  // 1. Delimiter & string/comment syntax checks
  findings.push(...checkCLikeDelimiterBalance(code, prefix));

  // 2. Hardcoded credentials
  findings.push(...findHardcodedSecretPatterns(code, `${prefix}-SEC-004`));

  // 3. Unbounded memory / buffer-overflow functions
  const unsafeBufferRegex =
    /\b(gets|strcpy|strcat|sprintf|vsprintf)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = unsafeBufferRegex.exec(code)) !== null) {
    const fn = m[1];
    const pos = offsetToLineColumn(code, m.index);
    const replacement =
      fn === "gets"
        ? "fgets(buf, sizeof(buf), stdin)"
        : fn === "strcpy"
        ? "strncpy / strlcpy (or std::string in C++)"
        : fn === "strcat"
        ? "strncat / snprintf (or std::string in C++)"
        : "snprintf / vsnprintf with explicit buffer size";
    findings.push({
      severity: "error",
      category: "security",
      ruleId: `${prefix}-SEC-001`,
      message: `Unsafe unbounded function "${fn}()" risks buffer overflow.`,
      explanation: `${fn}() does not check destination buffer bounds and is a classic source of memory corruption vulnerabilities.`,
      suggestedFix: `Replace ${fn}() with ${replacement}.`,
      line: pos.line,
      column: pos.column,
    });
  }

  // 4. Uncontrolled format string in printf(var)
  const formatStrRegex = /\bprintf\s*\(\s*([a-zA-Z_]\w*)\s*\)/g;
  while ((m = formatStrRegex.exec(code)) !== null) {
    const pos = offsetToLineColumn(code, m.index);
    findings.push({
      severity: "error",
      category: "security",
      ruleId: `${prefix}-SEC-002`,
      message: `Uncontrolled format string passed to printf(${m[1]}).`,
      explanation:
        "Passing a non-literal string directly as the format argument to printf() enables format-string attacks and crashes.",
      suggestedFix: `Use printf("%s", ${m[1]}) instead.`,
      line: pos.line,
      column: pos.column,
    });
  }

  // 5. Shell execution via system() / popen()
  const systemRegex = /\b(system|popen)\s*\(/g;
  while ((m = systemRegex.exec(code)) !== null) {
    const pos = offsetToLineColumn(code, m.index);
    findings.push({
      severity: "warning",
      category: "security",
      ruleId: `${prefix}-SEC-003`,
      message: `Shell invocation via ${m[1]}() risks OS command injection.`,
      explanation:
        "Invoking a system shell with dynamic input allows command chaining and injection.",
      suggestedFix:
        "Avoid shell execution or use execve/CreateProcess with explicit argument vectors.",
      line: pos.line,
      column: pos.column,
    });
  }

  // 6. malloc/calloc without apparent NULL check
  const mallocRegex = /\b([a-zA-Z_]\w*)\s*=\s*(?:\([^)]*\)\s*)?(malloc|calloc|realloc)\s*\(/g;
  while ((m = mallocRegex.exec(code)) !== null) {
    const ptrName = m[1];
    const afterAlloc = code.slice(m.index, m.index + 260);
    const hasNullCheck = new RegExp(
      `\\bif\\s*\\(\\s*(!\\s*${ptrName}\\b|${ptrName}\\s*(==|!=)\\s*(NULL|nullptr|0))`
    ).test(afterAlloc);

    if (!hasNullCheck) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "warning",
        category: "bug",
        ruleId: `${prefix}-MEM-001`,
        message: `Dynamic allocation "${ptrName} = ${m[2]}(...)" is not immediately checked for NULL.`,
        explanation:
          "Dereferencing a NULL pointer after a failed allocation causes undefined behavior / segmentation faults.",
        suggestedFix: `Verify if (${ptrName} == NULL) before reading or writing to the buffer, and ensure free(${ptrName}) is called.`,
        line: pos.line,
        column: pos.column,
      });
    }
  }

  // 7. C++ raw new/new[] without RAII smart pointer
  if (language === "cpp") {
    const rawNewRegex = /\bnew\s+[a-zA-Z_][\w:<>]*\s*(?:\[|\()/g;
    while ((m = rawNewRegex.exec(code)) !== null) {
      const lineStart = code.lastIndexOf("\n", m.index) + 1;
      const lineText = code.slice(lineStart, code.indexOf("\n", m.index) === -1 ? code.length : code.indexOf("\n", m.index));
      if (!/\b(unique_ptr|shared_ptr|make_unique|make_shared)\b/.test(lineText)) {
        const pos = offsetToLineColumn(code, m.index);
        findings.push({
          severity: "warning",
          category: "maintainability",
          ruleId: "CNX-CPP-MEM-002",
          message: "Raw owning heap allocation via new detected; prefer RAII.",
          explanation:
            "Manual new/delete allocations are prone to memory leaks when early returns or exceptions occur.",
          suggestedFix:
            "Use std::vector, std::unique_ptr (std::make_unique), or stack allocation.",
          line: pos.line,
          column: pos.column,
        });
      }
    }

    const usingStd = /\busing\s+namespace\s+std\s*;/g;
    while ((m = usingStd.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "info",
        category: "style",
        ruleId: "CNX-CPP-MNT-001",
        message: 'Avoid global "using namespace std;".',
        explanation:
          "Importing the entire std namespace into global scope risks symbol collisions, especially in header files.",
        suggestedFix: "Qualify standard library names with std:: explicitly.",
        line: pos.line,
        column: pos.column,
      });
    }
  }

  return {
    metadata: {
      engineName:
        language === "c"
          ? "CodeNexa C Lexical & Memory-Safety Scanner"
          : "CodeNexa C++ Lexical & Memory-Safety Scanner",
      engineVersion: "1.0.0",
      engineStatus: "basic",
      limitationNotice:
        "Basic lexical & memory-safety static analysis only. External Clang-Tidy / Cppcheck is not installed in this environment.",
    },
    findings,
  };
}

export const cAnalyzer: LanguageAnalyzer = {
  language: "c",
  analyze({ code }) {
    return analyzeCOrCpp(code, "c");
  },
};

export const cppAnalyzer: LanguageAnalyzer = {
  language: "cpp",
  analyze({ code }) {
    return analyzeCOrCpp(code, "cpp");
  },
};

export function isCCppLanguage(lang: AnalysisLanguage): lang is "c" | "cpp" {
  return lang === "c" || lang === "cpp";
}
