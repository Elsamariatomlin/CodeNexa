import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const TEST_DIST = path.join(ROOT, ".test-dist-editor-controls");

function compileEditorModules() {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });

  const sourceFiles = [
    "src/lib/analysis/types.ts",
    "src/lib/editor/draftHelpers.ts",
  ];

  for (const rel of sourceFiles) {
    const absIn = path.join(ROOT, rel);
    const source = fs.readFileSync(absIn, "utf8");
    const out = ts.transpileModule(source, {
      fileName: absIn,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    });

    const outPath = path.join(TEST_DIST, rel.replace(/\.ts$/, ".cjs"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    const rewritten = out.outputText.replace(
      /require\("@\/([^"]+)"\)/g,
      (_m, sub) => {
        const target = path.join(TEST_DIST, "src", `${sub}.cjs`);
        let relPath = path.relative(path.dirname(outPath), target);
        relPath = relPath.replace(/\\/g, "/");
        if (!relPath.startsWith(".")) relPath = `./${relPath}`;
        return `require("${relPath}")`;
      }
    );

    fs.writeFileSync(outPath, rewritten, "utf8");
  }
}

compileEditorModules();
process.on("exit", () => {
  fs.rmSync(TEST_DIST, { recursive: true, force: true });
});

const require = createRequire(import.meta.url);
const draftHelpers = require(
  path.join(TEST_DIST, "src/lib/editor/draftHelpers.cjs")
);

test("1. Editor draft helpers enforce safe renaming, language extensions, and dirty tracking", () => {
  // Default filenames across all 8 languages
  assert.equal(draftHelpers.getDefaultFileName("javascript"), "untitled.js");
  assert.equal(draftHelpers.getDefaultFileName("typescript"), "untitled.ts");
  assert.equal(draftHelpers.getDefaultFileName("python"), "untitled.py");
  assert.equal(draftHelpers.getDefaultFileName("java"), "untitled.java");
  assert.equal(draftHelpers.getDefaultFileName("c"), "untitled.c");
  assert.equal(draftHelpers.getDefaultFileName("cpp"), "untitled.cpp");
  assert.equal(draftHelpers.getDefaultFileName("html"), "untitled.html");
  assert.equal(draftHelpers.getDefaultFileName("css"), "untitled.css");

  // Rename JavaScript & Python preserving valid extensions and correcting mismatches
  assert.deepEqual(
    draftHelpers.normalizeAndValidateFileName("userService", "javascript"),
    { ok: true, fileName: "userService.js" }
  );
  assert.deepEqual(
    draftHelpers.normalizeAndValidateFileName("Banner.jsx", "javascript"),
    { ok: true, fileName: "Banner.jsx" }
  );
  assert.deepEqual(
    draftHelpers.normalizeAndValidateFileName("wrongExt.py", "javascript"),
    { ok: true, fileName: "wrongExt.js" }
  );
  assert.deepEqual(
    draftHelpers.normalizeAndValidateFileName("order_parser", "python"),
    { ok: true, fileName: "order_parser.py" }
  );
  assert.deepEqual(
    draftHelpers.normalizeAndValidateFileName("order_parser.js", "python"),
    { ok: true, fileName: "order_parser.py" }
  );

  // Invalid filenames rejected
  assert.equal(draftHelpers.normalizeAndValidateFileName("", "javascript").ok, false);
  assert.equal(draftHelpers.normalizeAndValidateFileName("../evil.js", "javascript").ok, false);
  assert.equal(draftHelpers.normalizeAndValidateFileName("bad/name.js", "javascript").ok, false);
  assert.equal(draftHelpers.normalizeAndValidateFileName("bad:name*.py", "python").ok, false);
  assert.equal(draftHelpers.normalizeAndValidateFileName("CON.js", "javascript").ok, false);
  assert.equal(
    draftHelpers.normalizeAndValidateFileName(`${"a".repeat(125)}.js`, "javascript").ok,
    false
  );

  // Draft parsing & dirty state
  const raw = JSON.stringify({
    language: "python",
    fileName: "script.py",
    code: "print('hi')",
    savedAt: "2026-12-30T04:00:00.000Z",
  });
  const parsed = draftHelpers.parseSavedEditorDraft(raw);
  assert.equal(parsed.fileName, "script.py");
  assert.equal(parsed.language, "python");
  assert.equal(draftHelpers.parseSavedEditorDraft("{bad"), null);

  assert.equal(
    draftHelpers.isDraftDirty(
      { language: "python", fileName: "script.py", code: "print('hi')" },
      { language: "python", fileName: "script.py", code: "print('hi')" }
    ),
    false
  );
  assert.equal(
    draftHelpers.isDraftDirty(
      { language: "python", fileName: "renamed.py", code: "print('hi')" },
      { language: "python", fileName: "script.py", code: "print('hi')" }
    ),
    true
  );

  // UI wiring checks
  const editorSrc = fs.readFileSync(
    path.join(ROOT, "src/components/editor/CodeEditorPanel.tsx"),
    "utf8"
  );
  assert.match(editorSrc, /Rename/);
  assert.match(editorSrc, /Save/);
  assert.match(editorSrc, /Unsaved/);
  assert.match(editorSrc, /Restore Draft/);
  assert.match(editorSrc, /normalizeAndValidateFileName/);

  const reviewPageSrc = fs.readFileSync(
    path.join(ROOT, "src/app/dashboard/review/page.tsx"),
    "utf8"
  );
  assert.match(reviewPageSrc, /localStorage\.setItem\(SAVED_EDITOR_DRAFT_KEY/);
  assert.match(reviewPageSrc, /Start a new editing session\?/);
  assert.match(reviewPageSrc, /handleRequestNewSession/);
});
