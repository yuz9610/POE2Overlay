import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { spawnNpmSync } from "../npmProcess.mjs";
import { repoRoot, resolveTauriCli } from "../repoPaths.mjs";

const extraArgs = process.argv.slice(2);
const tauriCli = resolveTauriCli();
const tauriDir = path.join(repoRoot, "src-tauri");
const releaseDir = path.join(tauriDir, "target", "release");
const stagingManagerExe = path.join(releaseDir, ".staging-poe2-bd-manager.exe");

function runNodeStep(label, args) {
  console.log(`[build] ${label}`);
  const result = spawnSync(process.execPath, args, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: false,
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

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

function runCargoClean() {
  console.log("[build] cargo clean -p poe2-area-overlay");
  const result = spawnSync("cargo", ["clean", "-p", "poe2-area-overlay"], {
    cwd: tauriDir,
    stdio: "inherit",
    shell: false,
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function stageBdManagerExe() {
  const built = path.join(releaseDir, "poe2-bd-manager.exe");
  if (!fs.existsSync(built)) {
    console.error(`[build] expected BD Manager exe missing: ${built}`);
    process.exit(1);
  }
  fs.copyFileSync(built, stagingManagerExe);
}

function restoreBdManagerExe() {
  const restored = path.join(releaseDir, "poe2-bd-manager.exe");
  fs.copyFileSync(stagingManagerExe, restored);
  fs.rmSync(stagingManagerExe, { force: true });
}

runNpmStep("frontend (Vite)", ["run", "build"]);

// Build BD Manager first; `tauri build` recompiles shared lib + build.rs with its config.
runCargoClean();
runNodeStep("bd-manager exe", [
  tauriCli,
  "build",
  "--config",
  path.join("src-tauri", "tauri.bd-manager.conf.json"),
  ...extraArgs,
  "--",
  "--bin",
  "poe2-bd-manager",
]);
stageBdManagerExe();

// Rebuild Overlay last so its embedded context + build artifacts are not overwritten.
runCargoClean();
runNodeStep("overlay exe", [
  tauriCli,
  "build",
  ...extraArgs,
  "--",
  "--bin",
  "poe2-area-overlay",
]);
restoreBdManagerExe();

console.log("[build] dual release build complete");
