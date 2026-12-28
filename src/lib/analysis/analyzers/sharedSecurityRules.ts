import { RawAnalyzerOutput } from "@/lib/analysis/types";

export type RawFinding = RawAnalyzerOutput["findings"][number];

export function offsetToLineColumn(
  code: string,
  offset: number
): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(offset, code.length));
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < safeOffset; i++) {
    if (code.charCodeAt(i) === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: safeOffset - lastNewline };
}

/**
 * Checks balanced delimiters ({}, (), []) and unterminated strings/block comments
 * for C-like syntax (Java, C, C++), ignoring comments and literals.
 */
export function checkCLikeDelimiterBalance(
  code: string,
  rulePrefix: string
): RawFinding[] {
  const findings: RawFinding[] = [];
  const stack: Array<{ ch: string; offset: number }> = [];
  const matchMap: Record<string, string> = { ")": "(", "}": "{", "]": "[" };

  let i = 0;
  const len = code.length;
  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && code[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      const start = i;
      i += 2;
      let closed = false;
      while (i < len - 1) {
        if (code[i] === "*" && code[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        const pos = offsetToLineColumn(code, start);
        findings.push({
          severity: "error",
          category: "syntax",
          ruleId: `${rulePrefix}-SYN-001`,
          message: "Unterminated block comment.",
          explanation:
            "A /* block comment was opened without a matching closing */ delimiter.",
          suggestedFix: "Add a closing */ delimiter to terminate the comment.",
          line: pos.line,
          column: pos.column,
        });
        return findings;
      }
      continue;
    }

    // String or char literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      let closed = false;
      while (i < len) {
        if (code[i] === "\\") {
          i += 2;
          continue;
        }
        if (code[i] === "\n") {
          break;
        }
        if (code[i] === quote) {
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        const pos = offsetToLineColumn(code, start);
        findings.push({
          severity: "error",
          category: "syntax",
          ruleId: `${rulePrefix}-SYN-002`,
          message: `Unterminated ${quote === '"' ? "string" : "character"} literal.`,
          explanation: `A literal opened with ${quote} reached the end of the line without closing.`,
          suggestedFix: `Close the literal with a matching ${quote}.`,
          line: pos.line,
          column: pos.column,
        });
      }
      continue;
    }

    if (ch === "(" || ch === "{" || ch === "[") {
      stack.push({ ch, offset: i });
    } else if (ch === ")" || ch === "}" || ch === "]") {
      const expected = matchMap[ch];
      const top = stack[stack.length - 1];
      if (!top || top.ch !== expected) {
        const pos = offsetToLineColumn(code, i);
        findings.push({
          severity: "error",
          category: "syntax",
          ruleId: `${rulePrefix}-SYN-003`,
          message: `Unexpected closing delimiter "${ch}".`,
          explanation: `Found "${ch}" without a matching opening "${expected}".`,
          suggestedFix: `Remove the stray "${ch}" or add the missing opening "${expected}".`,
          line: pos.line,
          column: pos.column,
        });
      } else {
        stack.pop();
      }
    }

    i++;
  }

  for (const unclosed of stack.slice(-3)) {
    const pos = offsetToLineColumn(code, unclosed.offset);
    findings.push({
      severity: "error",
      category: "syntax",
      ruleId: `${rulePrefix}-SYN-004`,
      message: `Unclosed "${unclosed.ch}" delimiter.`,
      explanation: `An opening "${unclosed.ch}" at line ${pos.line} is never closed before end of file.`,
      suggestedFix: `Add the matching closing delimiter for "${unclosed.ch}".`,
      line: pos.line,
      column: pos.column,
    });
  }

  return findings;
}

const SECRET_ASSIGNMENT_REGEX =
  /\b([A-Z_]*(?:SECRET|PASSWORD|PASSWD|API_KEY|ACCESS_KEY|AUTH_TOKEN|PRIVATE_KEY)[A-Z_]*)\b\s*[:=]\s*["']([^"']{6,})["']/gi;

export function findHardcodedSecretPatterns(
  code: string,
  ruleId: string
): RawFinding[] {
  const findings: RawFinding[] = [];
  SECRET_ASSIGNMENT_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = SECRET_ASSIGNMENT_REGEX.exec(code)) !== null) {
    const value = match[2] ?? "";
    // Skip obvious empty or placeholder template expressions
    if (/^\$\{|^<[A-Z_]+>$|^changeme$|^example$/i.test(value.trim())) {
      continue;
    }
    const pos = offsetToLineColumn(code, match.index);
    findings.push({
      severity: "error",
      category: "security",
      ruleId,
      message: `Potential hardcoded secret assigned to "${match[1]}".`,
      explanation:
        "Embedding credentials, API keys, or secrets directly in source code risks exposure through version control and build artifacts.",
      suggestedFix:
        "Load sensitive values from environment variables or a dedicated secrets manager.",
      line: pos.line,
      column: pos.column,
    });
  }

  return findings;
}
