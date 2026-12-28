import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

export const cssAnalyzer: LanguageAnalyzer = {
  language: "css",
  analyze({ code }): RawAnalyzerOutput {
    const findings: RawFinding[] = [];

    // Strip /* ... */ comments while preserving offsets
    const commentFree = code.replace(/\/\*[\s\S]*?\*\//g, (m) =>
      m.replace(/[^\n]/g, " ")
    );

    const unclosedComment = commentFree.indexOf("/*");
    if (unclosedComment !== -1) {
      const pos = offsetToLineColumn(code, unclosedComment);
      findings.push({
        severity: "error",
        category: "syntax",
        ruleId: "CNX-CSS-SYN-001",
        message: "Unclosed CSS block comment.",
        explanation: "A /* comment was opened without a matching */.",
        suggestedFix: "Terminate the comment with */.",
        line: pos.line,
        column: pos.column,
      });
    }

    // Check brace balance
    const braceStack: number[] = [];
    for (let i = 0; i < commentFree.length; i++) {
      const ch = commentFree[i];
      if (ch === "{") {
        braceStack.push(i);
      } else if (ch === "}") {
        if (braceStack.length === 0) {
          const pos = offsetToLineColumn(code, i);
          findings.push({
            severity: "error",
            category: "syntax",
            ruleId: "CNX-CSS-SYN-002",
            message: 'Unexpected closing brace "}".',
            explanation: 'Found "}" without a matching opening "{".',
            suggestedFix: 'Remove the stray "}" or add the missing opening "{".',
            line: pos.line,
            column: pos.column,
          });
        } else {
          braceStack.pop();
        }
      }
    }

    for (const openIdx of braceStack.slice(-3)) {
      const pos = offsetToLineColumn(code, openIdx);
      findings.push({
        severity: "error",
        category: "syntax",
        ruleId: "CNX-CSS-SYN-003",
        message: 'Unclosed CSS block "{".',
        explanation: "A CSS rule or @-rule block was never closed.",
        suggestedFix: 'Add the missing closing "}" delimiter.',
        line: pos.line,
        column: pos.column,
      });
    }

    // Security: javascript: URL or legacy expression()
    const unsafeCssRegex = /(url\s*\(\s*["']?\s*javascript:|expression\s*\()/gi;
    let secMatch: RegExpExecArray | null;
    while ((secMatch = unsafeCssRegex.exec(commentFree)) !== null) {
      const pos = offsetToLineColumn(code, secMatch.index);
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-CSS-SEC-001",
        message: "Unsafe CSS script execution pattern detected.",
        explanation:
          "javascript: URLs and legacy CSS expression() values introduce script injection risks.",
        suggestedFix: "Use safe static URLs and standard CSS functions (e.g., calc()).",
        line: pos.line,
        column: pos.column,
      });
    }

    // Performance: @import render-blocking warning
    const importRegex = /@import\b[^;]+;?/gi;
    let impMatch: RegExpExecArray | null;
    while ((impMatch = importRegex.exec(commentFree)) !== null) {
      const pos = offsetToLineColumn(code, impMatch.index);
      findings.push({
        severity: "warning",
        category: "performance",
        ruleId: "CNX-CSS-PERF-001",
        message: "@import creates sequential render-blocking stylesheet fetches.",
        explanation:
          "CSS @import delays stylesheet discovery until the parent CSS file finishes downloading.",
        suggestedFix:
          "Bundle stylesheets at build time or load them via parallel <link rel=\"stylesheet\"> tags.",
        line: pos.line,
        column: pos.column,
      });
    }

    // Inspect leaf ruleset blocks for empty blocks, duplicate properties, invalid hex, !important
    const blockRegex = /([^{}@;][^{}]*?)\{([^{}]*)\}/g;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = blockRegex.exec(commentFree)) !== null) {
      const selector = (blockMatch[1] ?? "").trim();
      const body = blockMatch[2] ?? "";
      const bodyStartOffset = blockMatch.index + blockMatch[0].indexOf("{") + 1;

      if (!body.trim()) {
        const pos = offsetToLineColumn(code, blockMatch.index);
        findings.push({
          severity: "warning",
          category: "maintainability",
          ruleId: "CNX-CSS-001",
          message: `Empty CSS ruleset "${selector || "(anonymous)"}".`,
          explanation: "Empty rulesets add dead code to your stylesheet.",
          suggestedFix: "Remove the empty ruleset or add declarations.",
          line: pos.line,
          column: pos.column,
        });
        continue;
      }

      const seenProps = new Map<string, number>();
      const declRegex = /([a-zA-Z_-][a-zA-Z0-9_-]*)\s*:\s*([^;]+)/g;
      let declMatch: RegExpExecArray | null;

      while ((declMatch = declRegex.exec(body)) !== null) {
        const prop = (declMatch[1] ?? "").toLowerCase();
        const val = (declMatch[2] ?? "").trim();
        const declOffset = bodyStartOffset + declMatch.index;
        const pos = offsetToLineColumn(code, declOffset);

        if (seenProps.has(prop)) {
          findings.push({
            severity: "warning",
            category: "bug",
            ruleId: "CNX-CSS-002",
            message: `Duplicate property "${prop}" overrides earlier declaration in "${selector}".`,
            explanation: `Property "${prop}" was already declared on line ${seenProps.get(prop)} inside the same block.`,
            suggestedFix: `Consolidate or remove the redundant "${prop}" declaration.`,
            line: pos.line,
            column: pos.column,
          });
        } else {
          seenProps.set(prop, pos.line);
        }

        if (/!\s*important\b/i.test(val)) {
          findings.push({
            severity: "warning",
            category: "maintainability",
            ruleId: "CNX-CSS-003",
            message: `Avoid "!important" on "${prop}" when specificity can solve it.`,
            explanation:
              "Overusing !important breaks the natural cascade and makes future styling overrides brittle.",
            suggestedFix:
              "Refactor selector specificity or layer ordering instead of forcing !important.",
            line: pos.line,
            column: pos.column,
          });
        }

        // Invalid hex color literal (valid lengths are 3, 4, 6, 8)
        const hexMatches = val.matchAll(/#([0-9a-fA-F]+)\b/g);
        for (const hex of hexMatches) {
          const digits = hex[1] ?? "";
          if (![3, 4, 6, 8].includes(digits.length)) {
            findings.push({
              severity: "error",
              category: "syntax",
              ruleId: "CNX-CSS-004",
              message: `Invalid hex color "#${digits}" in "${prop}".`,
              explanation:
                "CSS hex colors must have 3, 4, 6, or 8 hexadecimal digits.",
              suggestedFix: "Use a valid 3-digit or 6-digit hex color code.",
              line: pos.line,
              column: pos.column,
            });
          }
        }

        if (/(^|\s)0(?:px|em|rem|pt|%)\b/.test(val)) {
          findings.push({
            severity: "info",
            category: "style",
            ruleId: "CNX-CSS-STY-001",
            message: `Zero length value in "${prop}" does not require a unit.`,
            explanation: "In CSS, zero lengths are unitless by convention.",
            suggestedFix: "Replace 0px/0em/0rem with 0.",
            line: pos.line,
            column: pos.column,
          });
        }
      }
    }

    return {
      metadata: {
        engineName: "CodeNexa CSS Structural & Quality Validator",
        engineVersion: "1.0.0",
        engineStatus: "full",
      },
      findings,
    };
  },
};
