import ts from "typescript";
import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  findHardcodedSecretPatterns,
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

export const typescriptAnalyzer: LanguageAnalyzer = {
  language: "typescript",
  analyze({ code, fileName }): RawAnalyzerOutput {
    const findings: RawFinding[] = [];
    const isTsx = /\.tsx$/i.test(fileName);

    // 1. In-memory syntax diagnostics via TypeScript Compiler API (never executes code)
    const transpiled = ts.transpileModule(code, {
      fileName,
      reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
        jsx: isTsx ? ts.JsxEmit.Preserve : ts.JsxEmit.None,
      },
    });

    const sourceFile = ts.createSourceFile(
      fileName,
      code,
      ts.ScriptTarget.Latest,
      true,
      isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    );

    for (const diag of transpiled.diagnostics ?? []) {
      const start = diag.start ?? 0;
      const lc = sourceFile.getLineAndCharacterOfPosition(start);
      const message = ts.flattenDiagnosticMessageText(diag.messageText, " ");
      findings.push({
        severity:
          diag.category === ts.DiagnosticCategory.Error ? "error" : "warning",
        category: "syntax",
        ruleId: `TS${diag.code}`,
        message,
        explanation: `TypeScript parser diagnostic TS${diag.code}: ${message}`,
        suggestedFix: "Correct the TypeScript syntax error at the highlighted location.",
        line: lc.line + 1,
        column: lc.character + 1,
      });
    }

    // 2. Comment directives: @ts-ignore / @ts-nocheck
    const directiveRegex = /\/\/\s*@(ts-ignore|ts-nocheck)\b/g;
    let dirMatch: RegExpExecArray | null;
    while ((dirMatch = directiveRegex.exec(code)) !== null) {
      const pos = offsetToLineColumn(code, dirMatch.index);
      findings.push({
        severity: "warning",
        category: "maintainability",
        ruleId: "CNX-TS-002",
        message: `Type suppression directive "@${dirMatch[1]}" hides type safety errors.`,
        explanation:
          "Suppressing TypeScript checks silently masks real type mismatches and refactoring regressions.",
        suggestedFix:
          "Fix the underlying type error or use @ts-expect-error with an explanatory comment.",
        line: pos.line,
        column: pos.column,
      });
    }

    const getPos = (node: ts.Node) => {
      const lc = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      return { line: lc.line + 1, column: lc.character + 1 };
    };

    const visit = (node: ts.Node) => {
      // Explicit any type annotation
      if (node.kind === ts.SyntaxKind.AnyKeyword) {
        const pos = getPos(node);
        findings.push({
          severity: "warning",
          category: "maintainability",
          ruleId: "CNX-TS-001",
          message: 'Explicit "any" type disables static type checking.',
          explanation:
            "Using any bypasses TypeScript's type guarantees and allows runtime property errors.",
          suggestedFix:
            "Replace any with a specific interface, generic parameter, or unknown with type narrowing.",
          line: pos.line,
          column: pos.column,
        });
      }

      // Non-null assertion operator (!)
      if (ts.isNonNullExpression(node)) {
        const pos = getPos(node);
        findings.push({
          severity: "info",
          category: "bug",
          ruleId: "CNX-TS-003",
          message: "Non-null assertion (!) bypasses null/undefined safety checks.",
          explanation:
            "Asserting non-null can throw a TypeError at runtime if the value is unexpectedly null or undefined.",
          suggestedFix:
            "Use optional chaining (?.) or an explicit null check before dereferencing.",
          line: pos.line,
          column: pos.column,
        });
      }

      // var declarations
      if (
        ts.isVariableDeclarationList(node) &&
        (node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0
      ) {
        const pos = getPos(node);
        findings.push({
          severity: "warning",
          category: "maintainability",
          ruleId: "CNX-TS-004",
          message: 'Avoid "var" declarations; use "const" or "let".',
          explanation:
            "var is function-scoped and hoisted, leading to subtle shadowing bugs.",
          suggestedFix: "Replace var with const or let.",
          line: pos.line,
          column: pos.column,
        });
      }

      // debugger statement
      if (node.kind === ts.SyntaxKind.DebuggerStatement) {
        const pos = getPos(node);
        findings.push({
          severity: "error",
          category: "bug",
          ruleId: "CNX-TS-005",
          message: "Unexpected debugger statement.",
          explanation:
            "Leaving debugger statements in source code halts execution in browsers with dev tools open.",
          suggestedFix: "Remove the debugger statement.",
          line: pos.line,
          column: pos.column,
        });
      }

      // Empty catch block
      if (ts.isCatchClause(node) && node.block.statements.length === 0) {
        const pos = getPos(node);
        findings.push({
          severity: "warning",
          category: "bug",
          ruleId: "CNX-TS-006",
          message: "Empty catch block silently swallows errors.",
          explanation:
            "Ignoring caught exceptions hides failures and makes production incidents hard to diagnose.",
          suggestedFix:
            "Log, handle, or rethrow the error instead of leaving the catch block empty.",
          line: pos.line,
          column: pos.column,
        });
      }

      // Loose equality == / != (except null checks)
      if (
        ts.isBinaryExpression(node) &&
        (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken ||
          node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken)
      ) {
        const isNullCheck =
          node.left.kind === ts.SyntaxKind.NullKeyword ||
          node.right.kind === ts.SyntaxKind.NullKeyword;
        if (!isNullCheck) {
          const pos = getPos(node);
          findings.push({
            severity: "warning",
            category: "bug",
            ruleId: "CNX-TS-007",
            message: "Use strict equality (=== / !==) instead of loose equality.",
            explanation:
              "Loose equality performs implicit type coercion that can produce unexpected matches.",
            suggestedFix: "Replace == with === (or != with !==).",
            line: pos.line,
            column: pos.column,
          });
        }
      }

      // innerHTML / outerHTML XSS sink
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
          ruleId: "CNX-TS-SEC-001",
          message: `Unsafe assignment to "${node.left.name.text}" may enable XSS.`,
          explanation:
            "Assigning untrusted HTML strings to innerHTML/outerHTML can execute malicious scripts.",
          suggestedFix:
            "Use textContent or sanitize HTML strictly before rendering.",
          line: pos.line,
          column: pos.column,
        });
      }

      // Hardcoded env fallback secret
      if (
        ts.isBinaryExpression(node) &&
        (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
          node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) &&
        /process\.env\.[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD)/i.test(
          node.left.getText(sourceFile)
        ) &&
        ts.isStringLiteralLike(node.right)
      ) {
        const pos = getPos(node);
        findings.push({
          severity: "error",
          category: "security",
          ruleId: "CNX-TS-SEC-002",
          message: "Hardcoded fallback secret for environment variable.",
          explanation:
            "Providing a static fallback secret compromises authentication whenever env vars are unset.",
          suggestedFix: "Throw an initialization error if the env var is missing.",
          line: pos.line,
          column: pos.column,
        });
      }

      // eval(), new Function(), SQL interpolation, console.log
      if (ts.isCallExpression(node)) {
        const callee = node.expression.getText(sourceFile);
        if (callee === "eval") {
          const pos = getPos(node);
          findings.push({
            severity: "error",
            category: "security",
            ruleId: "CNX-TS-SEC-003",
            message: "Direct call to eval() introduces code-injection risk.",
            explanation:
              "eval() compiles and runs arbitrary code strings at runtime.",
            suggestedFix: "Replace eval() with JSON.parse() or safe data parsing.",
            line: pos.line,
            column: pos.column,
          });
        } else if (/^console\.(log|debug|info)$/.test(callee)) {
          const pos = getPos(node);
          const argsText = node.arguments.map((a) => a.getText(sourceFile)).join(" ");
          const hasSensitive = /\b(email|password|token|secret|key)\b/i.test(argsText);
          findings.push({
            severity: hasSensitive ? "warning" : "info",
            category: hasSensitive ? "security" : "style",
            ruleId: hasSensitive ? "CNX-TS-PRV-001" : "CNX-TS-008",
            message: hasSensitive
              ? "Potential secret or PII written to console output."
              : "Console statement left in TypeScript source.",
            explanation: hasSensitive
              ? "Printing tokens, keys, or personal data to stdout risks leaking sensitive values in logs."
              : "Consider removing debug console calls or using a structured logger.",
            suggestedFix: hasSensitive
              ? "Remove sensitive values from log calls."
              : "Replace with a structured logger or remove before production.",
            line: pos.line,
            column: pos.column,
          });
        } else if (
          /\.(query|execute)$/.test(callee) &&
          node.arguments.length > 0 &&
          (ts.isTemplateExpression(node.arguments[0]) ||
            (ts.isBinaryExpression(node.arguments[0]) &&
              node.arguments[0].operatorToken.kind === ts.SyntaxKind.PlusToken)) &&
          /\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(
            node.arguments[0].getText(sourceFile)
          )
        ) {
          const pos = getPos(node.arguments[0]);
          findings.push({
            severity: "error",
            category: "security",
            ruleId: "CNX-TS-SEC-004",
            message: "Potential SQL injection via dynamic query string interpolation.",
            explanation:
              "Constructing SQL queries with interpolated values allows SQL injection attacks.",
            suggestedFix: "Pass query values using parameterized placeholders.",
            line: pos.line,
            column: pos.column,
          });
        }
      }

      if (
        ts.isNewExpression(node) &&
        node.expression.getText(sourceFile) === "Function"
      ) {
        const pos = getPos(node);
        findings.push({
          severity: "error",
          category: "security",
          ruleId: "CNX-TS-SEC-005",
          message: "Dynamic code creation via new Function() is unsafe.",
          explanation:
            "new Function() evaluates string arguments similarly to eval().",
          suggestedFix: "Replace with a statically defined TypeScript function.",
          line: pos.line,
          column: pos.column,
        });
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    findings.push(...findHardcodedSecretPatterns(code, "CNX-TS-SEC-006"));

    return {
      metadata: {
        engineName: `TypeScript ${ts.version} AST + Security Rules`,
        engineVersion: ts.version,
        engineStatus: "full",
      },
      findings,
    };
  },
};
