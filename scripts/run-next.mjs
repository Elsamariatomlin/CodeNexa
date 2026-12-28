import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const args = process.argv.slice(2);

const env = { ...process.env };

if (process.platform === "win32") {
  const requireFlag = "--require ./scripts/win-fs-patch.cjs";
  const existing = env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ` : "";
  if (!existing.includes("win-fs-patch.cjs")) {
    env.NODE_OPTIONS = `${existing}${requireFlag}`.trim();
  }
}

const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
