import { spawn } from "node:child_process";
import path from "node:path";
import { repoRoot, resolveTauriCli, resolveViteBin } from "../repoPaths.mjs";

const devUrl = "http://localhost:1420";
const tauriCli = resolveTauriCli();
const viteBin = resolveViteBin();

function spawnLogged(label, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: false,
    ...options,
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      console.error(`[dev] ${label} exited via signal ${signal}`);
    } else if (code !== 0) {
      console.error(`[dev] ${label} exited with code ${code ?? "unknown"}`);
    }
  });
  return child;
}

function spawnNode(label, args) {
  return spawnLogged(label, process.execPath, args);
}

async function waitForDevServer(timeoutMs = 90_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(devUrl, { method: "GET" });
      if (response.ok) {
        return;
      }
    } catch {
      // Vite not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for Vite dev server at ${devUrl}`);
}

function shutdownAll(children) {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
}

const children = [];

const vite = spawnNode("vite", [viteBin]);
children.push(vite);
vite.on("exit", (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[dev] Vite exited unexpectedly (code ${code}); shutting down.`);
    shutdownAll(children);
    process.exit(code ?? 1);
  }
});

try {
  await waitForDevServer();
  console.log("[dev] Vite ready; starting Overlay and BD Manager…");

  const overlay = spawnNode("overlay", [
    tauriCli,
    "dev",
    "--no-dev-server",
    "--",
    "--bin",
    "poe2-area-overlay",
  ]);
  children.push(overlay);

  const manager = spawnNode("bd-manager", [
    tauriCli,
    "dev",
    "--no-dev-server",
    "--config",
    path.join("src-tauri", "tauri.bd-manager.conf.json"),
    "--",
    "--bin",
    "poe2-bd-manager",
  ]);
  children.push(manager);

  const onSignal = () => {
    shutdownAll(children);
    process.exit(0);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  await Promise.race(
    children.slice(1).map(
      (child) =>
        new Promise((resolve) => {
          child.on("exit", resolve);
        }),
    ),
  );
  shutdownAll(children);
  process.exit(1);
} catch (error) {
  console.error(`[dev] ${error instanceof Error ? error.message : String(error)}`);
  shutdownAll(children);
  process.exit(1);
}
