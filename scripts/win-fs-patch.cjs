"use strict";

/**
 * Windows-only runtime resilience patch for Next.js builds inside OneDrive.
 *
 * OneDrive intermittently marks newly created directories inside `.next`
 * (such as `.next/export/_next`) as ReadOnly mid-build, causing Node's
 * `rmdir`/`rm` to fail with `EPERM` and aborting `next build` or triggering
 * Next.js 15's retry loop.
 *
 * Scope: STRICTLY limited to paths inside `<cwd>/.next` on `win32`.
 * No-op on Linux, macOS, and cloud build platforms (e.g. Vercel).
 */
if (process.platform === "win32") {
  const fs = require("node:fs");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");

  const nextRoot = path.resolve(process.cwd(), ".next").toLowerCase();
  const RETRYABLE_CODES = new Set(["EPERM", "EBUSY", "ENOTEMPTY"]);

  function isInsideNextDir(targetPath) {
    if (typeof targetPath !== "string" && !(targetPath instanceof URL)) {
      return false;
    }
    try {
      const str =
        targetPath instanceof URL ? targetPath.pathname : String(targetPath);
      const resolved = path.resolve(str).toLowerCase();
      return (
        resolved === nextRoot || resolved.startsWith(nextRoot + path.sep)
      );
    } catch {
      return false;
    }
  }

  function clearReadOnly(targetPath) {
    const abs = path.resolve(String(targetPath));
    try {
      execFileSync("attrib", ["-R", abs], { stdio: "ignore" });
    } catch {
      // Ignore if already removed.
    }
    try {
      execFileSync("attrib", ["-R", path.join(abs, "*"), "/S", "/D"], {
        stdio: "ignore",
      });
    } catch {
      // Ignore if empty or not a directory.
    }
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  const origPromisesRmdir = fs.promises.rmdir.bind(fs.promises);
  fs.promises.rmdir = async function patchedPromisesRmdir(targetPath, options) {
    try {
      return await origPromisesRmdir(targetPath, options);
    } catch (err) {
      if (
        !err ||
        !RETRYABLE_CODES.has(err.code) ||
        !isInsideNextDir(targetPath)
      ) {
        throw err;
      }

      let lastErr = err;
      for (let attempt = 1; attempt <= 6; attempt++) {
        clearReadOnly(targetPath);
        await sleepMs(attempt * 120);
        try {
          return await origPromisesRmdir(targetPath, options);
        } catch (retryErr) {
          if (retryErr && retryErr.code === "ENOENT") {
            return;
          }
          lastErr = retryErr;
          if (!retryErr || !RETRYABLE_CODES.has(retryErr.code)) {
            throw retryErr;
          }
        }
      }
      throw lastErr;
    }
  };

  const origPromisesRm = fs.promises.rm.bind(fs.promises);
  fs.promises.rm = async function patchedPromisesRm(targetPath, options) {
    try {
      return await origPromisesRm(targetPath, options);
    } catch (err) {
      if (
        !err ||
        !RETRYABLE_CODES.has(err.code) ||
        !isInsideNextDir(targetPath)
      ) {
        throw err;
      }

      let lastErr = err;
      for (let attempt = 1; attempt <= 6; attempt++) {
        clearReadOnly(targetPath);
        await sleepMs(attempt * 120);
        try {
          return await origPromisesRm(targetPath, options);
        } catch (retryErr) {
          if (retryErr && retryErr.code === "ENOENT") {
            return;
          }
          lastErr = retryErr;
          if (!retryErr || !RETRYABLE_CODES.has(retryErr.code)) {
            throw retryErr;
          }
        }
      }
      throw lastErr;
    }
  };
}
