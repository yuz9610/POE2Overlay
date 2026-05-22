import { spawn, spawnSync } from "node:child_process";

/**
 * Windows cannot spawn `.cmd` shims with `shell: false` (Node EINVAL).
 * Use shell on win32 for npm-driven child processes.
 */
function npmSpawnOptions(options = {}) {
  const win32 = process.platform === "win32";
  return {
    shell: win32,
    ...options,
  };
}

export function spawnNpm(args, options = {}) {
  const command = process.platform === "win32" ? "npm.cmd" : "npm";
  return spawn(command, args, npmSpawnOptions(options));
}

export function spawnNpmSync(args, options = {}) {
  const command = process.platform === "win32" ? "npm.cmd" : "npm";
  return spawnSync(command, args, npmSpawnOptions(options));
}
