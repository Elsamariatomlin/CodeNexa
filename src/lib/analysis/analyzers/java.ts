import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  checkCLikeDelimiterBalance,
  findHardcodedSecretPatterns,
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

export const javaAnalyzer: LanguageAnalyzer = {
  language: "java",
  analyze({ code }): RawAnalyzerOutput {
    const findings: RawFinding[] = [];

    // 1. Delimiter & string/comment syntax checks
    findings.push(...checkCLikeDelimiterBalance(code, "CNX-JAVA"));

    // 2. Hardcoded credentials
    findings.push(...findHardcodedSecretPatterns(code, "CNX-JAVA-SEC-002"));

    // 3. SQL injection via Statement concatenation (Java strings use double quotes)
    const sqlRegex =
      /\bexecute(?:Query|Update)?\s*\([^)]*"[^"]*\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^"]*"\s*\+/gi;
    let m: RegExpExecArray | null;
    while ((m = sqlRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-JAVA-SEC-001",
        message: "Potential SQL injection via concatenated SQL statement.",
        explanation:
          "Concatenating variables into a JDBC Statement query allows untrusted input to manipulate SQL execution.",
        suggestedFix:
          "Use PreparedStatement with ? placeholders and typed setters (e.g., ps.setString(1, email)).",
        line: pos.line,
        column: pos.column,
      });
    }

    // 4. Runtime.getRuntime().exec(...)
    const execRegex = /\bRuntime\.getRuntime\(\)\.exec\s*\(/g;
    while ((m = execRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "warning",
        category: "security",
        ruleId: "CNX-JAVA-SEC-003",
        message: "OS command execution via Runtime.exec() requires strict input validation.",
        explanation:
          "Passing untrusted strings to Runtime.exec() can enable command injection.",
        suggestedFix:
          "Use ProcessBuilder with a fixed argument list and validate all external parameters.",
        line: pos.line,
        column: pos.column,
      });
    }

    // 5. String reference comparison with == or !=
    const strEqRegex = /(\b[a-zA-Z_]\w*\s*(?:==|!=)\s*"[^"]*"|"[^"]*"\s*(?:==|!=)\s*\b[a-zA-Z_]\w*)/g;
    while ((m = strEqRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "warning",
        category: "bug",
        ruleId: "CNX-JAVA-BUG-001",
        message: 'String compared with "==" / "!=" instead of .equals().',
        explanation:
          "In Java, == compares object references rather than string contents, causing subtle false negatives.",
        suggestedFix: 'Use Objects.equals(a, b) or "literal".equals(variable).',
        line: pos.line,
        column: pos.column,
      });
    }

    // 6. Empty catch block
    const emptyCatchRegex = /\bcatch\s*\([^)]+\)\s*\{\s*\}/g;
    while ((m = emptyCatchRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "warning",
        category: "bug",
        ruleId: "CNX-JAVA-REL-001",
        message: "Empty catch block silently discards exceptions.",
        explanation:
          "Swallowing exceptions hides database, I/O, and runtime failures.",
        suggestedFix: "Log the exception with a logger or wrap and rethrow it.",
        line: pos.line,
        column: pos.column,
      });
    }

    // 7. System.out.println / printStackTrace
    const stdoutRegex = /\b(System\.out\.print(?:ln)?|printStackTrace)\s*\(/g;
    while ((m = stdoutRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, m.index);
      findings.push({
        severity: "info",
        category: "maintainability",
        ruleId: "CNX-JAVA-MNT-001",
        message: `Direct "${m[1]}()" call found in Java source.`,
        explanation:
          "Printing directly to stdout/stderr bypasses structured logging levels and log rotation.",
        suggestedFix: "Replace with SLF4J or java.util.logging.",
        line: pos.line,
        column: pos.column,
      });
    }

    return {
      metadata: {
        engineName: "CodeNexa Java Lexical & Security Scanner",
        engineVersion: "1.0.0",
        engineStatus: "basic",
        limitationNotice:
          "Basic lexical & security static analysis only. External Checkstyle / javac type-checking is not installed in this environment.",
      },
      findings,
    };
  },
};
