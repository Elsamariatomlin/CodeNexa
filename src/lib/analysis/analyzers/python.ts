import { execFile } from "node:child_process";
import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  findHardcodedSecretPatterns,
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

/**
 * Isolated Python AST-only syntax checker script.
 * Strictly calls ast.parse() on stdin — NEVER compiles or executes user code.
 */
const PYTHON_AST_PARSE_SCRIPT = [
  "import ast, json, sys",
  "src = sys.stdin.read()",
  "try:",
  "  ast.parse(src)",
  "  print(json.dumps({'ok': True}))",
  "except SyntaxError as e:",
  "  print(json.dumps({'ok': False, 'msg': e.msg or 'SyntaxError', 'line': e.lineno or 1, 'col': e.offset or 1}))",
].join("\n");

let cachedRuffAvailable: boolean | null = null;

function runIsolatedProcess(
  command: string,
  args: string[],
  stdinText: string,
  timeoutMs = 2500
): Promise<{ stdout: string; stderr: string; exitCode: number | null } | null> {
  return new Promise((resolve) => {
    try {
      const child = execFile(
        command,
        args,
        {
          timeout: timeoutMs,
          maxBuffer: 256 * 1024,
          windowsHide: true,
        },
        (error, stdout, stderr) => {
          if (error && (error as NodeJS.ErrnoException).code === "ENOENT") {
            resolve(null);
            return;
          }
          const code =
            typeof (error as { code?: unknown } | null)?.code === "number"
              ? ((error as { code: number }).code)
              : error
              ? 1
              : 0;
          resolve({ stdout: stdout ?? "", stderr: stderr ?? "", exitCode: code });
        }
      );

      child.stdin?.on("error", () => {
        // Ignore broken pipe if child exited early
      });
      child.stdin?.end(stdinText);
    } catch {
      resolve(null);
    }
  });
}

async function tryRuffAnalysis(
  code: string,
  fileName: string
): Promise<RawFinding[] | null> {
  if (cachedRuffAvailable === false) return null;

  const res = await runIsolatedProcess(
    "ruff",
    ["check", "--output-format", "json", "--stdin-filename", fileName, "-"],
    code,
    3000
  );

  if (res === null) {
    cachedRuffAvailable = false;
    return null;
  }

  cachedRuffAvailable = true;
  if (!res.stdout.trim()) return [];

  try {
    const parsed = JSON.parse(res.stdout) as Array<{
      code?: string;
      message?: string;
      location?: { row?: number; column?: number };
      end_location?: { row?: number; column?: number };
      fix?: { message?: string };
    }>;

    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const ruleId = item.code || "RUFF";
      const isError = ruleId.startsWith("E9") || ruleId.startsWith("F") || ruleId.startsWith("S");
      return {
        severity: isError ? "error" : "warning",
        category: ruleId.startsWith("S") ? "security" : "bug",
        ruleId: `RUFF-${ruleId}`,
        message: item.message || "Ruff diagnostic reported.",
        explanation: item.message || "Ruff static analysis diagnostic.",
        suggestedFix: item.fix?.message,
        line: item.location?.row ?? 1,
        column: item.location?.column ?? 1,
        endLine: item.end_location?.row,
        endColumn: item.end_location?.column,
      };
    });
  } catch {
    return null;
  }
}

async function tryIsolatedPythonAstCheck(code: string): Promise<{
  available: boolean;
  syntaxFinding?: RawFinding;
}> {
  for (const bin of ["python", "python3"]) {
    const res = await runIsolatedProcess(
      bin,
      ["-I", "-S", "-c", PYTHON_AST_PARSE_SCRIPT],
      code,
      2500
    );
    if (res === null) continue;

    try {
      const parsed = JSON.parse(res.stdout.trim()) as {
        ok: boolean;
        msg?: string;
        line?: number;
        col?: number;
      };
      if (parsed.ok) {
        return { available: true };
      }
      return {
        available: true,
        syntaxFinding: {
          severity: "error",
          category: "syntax",
          ruleId: "CNX-PY-SYN-001",
          message: `Python syntax error: ${parsed.msg || "invalid syntax"}.`,
          explanation:
            "Python's AST parser rejected the file due to invalid syntax.",
          suggestedFix:
            "Fix indentation, missing colons, or unclosed delimiters near the indicated line.",
          line: parsed.line ?? 1,
          column: parsed.col ?? 1,
        },
      };
    } catch {
      return { available: false };
    }
  }
  return { available: false };
}

function runPythonStaticRules(code: string): RawFinding[] {
  const findings: RawFinding[] = [];
  const lines = code.split("\n");

  const importedNames: Array<{ name: string; line: number; col: number }> = [];

  lines.forEach((rawLine, index) => {
    const lineNum = index + 1;
    const stripped = rawLine.replace(/#.*$/, "");
    if (!stripped.trim()) return;

    // 1. eval() / exec()
    const evalMatch = /\b(eval|exec)\s*\(/.exec(stripped);
    if (evalMatch) {
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-PY-SEC-001",
        message: `Unsafe call to ${evalMatch[1]}() enables arbitrary code execution.`,
        explanation:
          "Dynamic evaluation of untrusted strings allows attackers to execute arbitrary Python code.",
        suggestedFix:
          "Use ast.literal_eval() for safe literal parsing or json.loads() for structured data.",
        line: lineNum,
        column: evalMatch.index + 1,
      });
    }

    // 2. SQL injection via f-string, .format(), %, or concatenation
    const sqlMatch =
      /(f["'][\s\S]*\b(?:SELECT|INSERT|UPDATE|DELETE)\b[\s\S]*\{|["'][^"']*\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^"']*["']\s*(?:\+|\.format\s*\(|%))/i.exec(
        stripped
      );
    if (sqlMatch) {
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-PY-SEC-002",
        message: "Potential SQL injection via dynamic string interpolation.",
        explanation:
          "Formatting user input directly into SQL statements permits SQL injection.",
        suggestedFix:
          'Use parameterized queries such as cursor.execute("SELECT ... WHERE email = ?", (user_email,)).',
        line: lineNum,
        column: sqlMatch.index + 1,
      });
    }

    // 3. subprocess(..., shell=True) or os.system()
    const shellMatch =
      /(\bsubprocess\.\w+\([^)]*shell\s*=\s*True|\bos\.system\s*\()/.exec(
        stripped
      );
    if (shellMatch) {
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-PY-SEC-003",
        message: "Shell command execution with shell=True / os.system() risks command injection.",
        explanation:
          "Passing interpolated input through a shell allows metacharacters to run unintended OS commands.",
        suggestedFix:
          "Use subprocess.run([...args], shell=False) with an explicit argument list.",
        line: lineNum,
        column: shellMatch.index + 1,
      });
    }

    // 4. Unsafe deserialization (pickle.loads / yaml.load without SafeLoader)
    const deserMatch =
      /(\bpickle\.loads?\s*\(|\byaml\.load\s*\((?![^)]*SafeLoader))/.exec(
        stripped
      );
    if (deserMatch) {
      findings.push({
        severity: "error",
        category: "security",
        ruleId: "CNX-PY-SEC-004",
        message: "Unsafe deserialization detected.",
        explanation:
          "pickle.load(s) and unrestricted yaml.load() can execute arbitrary code when decoding untrusted payloads.",
        suggestedFix:
          "Use json.loads() or yaml.safe_load() for untrusted input.",
        line: lineNum,
        column: deserMatch.index + 1,
      });
    }

    // 5. Bare except:
    const bareExcept = /^\s*except\s*:/.exec(stripped);
    if (bareExcept) {
      findings.push({
        severity: "warning",
        category: "bug",
        ruleId: "CNX-PY-REL-001",
        message: 'Bare "except:" catches SystemExit and KeyboardInterrupt.',
        explanation:
          "Catching all BaseException subclasses masks bugs and interferes with clean process shutdown.",
        suggestedFix: "Catch specific exception types (e.g., except ValueError as err:).",
        line: lineNum,
        column: bareExcept.index + 1,
      });
    }

    // 6. Mutable default arguments
    const mutDef = /^\s*def\s+\w+\s*\([^)]*=\s*(\[\]|\{\}|set\(\))/.exec(
      stripped
    );
    if (mutDef) {
      findings.push({
        severity: "warning",
        category: "bug",
        ruleId: "CNX-PY-BUG-001",
        message: "Mutable default argument shared across function invocations.",
        explanation:
          "Python evaluates default parameter values once at definition time, causing state leaks across calls.",
        suggestedFix:
          "Default to None and initialize inside the function body (e.g., if cache is None: cache = []).",
        line: lineNum,
        column: mutDef.index + 1,
      });
    }

    // 7. Unmanaged resource handles (sqlite3.connect / open without `with`)
    const resourceMatch = /\b(sqlite3\.connect|open)\s*\(/.exec(stripped);
    if (resourceMatch && !/^\s*with\b/.test(stripped)) {
      findings.push({
        severity: "warning",
        category: "maintainability",
        ruleId: "CNX-PY-REL-002",
        message: `Resource opened via ${resourceMatch[1]}() without a "with" context manager.`,
        explanation:
          "Opening connections or files without a context manager risks leaking descriptors on exceptions.",
        suggestedFix: `Wrap ${resourceMatch[1]}() in a "with" statement (or contextlib.closing).`,
        line: lineNum,
        column: resourceMatch.index + 1,
      });
    }

    // 8. Wildcard imports
    const starImport = /^\s*from\s+[\w.]+\s+import\s+\*/.exec(stripped);
    if (starImport) {
      findings.push({
        severity: "info",
        category: "maintainability",
        ruleId: "CNX-PY-MNT-001",
        message: "Wildcard import pollutes the local namespace.",
        explanation:
          "Importing * makes it difficult to trace symbol origins and can shadow existing names.",
        suggestedFix: "Import only the specific symbols required.",
        line: lineNum,
        column: starImport.index + 1,
      });
    }

    // Collect top-level imports for unused-import check
    const simpleImport = /^import\s+([a-zA-Z_]\w*)(?:\s+as\s+([a-zA-Z_]\w*))?/.exec(
      stripped
    );
    if (simpleImport) {
      const boundName = simpleImport[2] || simpleImport[1];
      importedNames.push({ name: boundName, line: lineNum, col: 1 });
    }
  });

  // 9. Unused simple imports
  for (const imp of importedNames) {
    const usageRegex = new RegExp(`\\b${imp.name}\\b`, "g");
    const matches = code.match(usageRegex) ?? [];
    if (matches.length <= 1) {
      findings.push({
        severity: "info",
        category: "style",
        ruleId: "CNX-PY-STY-001",
        message: `Imported module "${imp.name}" appears unused.`,
        explanation:
          "Unused imports add unnecessary startup overhead and clutter module dependencies.",
        suggestedFix: `Remove the unused "import ${imp.name}" statement.`,
        line: imp.line,
        column: imp.col,
      });
    }
  }

  findings.push(...findHardcodedSecretPatterns(code, "CNX-PY-SEC-005"));

  // Check basic unclosed parentheses/brackets if python AST isn't available
  const tripleQuoteCount = (code.match(/"""/g) ?? []).length;
  if (tripleQuoteCount % 2 !== 0) {
    const pos = offsetToLineColumn(code, code.lastIndexOf('"""'));
    findings.push({
      severity: "error",
      category: "syntax",
      ruleId: "CNX-PY-SYN-002",
      message: "Unterminated triple-quoted string literal.",
      explanation: 'A """ docstring or multi-line string is not closed.',
      suggestedFix: 'Add a closing """ delimiter.',
      line: pos.line,
      column: pos.column,
    });
  }

  return findings;
}

export const pythonAnalyzer: LanguageAnalyzer = {
  language: "python",
  async analyze({ code, fileName }): Promise<RawAnalyzerOutput> {
    const findings: RawFinding[] = [];

    // Prefer Ruff when verified installed on the host
    const ruffFindings = await tryRuffAnalysis(code, fileName);
    if (ruffFindings !== null) {
      findings.push(...ruffFindings);
      findings.push(...runPythonStaticRules(code));
      return {
        metadata: {
          engineName: "Ruff + CodeNexa Python Security Rules",
          engineVersion: "ruff",
          engineStatus: "full",
        },
        findings,
      };
    }

    // Fallback: isolated Python ast.parse() (read-only syntax parsing) + static security rules
    const astResult = await tryIsolatedPythonAstCheck(code);
    if (astResult.syntaxFinding) {
      findings.push(astResult.syntaxFinding);
    }

    findings.push(...runPythonStaticRules(code));

    return {
      metadata: {
        engineName: astResult.available
          ? "Python AST Parser + CodeNexa Security Rules"
          : "CodeNexa Python Static Rules",
        engineVersion: astResult.available ? "python3-ast" : "1.0",
        engineStatus: astResult.available ? "full" : "basic",
        limitationNotice: astResult.available
          ? "Ruff is not installed in this environment; using isolated Python AST syntax checking plus CodeNexa static security/quality rules."
          : "Neither Ruff nor Python 3 is available in this runtime; using deterministic lexical/security rules only.",
      },
      findings,
    };
  },
};
