import { LanguageAnalyzer, RawAnalyzerOutput } from "@/lib/analysis/types";
import {
  offsetToLineColumn,
  RawFinding,
} from "@/lib/analysis/analyzers/sharedSecurityRules";

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const DEPRECATED_TAGS = new Set(["font", "center", "marquee", "blink", "big", "strike"]);

export const htmlAnalyzer: LanguageAnalyzer = {
  language: "html",
  analyze({ code }): RawAnalyzerOutput {
    const findings: RawFinding[] = [];
    const tagStack: Array<{ name: string; offset: number }> = [];
    const seenIds = new Map<string, number>();

    let hasHtmlTag = false;
    let htmlHasLang = false;
    let htmlTagOffset = 0;
    let hasTitleTag = false;

    // Strip HTML comments while preserving character offsets with spaces
    const commentFree = code.replace(/<!--[\s\S]*?-->/g, (m) =>
      m.replace(/[^\n]/g, " ")
    );

    // Check for unclosed HTML comment
    const unclosedCommentIdx = commentFree.indexOf("<!--");
    if (unclosedCommentIdx !== -1) {
      const pos = offsetToLineColumn(code, unclosedCommentIdx);
      findings.push({
        severity: "error",
        category: "syntax",
        ruleId: "CNX-HTML-SYN-001",
        message: "Unclosed HTML comment.",
        explanation: "An HTML comment <!-- was opened without a matching -->.",
        suggestedFix: "Add a closing --> to end the comment.",
        line: pos.line,
        column: pos.column,
      });
    }

    const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*?)?\/?>/g;
    let match: RegExpExecArray | null;

    while ((match = tagRegex.exec(commentFree)) !== null) {
      const fullTag = match[0];
      const tagName = (match[1] ?? "").toLowerCase();
      const attrs = match[2] ?? "";
      const isClosing = fullTag.startsWith("</");
      const isSelfClosing = fullTag.endsWith("/>") || VOID_HTML_TAGS.has(tagName);
      const offset = match.index;
      const pos = offsetToLineColumn(code, offset);

      if (isClosing) {
        if (VOID_HTML_TAGS.has(tagName)) {
          findings.push({
            severity: "warning",
            category: "syntax",
            ruleId: "CNX-HTML-001",
            message: `Void element <${tagName}> should not have a closing tag.`,
            explanation: `HTML5 void elements like <${tagName}> cannot have children or closing tags.`,
            suggestedFix: `Remove </${tagName}>.`,
            line: pos.line,
            column: pos.column,
          });
          continue;
        }

        const top = tagStack[tagStack.length - 1];
        if (!top) {
          findings.push({
            severity: "error",
            category: "syntax",
            ruleId: "CNX-HTML-002",
            message: `Unexpected closing tag </${tagName}> with no matching opening tag.`,
            explanation: `Closing tag </${tagName}> does not correspond to any open element.`,
            suggestedFix: `Remove the stray </${tagName}> tag or add its opening <${tagName}> tag.`,
            line: pos.line,
            column: pos.column,
          });
        } else if (top.name !== tagName) {
          findings.push({
            severity: "error",
            category: "syntax",
            ruleId: "CNX-HTML-003",
            message: `Mismatched closing tag </${tagName}>; expected </${top.name}>.`,
            explanation: `The innermost open tag is <${top.name}>, but </${tagName}> was encountered first.`,
            suggestedFix: `Close </${top.name}> before </${tagName}> or correct the tag name.`,
            line: pos.line,
            column: pos.column,
          });
          const matchIdx = tagStack.map((t) => t.name).lastIndexOf(tagName);
          if (matchIdx !== -1) {
            tagStack.splice(matchIdx, 1);
          }
        } else {
          tagStack.pop();
        }
        continue;
      }

      // Opening tag checks
      if (tagName === "html") {
        hasHtmlTag = true;
        htmlTagOffset = offset;
        htmlHasLang = /\blang\s*=\s*["'][^"']+["']/i.test(attrs);
      }
      if (tagName === "title") {
        hasTitleTag = true;
      }

      if (DEPRECATED_TAGS.has(tagName)) {
        findings.push({
          severity: "info",
          category: "maintainability",
          ruleId: "CNX-HTML-DEP-001",
          message: `Deprecated HTML tag <${tagName}> detected.`,
          explanation: `<${tagName}> is obsolete in HTML5 and may behave inconsistently across browsers.`,
          suggestedFix: "Replace presentational HTML tags with semantic HTML and CSS.",
          line: pos.line,
          column: pos.column,
        });
      }

      // Duplicate ID check
      const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs);
      if (idMatch) {
        const idVal = idMatch[1];
        if (seenIds.has(idVal)) {
          findings.push({
            severity: "error",
            category: "bug",
            ruleId: "CNX-HTML-004",
            message: `Duplicate element id="${idVal}".`,
            explanation:
              "IDs must be unique within an HTML document; duplicates break label associations, ARIA references, and DOM queries.",
            suggestedFix: `Rename id="${idVal}" to a unique identifier or use a class instead.`,
            line: pos.line,
            column: pos.column,
          });
        } else {
          seenIds.set(idVal, pos.line);
        }
      }

      // <img> missing alt attribute
      if (tagName === "img" && !/\balt\s*=/i.test(attrs)) {
        findings.push({
          severity: "warning",
          category: "accessibility",
          ruleId: "CNX-HTML-A11Y-001",
          message: "<img> element is missing an alt attribute.",
          explanation:
            "Screen readers rely on alt text to describe images (or empty alt=\"\" for decorative images).",
          suggestedFix: 'Add descriptive alt="..." text or alt="" if decorative.',
          line: pos.line,
          column: pos.column,
        });
      }

      // target="_blank" without rel="noopener"
      if (
        tagName === "a" &&
        /\btarget\s*=\s*["']_blank["']/i.test(attrs) &&
        !/\brel\s*=\s*["'][^"']*\bnoopener\b/i.test(attrs)
      ) {
        findings.push({
          severity: "warning",
          category: "security",
          ruleId: "CNX-HTML-SEC-001",
          message: 'External link with target="_blank" is missing rel="noopener noreferrer".',
          explanation:
            "Without noopener, newly opened pages can access window.opener in legacy contexts and leak referrer metadata.",
          suggestedFix: 'Add rel="noopener noreferrer" to links using target="_blank".',
          line: pos.line,
          column: pos.column,
        });
      }

      // Inline JS event handler (onclick=, onerror=, etc.)
      const inlineEvent = /\b(on[a-z]{3,})\s*=/i.exec(attrs);
      if (inlineEvent) {
        findings.push({
          severity: "warning",
          category: "security",
          ruleId: "CNX-HTML-SEC-002",
          message: `Inline event handler "${inlineEvent[1]}" violates strict CSP best practices.`,
          explanation:
            "Inline script handlers prevent enforcing a strict Content-Security-Policy without 'unsafe-inline'.",
          suggestedFix:
            "Attach event listeners programmatically in JavaScript using addEventListener().",
          line: pos.line,
          column: pos.column,
        });
      }

      // javascript: URI in href/src
      if (/\b(href|src)\s*=\s*["']\s*javascript:/i.test(attrs)) {
        findings.push({
          severity: "error",
          category: "security",
          ruleId: "CNX-HTML-SEC-003",
          message: 'Unsafe "javascript:" URI detected in attribute.',
          explanation:
            "javascript: URLs act as inline script execution vectors and violate Content Security Policy.",
          suggestedFix: "Use a <button type=\"button\"> with a JavaScript event listener.",
          line: pos.line,
          column: pos.column,
        });
      }

      if (!isSelfClosing) {
        tagStack.push({ name: tagName, offset });
      }
    }

    // Remaining unclosed tags
    for (const unclosed of tagStack.slice(-5)) {
      const pos = offsetToLineColumn(code, unclosed.offset);
      findings.push({
        severity: "error",
        category: "syntax",
        ruleId: "CNX-HTML-005",
        message: `Unclosed <${unclosed.name}> element.`,
        explanation: `Element <${unclosed.name}> opened at line ${pos.line} was never closed.`,
        suggestedFix: `Add a matching </${unclosed.name}> closing tag.`,
        line: pos.line,
        column: pos.column,
      });
    }

    if (hasHtmlTag && !htmlHasLang) {
      const pos = offsetToLineColumn(code, htmlTagOffset);
      findings.push({
        severity: "warning",
        category: "accessibility",
        ruleId: "CNX-HTML-A11Y-002",
        message: "<html> element is missing a lang attribute.",
        explanation:
          "Declaring the document language helps screen readers choose the correct pronunciation rules.",
        suggestedFix: 'Add lang="en" (or the appropriate BCP 47 tag) to <html>.',
        line: pos.line,
        column: pos.column,
      });
    }

    if (hasHtmlTag && !hasTitleTag) {
      findings.push({
        severity: "info",
        category: "accessibility",
        ruleId: "CNX-HTML-DOC-001",
        message: "HTML document is missing a <title> element.",
        explanation:
          "Document titles identify pages in browser tabs, bookmarks, and assistive technologies.",
        suggestedFix: "Add a descriptive <title> inside <head>.",
        line: 1,
        column: 1,
      });
    }

    return {
      metadata: {
        engineName: "CodeNexa HTML5 Structural & Security Validator",
        engineVersion: "1.0.0",
        engineStatus: "full",
      },
      findings,
    };
  },
};
