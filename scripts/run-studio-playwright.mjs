#!/usr/bin/env node
/**
 * Self-contained runner for the Studio Playwright scripts.
 * Starts `vite preview --config vite.web.config.ts` on 127.0.0.1:3000,
 * waits until HTTP 200, runs `test:studio-header:playwright` and
 * `test:studio-layout-ux:playwright`, and always shuts down the server.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const PORT = Number(process.env.STUDIO_PREVIEW_PORT ?? 3000);
const URL = `http://127.0.0.1:${PORT}/`;
const DIST_WEB = resolve(process.cwd(), "dist-web");

function runCommand(cmd, args, env = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, {
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function main() {
  if (!existsSync(DIST_WEB)) {
    throw new Error("dist-web not found. Run `npm run build:web` first.");
  }

  const server = spawn(
    "npx",
    [
      "vite",
      "preview",
      "--config",
      "vite.web.config.ts",
      "--host",
      "127.0.0.1",
      "--port",
      String(PORT),
      "--strictPort",
    ],
    { stdio: "inherit" },
  );

  const cleanup = () => {
    if (!server.killed) server.kill("SIGTERM");
  };
  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  try {
    await waitForServer(URL);
    await runCommand("npm", ["run", "test:studio-header:playwright"], {
      STUDIO_PREVIEW_URL: URL,
    });
    await runCommand("npm", ["run", "test:studio-layout-ux:playwright"], {
      STUDIO_PREVIEW_URL: URL,
    });
  } finally {
    cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
