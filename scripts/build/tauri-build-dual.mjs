import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { spawnNpmSync } from "../npmProcess.mjs";
import { repoRoot } from "../repoPaths.mjs";

const extraArgs = process.argv.slice(2);
const tauriDir = path.join(repoRoot, "src-tauri");
const releaseDir = path.join(tauriDir, "target", "release");
const expectedExes = [
  "poe2-area-overlay.exe",
  "poe2-bd-manager.exe",
  "poe2-catalog-dev.exe",
];

function runNpmStep(label, args) {
  console.log(`[build] ${label}`);
  const result = spawnNpmSync(args, {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function runCargoStep(label, args) {
  console.log(`[build] ${label}`);
  const result = spawnSync("cargo", args, {
    cwd: tauriDir,
    stdio: "inherit",
    shell: false,
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function verifyExes() {
  const missing = expectedExes.filter((name) => !fs.existsSync(path.join(releaseDir, name)));
  if (missing.length > 0) {
    console.error(`[build] expected release exe(s) missing: ${missing.join(", ")}`);
    process.exit(1);
  }
}

if (extraArgs.length > 0) {
  console.warn(
    `[build] ignoring unsupported tauri build args for fast exe build: ${extraArgs.join(" ")}`,
  );
}

runNpmStep("frontend (Vite)", ["run", "build"]);
runCargoStep("release exes", ["build", "--release", "--bins"]);
verifyExes();

console.log("[build] release exe build complete (overlay + bd-manager + catalog-dev)");
