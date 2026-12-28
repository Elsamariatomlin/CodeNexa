import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Prevents Next.js 15's recursiveDelete from entering an infinite EPERM retry loop
 * on Windows when OneDrive sets the ReadOnly attribute or briefly locks files inside `.next`.
 *
 * Keeps `.next/cache` intact for fast incremental builds while stripping ReadOnly flags
 * and clearing stale non-cache entries with backoff retries before `next dev` or `next build`.
 */
if (process.platform !== "win32") {
  process.exit(0);
}

const nextDir = path.join(process.cwd(), ".next");

if (!fs.existsSync(nextDir)) {
  process.exit(0);
}

const RETRYABLE_CODES = new Set(["EPERM", "EBUSY", "ENOTEMPTY", "EACCES"]);

function clearReadOnlyAttributes(target) {
  try {
    execFileSync("attrib", ["-R", target], { stdio: "ignore" });
  } catch {
    // Ignore if target was already removed.
  }

  try {
    execFileSync("attrib", ["-R", path.join(target, "*"), "/S", "/D"], {
      stdio: "ignore",
    });
  } catch {
    // Ignore if directory is empty or not a directory.
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function removeEntryWithRetry(entryPath) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      await fs.promises.rm(entryPath, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 120,
      });
      return;
    } catch (err) {
      if (err && err.code === "ENOENT") {
        return;
      }
      if (!err || !RETRYABLE_CODES.has(err.code) || attempt === 6) {
        // Fallback: clear ReadOnly and let Next.js overwrite if OneDrive still holds a read handle
        clearReadOnlyAttributes(entryPath);
        return;
      }
      clearReadOnlyAttributes(entryPath);
      await sleep(attempt * 250);
    }
  }
}

clearReadOnlyAttributes(nextDir);

for (const entry of fs.readdirSync(nextDir)) {
  if (entry === "cache") {
    continue;
  }

  const entryPath = path.join(nextDir, entry);
  await removeEntryWithRetry(entryPath);
}
