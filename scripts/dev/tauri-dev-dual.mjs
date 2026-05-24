import { spawn } from "node:child_process";
import path from "node:path";
import { repoRoot, resolveTauriCli, resolveViteBin } from "../repoPaths.mjs";

const devUrl = "http://localhost:1420";
const tauriCli = resolveTauriCli();
const viteBin = resolveViteBin();
const targetArg = parseTargetArg(process.argv.slice(2));

const targetConfigs = {
  overlay: {
    label: "overlay",
    bin: "poe2-area-overlay",
  },
  "bd-manager": {
    label: "bd-manager",
    bin: "poe2-bd-manager",
    config: path.join("src-tauri", "tauri.bd-manager.conf.json"),
  },
  "catalog-dev": {
    label: "catalog-dev",
    bin: "poe2-catalog-dev",
    config: path.join("src-tauri", "tauri.catalog-dev.conf.json"),
  },
};

function parseTargetArg(args) {
  const targetIndex = args.indexOf("--target");
  if (targetIndex === -1) {
    return "all";
  }
  const target = args[targetIndex + 1];
  if (!target) {
    throw new Error("--target requires one of: overlay, bd-manager, catalog-dev, all");
  }
  if (!["overlay", "bd-manager", "catalog-dev", "all"].includes(target)) {
    throw new Error(`Unknown --target ${target}`);
  }
  return target;
}

function selectedTargets(target) {
  if (target === "all") {
    return ["overlay", "bd-manager", "catalog-dev"];
  }
  return [target];
}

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
  const targets = selectedTargets(targetArg);
  console.log(`[dev] Vite ready; starting ${targets.join(", ")}.`);

  for (const target of targets) {
    const config = targetConfigs[target];
    const args = [tauriCli, "dev", "--no-dev-server"];
    if (config.config) {
      args.push("--config", config.config);
    }
    args.push("--", "--bin", config.bin);
    children.push(spawnNode(config.label, args));
  }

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
