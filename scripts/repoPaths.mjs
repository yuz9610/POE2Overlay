import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

/** Repo root (parent of `scripts/`). */
export const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export function resolveTauriCli() {
  return require.resolve("@tauri-apps/cli/tauri.js");
}

export function resolveViteBin() {
  return path.join(repoRoot, "node_modules", "vite", "bin", "vite.js");
}
