import { Linter } from "eslint";
import ts from "typescript";
import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  findHardcodedSecretPatterns,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

const eslintLinter = new Linter({ configType: "flat" });

const ESLINT_RULES: Record<string, Linter.RuleEntry> = {
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-script-url": "error",
  "no-debugger": "error",
  "no-dupe-keys": "error",
  "no-duplicate-case": "error",
  "no-unreachable": "error",
  "no-self-assign": "error",
  "no-self-compare": "error",
  "use-isnan": "error",
  "valid-typeof": "error",
  "no-loss-of-precision": "error",
  "no-constant-condition": "warn",
  "no-empty": "warn",
  "no-unused-vars": ["warn", { args: "after-used", ignoreRestSiblings: true }],
  "no-var": "warn",
  eqeqeq: ["warn", "smart"],
  "prefer-const": "warn",
  "no-console": "warn",
};

const RULE_SUGGESTIONS: Record<
  string,
  { category: RawFinding["category"]; fix: string; explanation?: string }
> = {
  "no-eval": {
    category: "security",
    explanation:
      "eval() compiles and runs arbitrary strings as JavaScript, creating severe code-injection risks.",
    fix: "Replace eval() with JSON.parse() or an explicit parser.",
  },
  "no-implied-eval": {
    category: "security",
    fix: "Pass a function reference instead of a string to setTimeout/setInterval.",
  },
  "no-new-func": {
    category: "security",
    fix: "Avoid constructing functions dynamically from strings; define static functions instead.",
  },
  "no-script-url": {
    category: "security",
    fix: "Replace javascript: URLs with proper event handlers or safe routes.",
  },
  "no-var": {
    category: "maintainability",
    fix: "Use const (or let when reassigned) for predictable block scoping.",
  },
  eqeqeq: {
    category: "bug",
    fix: "Use strict equality (=== or !==) to avoid implicit type coercion bugs.",
  },
  "no-unused-vars": {
    category: "maintainability",
    fix: "Remove unused variables or prefix intentionally ignored parameters with an underscore.",
  },
  "no-unreachable": {
    category: "bug",
    fix: "Remove dead code after return, throw, break, or continue statements.",
  },
  "no-empty": {
    category: "maintainability",
    fix: "Handle the block explicitly or add a comment explaining why it is intentionally empty.",
  },
  "no-debugger": {
    category: "bug",
    fix: "Remove debugger statements before committing production code.",
  },
  "prefer-const": {
    category: "style",
    fix: "Declare bindings that are never reassigned with const.",
  },
  "no-console": {
    category: "style",
    explanation:
      "Direct console statements can leak sensitive details and clutter production stdout.",
    fix: "Use a structured logger with configurable log levels and PII redaction.",
  },
};

function scanJsAstSecurity(code: string, fileName: string): RawFinding[] {
  const findings: RawFinding[] = [];
  const isJsx = /\.(jsx|tsx)$/i.test(fileName);
  const sourceFile = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
    true,
    isJsx ? ts.ScriptKind.JSX : ts.ScriptKind.JS
  );

  const getPos = (node: ts.Node) => {
    const lc = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    return { line: lc.line + 1, column: lc.character + 1 };
  };

  const visit = (node: ts.Node) => {
    // 1. Hardcoded secret fallback: process.env.SECRET || "fallback"
    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      const leftText = node.left.getText(sourceFile);
      if (
        /process\.env\.[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD)/i.test(leftText) &&
        ts.isStringLiteralLike(node.right) &&
        node.right.text.length >= 4
      ) {
        const pos = getPos(node);
        findings.push({
          severity: "error",
          category: "security",
          ruleId: "CNX-JS-SEC-001",
          message: "Hardcoded fallback secret for environment variable.",
          explanation:
            "Falling back to a static literal when a secret environment variable is missing enables forged tokens or compromised credentials.",
          suggestedFix:
            "Fail fast at startup if the required environment variable is undefined instead of providing a hardcoded fallback.",
          line: pos.line,
          column: pos.column,
        });
      }
    }

    // 2. innerHTML / outerHTML assignment XSS sink
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      (node.left.name.text === "innerHTML" || node.left.name.text === "outerHTML")
    ) {
      const pos = getPos(node);
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-JS-SEC-002",
        message: `Unsafe assignment to "${node.left.name.text}" may allow XSS.`,
        explanation:
          "Injecting unescaped strings into innerHTML/outerHTML executes attacker-controlled HTML and script payloads.",
        suggestedFix:
          "Use textContent for plain text or sanitize markup with a trusted HTML sanitizer.",
        line: pos.line,
        column: pos.column,
      });
    }

    // 3. SQL template interpolation in .query(...) / .execute(...)
    if (ts.isCallExpression(node)) {
      const calleeText = node.expression.getText(sourceFile);

      if (/\.(query|execute)\s*$/.test(calleeText) && node.arguments.length > 0) {
        const firstArg = node.arguments[0];
        const argText = firstArg.getText(sourceFile);
        const isInterpolatedSql =
          (ts.isTemplateExpression(firstArg) ||
            (ts.isBinaryExpression(firstArg) &&
              firstArg.operatorToken.kind === ts.SyntaxKind.PlusToken)) &&
          /\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(argText);

        if (isInterpolatedSql) {
          const pos = getPos(firstArg);
          findings.push({
            severity: "error",
            category: "security",
            ruleId: "CNX-JS-SEC-003",
            message: "Potential SQL injection via dynamic query string concatenation.",
            explanation:
              "Building SQL queries with template interpolation or string concatenation allows untrusted input to alter query structure.",
            suggestedFix:
              "Use parameterized queries / prepared statements with bound parameters.",
            line: pos.line,
            column: pos.column,
          });
        }
      }

      // 4. Shell execution via exec/execSync with dynamic command
      if (
        /(^|\.)(exec|execSync)$/.test(calleeText) &&
        node.arguments.length > 0 &&
        !ts.isStringLiteral(node.arguments[0])
      ) {
        const pos = getPos(node);
        findings.push({
          severity: "error",
          category: "security",
          ruleId: "CNX-JS-SEC-004",
          message: "Dynamic shell command passed to exec/execSync.",
          explanation:
            "Interpolating variables into a shell command string enables OS command injection.",
          suggestedFix:
            "Use execFile/spawn with an explicit argument array and shell: false.",
          line: pos.line,
          column: pos.column,
        });
      }

      // 5. Potential PII logging
      if (/^console\.(log|info|debug)$/.test(calleeText)) {
        const argsText = node.arguments.map((a) => a.getText(sourceFile)).join(" ");
        if (/\b(email|password|passwd|token|secret|ssn)\b/i.test(argsText)) {
          const pos = getPos(node);
          findings.push({
            severity: "warning",
            category: "security",
            ruleId: "CNX-JS-PRV-001",
            message: "Sensitive user data or credentials logged to console.",
            explanation:
              "Logging emails, passwords, or session tokens exposes private data in shared log streams.",
            suggestedFix:
              "Redact sensitive fields and log only non-sensitive identifiers (such as userId).",
            line: pos.line,
            column: pos.column,
          });
        }
      }
    }

    // 6. React dangerouslySetInnerHTML
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(sourceFile) === "dangerouslySetInnerHTML"
    ) {
      const pos = getPos(node);
      findings.push({
        severity: "warning",
        category: "security",
        ruleId: "CNX-JS-SEC-005",
        message: "Use of dangerouslySetInnerHTML requires strict sanitization.",
        explanation:
          "Rendering raw HTML bypasses React's built-in XSS escaping.",
        suggestedFix:
          "Render structured JSX instead, or sanitize input with DOMPurify before passing it.",
        line: pos.line,
        column: pos.column,
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return findings;
}

export const javascriptAnalyzer: LanguageAnalyzer = {
  language: "javascript",
  analyze({ code, fileName }): RawAnalyzerOutput {
    const findings: RawFinding[] = [];
    const isCommonJs = /\.cjs$/i.test(fileName);

    const messages = eslintLinter.verify(
      code,
      [
        {
          languageOptions: {
            ecmaVersion: "latest",
            sourceType: isCommonJs ? "script" : "module",
            parserOptions: {
              ecmaFeatures: { jsx: true },
            },
          },
          rules: ESLINT_RULES,
        },
      ],
      { filename: fileName }
    );

    for (const msg of messages) {
      const ruleId = msg.ruleId ?? "CNX-JS-SYNTAX";
      const meta = RULE_SUGGESTIONS[ruleId];
      const isConsole = ruleId === "no-console";

      findings.push({
        severity: msg.fatal || msg.severity === 2 ? "error" : isConsole ? "info" : "warning",
        category: msg.fatal ? "syntax" : meta?.category ?? "maintainability",
        ruleId,
        message: msg.message,
        explanation: meta?.explanation ?? msg.message,
        suggestedFix: meta?.fix,
        line: msg.line || 1,
        column: msg.column || 1,
        endLine: msg.endLine,
        endColumn: msg.endColumn,
      });
    }

    findings.push(...scanJsAstSecurity(code, fileName));
    findings.push(...findHardcodedSecretPatterns(code, "CNX-JS-SEC-006"));

    return {
      metadata: {
        engineName: "ESLint 9 + TypeScript AST Security Rules",
        engineVersion: "9.39.5",
        engineStatus: "full",
      },
      findings,
    };
  },
};
