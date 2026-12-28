"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  FileCode2,
  GitBranch,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

type Severity = "critical" | "warning" | "suggestion";

interface ShowcaseFinding {
  id: string;
  line: number;
  severity: Severity;
  rule: string;
  category: string;
  title: string;
  explanation: string;
  removeLine: string;
  addLine: string;
}

interface ShowcaseFile {
  id: string;
  name: string;
  path: string;
  language: string;
  score: number;
  statusLabel: string;
  lines: string[];
  findings: ShowcaseFinding[];
}

const SHOWCASE_FILES: ShowcaseFile[] = [
  {
    id: "auth-middleware",
    name: "authMiddleware.js",
    path: "src/middleware/authMiddleware.js",
    language: "JavaScript",
    score: 71,
    statusLabel: "3 findings",
    lines: [
      'import jwt from "jsonwebtoken";',
      "",
      'const JWT_SECRET = process.env.JWT_SECRET || "dev-fallback-secret";',
      "",
      "export async function verifySession(req, res, next) {",
      "  const authHeader = req.headers.authorization;",
      "  if (!authHeader) {",
      '    return res.status(401).json({ error: "Missing authorization header" });',
      "  }",
      "",
      '  const token = authHeader.split(" ")[1];',
      "  try {",
      "    const decoded = jwt.verify(token, JWT_SECRET);",
      "    req.user = decoded;",
      '    console.log("Authenticated user:", decoded.email);',
      "    return next();",
      "  } catch (err) {",
      '    return res.status(403).json({ error: "Invalid token", details: err.message });',
      "  }",
      "}",
    ],
    findings: [
      {
        id: "f-js-1",
        line: 3,
        severity: "critical",
        rule: "CNX-SEC-004",
        category: "Security",
        title: "Hardcoded fallback JWT secret",
        explanation:
          "Defaulting to a static secret string allows forged session tokens whenever JWT_SECRET is missing from the environment.",
        removeLine: 'const JWT_SECRET = process.env.JWT_SECRET || "dev-fallback-secret";',
        addLine: 'const JWT_SECRET = assertEnv("JWT_SECRET");',
      },
      {
        id: "f-js-2",
        line: 15,
        severity: "warning",
        rule: "CNX-PRV-012",
        category: "Privacy",
        title: "PII written directly to stdout",
        explanation:
          "Logging raw user email addresses exposes personal identifiers in shared log streams and third-party aggregators.",
        removeLine: 'console.log("Authenticated user:", decoded.email);',
        addLine: 'logger.debug({ userId: decoded.sub }, "Session verified");',
      },
      {
        id: "f-js-3",
        line: 18,
        severity: "suggestion",
        rule: "CNX-SEC-019",
        category: "Hardening",
        title: "Avoid returning internal JWT parser errors",
        explanation:
          "Exposing err.message reveals token structure and signature details to callers. Return a fixed client message instead.",
        removeLine: 'return res.status(403).json({ error: "Invalid token", details: err.message });',
        addLine: 'return res.status(403).json({ error: "Invalid or expired session token" });',
      },
    ],
  },
  {
    id: "order-queries",
    name: "order_queries.py",
    path: "services/billing/order_queries.py",
    language: "Python",
    score: 64,
    statusLabel: "3 findings",
    lines: [
      "import sqlite3",
      "from typing import List, Dict",
      "",
      "def fetch_user_orders(db_path: str, user_email: str) -> List[Dict]:",
      "    conn = sqlite3.connect(db_path)",
      "    cursor = conn.cursor()",
      "",
      '    query = f"SELECT id, total, status FROM orders WHERE email = \'{user_email}\'"',
      "    cursor.execute(query)",
      "    rows = cursor.fetchall()",
      "",
      "    results = []",
      "    for row in rows:",
      '        results.append({"id": row[0], "total": row[1], "status": row[2]})',
      "",
      "    return results",
    ],
    findings: [
      {
        id: "f-py-1",
        line: 8,
        severity: "critical",
        rule: "CNX-SEC-001",
        category: "Security",
        title: "SQL injection via f-string interpolation",
        explanation:
          "Interpolating user_email directly into the SQL statement enables arbitrary query injection. Bind parameters instead.",
        removeLine: 'query = f"SELECT id, total, status FROM orders WHERE email = \'{user_email}\'"',
        addLine: 'cursor.execute("SELECT id, total, status FROM orders WHERE email = ?", (user_email,))',
      },
      {
        id: "f-py-2",
        line: 5,
        severity: "warning",
        rule: "CNX-REL-008",
        category: "Reliability",
        title: "Database connection is never closed",
        explanation:
          "Opening sqlite3.connect() without a context manager leaks file descriptors and locks on unhandled exceptions.",
        removeLine: "conn = sqlite3.connect(db_path)",
        addLine: "with contextlib.closing(sqlite3.connect(db_path)) as conn:",
      },
      {
        id: "f-py-3",
        line: 10,
        severity: "suggestion",
        rule: "CNX-MNT-021",
        category: "Maintainability",
        title: "Unbounded fetchall() on user order history",
        explanation:
          "Loading all rows eagerly can spike memory on high-volume accounts. Add explicit LIMIT/OFFSET pagination.",
        removeLine: "rows = cursor.fetchall()",
        addLine: "rows = cursor.fetchmany(limit)",
      },
    ],
  },
];

const QUEUE_ITEMS = [
  { id: "auth-middleware", name: "authMiddleware.js", score: 71, dot: "bg-[#FF5C5C]" },
  { id: "order-queries", name: "order_queries.py", score: 64, dot: "bg-[#FF5C5C]" },
  { id: "rate-limiter", name: "rateLimiter.js", score: 93, dot: "bg-[#C6F52A]", disabled: true },
  { id: "webhook-verify", name: "webhook_verify.py", score: 95, dot: "bg-[#C6F52A]", disabled: true },
];

function getSeverityStyle(severity: Severity) {
  switch (severity) {
    case "critical":
      return {
        label: "Critical",
        dot: "bg-[#FF5C5C]",
        text: "text-[#FF5C5C]",
        badge: "border-[#FF5C5C]/30 bg-[#FF5C5C]/10 text-[#FF7A7A]",
        lineBg: "bg-[#FF5C5C]/[0.09] border-l-2 border-[#FF5C5C]",
      };
    case "warning":
      return {
        label: "Warning",
        dot: "bg-[#EAB308]",
        text: "text-[#EAB308]",
        badge: "border-[#EAB308]/30 bg-[#EAB308]/10 text-[#FACC15]",
        lineBg: "bg-[#EAB308]/[0.08] border-l-2 border-[#EAB308]",
      };
    case "suggestion":
      return {
        label: "AI Suggestion",
        dot: "bg-[#C6F52A]",
        text: "text-[#C6F52A]",
        badge: "border-[#C6F52A]/30 bg-[#C6F52A]/10 text-[#C6F52A]",
        lineBg: "bg-[#C6F52A]/[0.07] border-l-2 border-[#C6F52A]",
      };
  }
}

export function ProductShowcase() {
  const [activeFileId, setActiveFileId] = useState<string>(SHOWCASE_FILES[0].id);
  const activeFile =
    SHOWCASE_FILES.find((f) => f.id === activeFileId) ?? SHOWCASE_FILES[0];
  const [selectedFindingId, setSelectedFindingId] = useState<string>(
    SHOWCASE_FILES[0].findings[0].id
  );

  const activeFinding =
    activeFile.findings.find((f) => f.id === selectedFindingId) ??
    activeFile.findings[0];

  const handleSelectFile = (fileId: string) => {
    const nextFile = SHOWCASE_FILES.find((f) => f.id === fileId);
    if (!nextFile) return;
    setActiveFileId(nextFile.id);
    setSelectedFindingId(nextFile.findings[0].id);
  };

  const findingByLine = new Map(activeFile.findings.map((f) => [f.line, f]));
  const activeSeverity = getSeverityStyle(activeFinding.severity);

  return (
    <div className="relative">
      {/* Subtle electric-lime hairline highlight along the top frame edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 -top-px h-px bg-gradient-to-r from-transparent via-[#C6F52A]/45 to-transparent"
      />

      <div className="overflow-hidden rounded-lg border border-[#292D2A] bg-[#0C0F0D]">
        {/* Top Workspace Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#292D2A] bg-[#0F1310] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#292D2A]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#292D2A]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#292D2A]" />
            </div>
            <div className="h-3.5 w-px bg-[#292D2A]" aria-hidden="true" />
            <div className="flex items-center gap-1.5 font-mono text-xs text-[#A0A5A1]">
              <GitBranch className="h-3.5 w-3.5 text-[#6E7470]" />
              <span className="hidden sm:inline">codenexa/core-api</span>
              <span className="text-[#6E7470] hidden sm:inline">/</span>
              <span className="text-[#F5F5F5]">{activeFile.path}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono text-xs">
            <div className="flex items-center gap-1.5 text-[#A0A5A1]">
              <span>Quality</span>
              <span className="font-semibold text-[#C6F52A]">
                {activeFile.score}/100
              </span>
            </div>
            <span className="h-3.5 w-px bg-[#292D2A]" aria-hidden="true" />
            <span className="text-[#A0A5A1]">{activeFile.language}</span>
          </div>
        </div>

        {/* 3-Pane IDE Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left File Queue (Desktop) */}
          <div className="hidden border-r border-[#292D2A] bg-[#0A0D0B] lg:col-span-2 lg:flex lg:flex-col">
            <div className="border-b border-[#292D2A] px-3.5 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
              Review Queue
            </div>
            <div className="flex-1 py-1.5">
              {QUEUE_ITEMS.map((item) => {
                const isSelected = item.id === activeFile.id;
                if (item.disabled) {
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-3.5 py-2 font-mono text-[11px] text-[#6E7470]"
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0">{item.score}</span>
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectFile(item.id)}
                    className={`flex w-full items-center justify-between px-3.5 py-2 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? "border-l-2 border-[#C6F52A] bg-[#141916] text-[#F5F5F5]"
                        : "border-l-2 border-transparent text-[#A0A5A1] hover:bg-[#101412] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span
                      className={`shrink-0 ${
                        isSelected ? "text-[#C6F52A]" : "text-[#6E7470]"
                      }`}
                    >
                      {item.score}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-[#292D2A] px-3.5 py-3 font-mono text-[10px] text-[#6E7470]">
              <div className="flex items-center justify-between">
                <span>Engine</span>
                <span className="text-[#A0A5A1]">AST + AI</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span>Latency</span>
                <span className="text-[#C6F52A]">1.4s</span>
              </div>
            </div>
          </div>

          {/* Center Code Editor Pane */}
          <div className="border-b border-[#292D2A] bg-[#080A09] lg:col-span-6 lg:border-r lg:border-b-0">
            {/* Mobile / Tablet File Switcher Tabs */}
            <div className="flex items-center justify-between border-b border-[#292D2A] bg-[#0B0E0C] px-3 py-1.5">
              <div className="flex items-center gap-1" role="tablist" aria-label="Sample source files">
                {SHOWCASE_FILES.map((file) => {
                  const selected = file.id === activeFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => handleSelectFile(file.id)}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                        selected
                          ? "bg-[#151A17] text-[#F5F5F5] ring-1 ring-[#292D2A]"
                          : "text-[#6E7470] hover:text-[#A0A5A1]"
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[#C6F52A]" />
                      {file.name}
                    </button>
                  );
                })}
              </div>
              <span className="hidden font-mono text-[11px] text-[#6E7470] sm:inline">
                Click a highlighted line to inspect
              </span>
            </div>

            {/* Monospace Code Surface */}
            <div className="overflow-x-auto py-3 font-mono text-[12px] leading-[1.75]">
              {activeFile.lines.map((lineText, idx) => {
                const lineNum = idx + 1;
                const finding = findingByLine.get(lineNum);
                const isSelectedLine = finding?.id === activeFinding.id;
                const severityStyle = finding
                  ? getSeverityStyle(finding.severity)
                  : null;

                return (
                  <div
                    key={`${activeFile.id}-${lineNum}`}
                    onClick={
                      finding
                        ? () => setSelectedFindingId(finding.id)
                        : undefined
                    }
                    className={`group flex items-center px-4 transition-colors ${
                      finding
                        ? `${severityStyle?.lineBg} cursor-pointer ${
                            isSelectedLine ? "brightness-125" : "hover:brightness-110"
                          }`
                        : "border-l-2 border-transparent"
                    }`}
                  >
                    <span className="w-8 shrink-0 select-none text-right pr-3 text-[11px] text-[#555B57]">
                      {String(lineNum).padStart(2, "0")}
                    </span>

                    <span className="w-4 shrink-0 select-none">
                      {finding ? (
                        <span
                          className={`inline-block h-1.5 w-1.5 rounded-full ${severityStyle?.dot}`}
                          title={finding.title}
                        />
                      ) : null}
                    </span>

                    <pre className="whitespace-pre text-[#D6DBD7]">
                      {lineText || " "}
                    </pre>

                    {finding && (
                      <span
                        className={`ml-auto hidden shrink-0 pl-4 text-[10px] font-medium xl:inline ${severityStyle?.text}`}
                      >
                        {finding.rule}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right AI Diagnostics & Patch Inspector */}
          <div className="flex flex-col bg-[#0C0F0D] lg:col-span-4">
            <div className="flex items-center justify-between border-b border-[#292D2A] bg-[#0F1310] px-4 py-2.5">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#F5F5F5]">
                <Sparkles className="h-3.5 w-3.5 text-[#C6F52A]" />
                <span>Diagnostics</span>
              </div>
              <span className="font-mono text-[11px] text-[#A0A5A1]">
                {activeFile.statusLabel}
              </span>
            </div>

            {/* Active Finding Detail */}
            <div className="flex-1 space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${activeSeverity.badge}`}
                >
                  {activeFinding.severity === "critical" ? (
                    <ShieldAlert className="h-3 w-3" />
                  ) : activeFinding.severity === "warning" ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {activeSeverity.label}
                </span>
                <span className="font-mono text-[11px] text-[#6E7470]">
                  Line {activeFinding.line} · {activeFinding.rule}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold tracking-tight text-[#F5F5F5]">
                  {activeFinding.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A0A5A1]">
                  {activeFinding.explanation}
                </p>
              </div>

              {/* Suggested Patch Diff */}
              <div className="overflow-hidden rounded border border-[#292D2A] bg-[#080A09]">
                <div className="flex items-center justify-between border-b border-[#292D2A] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#6E7470]">
                  <span>AI Suggested Fix</span>
                  <span className="inline-flex items-center gap-1 text-[#C6F52A]">
                    <Check className="h-3 w-3" />
                    Verified rule
                  </span>
                </div>
                <div className="space-y-1 p-2.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
                  <div className="rounded bg-[#FF5C5C]/10 px-2 py-1 text-[#FF8A8A]">
                    - {activeFinding.removeLine}
                  </div>
                  <div className="rounded bg-[#C6F52A]/10 px-2 py-1 text-[#C6F52A]">
                    + {activeFinding.addLine}
                  </div>
                </div>
              </div>

              {/* All Findings Selector */}
              <div className="border-t border-[#292D2A] pt-3">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E7470]">
                  Issues in {activeFile.name}
                </p>
                <div className="space-y-1">
                  {activeFile.findings.map((item) => {
                    const st = getSeverityStyle(item.severity);
                    const selected = item.id === activeFinding.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedFindingId(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                          selected
                            ? "bg-[#151A17] text-[#F5F5F5] ring-1 ring-[#292D2A]"
                            : "text-[#A0A5A1] hover:bg-[#111512] hover:text-[#F5F5F5]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />
                          <span className="truncate">{item.title}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#6E7470]">
                          L{item.line}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
