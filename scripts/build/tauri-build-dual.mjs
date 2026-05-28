import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnNpmSync } from "../npmProcess.mjs";
import { repoRoot } from "../repoPaths.mjs";

const targetDirByBin = new Map([
  ["poe2-area-overlay", path.join(repoRoot, "src-tauri", "target-overlay")],
  ["poe2-bd-manager", path.join(repoRoot, "src-tauri", "target-bd-manager")],
  ["poe2-catalog-dev", path.join(repoRoot, "src-tauri", "target-catalog-dev")],
]);

/**
 * WHY we use `tauri build --no-bundle` instead of `cargo build --release --bins`
 * ─────────────────────────────────────────────────────────────────────────────
 * All three entry points share a single Rust crate (lib.rs) which has three
 * separate `tauri::generate_context!("tauri.<name>.conf.json")` calls.  The
 * context macro reads its embedded app config and asset table from the Cargo
 * OUT_DIR that tauri_build::build() wrote during the build script phase.
 *
 * When the build is driven by `tauri build --config <file>`, the Tauri CLI
 * sets TAURI_CONFIG so that tauri_build::build() processes that specific
 * config file and writes the correct context (productName, identifier, window
 * URL, capabilities, etc.) into OUT_DIR.  Cargo then compiles lib.rs with
 * that OUT_DIR data, and links only the requested --bin, so each exe gets the
 * right context independently.
 *
 * Using plain `cargo build --release --bins` bypasses the CLI, so TAURI_CONFIG
 * is never set.  tauri_build::build() then defaults to tauri.conf.json (the
 * overlay config) for every binary.  The result: bd-manager.exe and
 * catalog-dev.exe both embed the overlay config, open the wrong window URL
 * ("index.html" instead of "bd-manager.html"), and show a blank or wrong page.
 * In a previous version that embedded the devUrl, the binaries instead tried
 * to connect to http://localhost:1420 with no dev server running, producing
 * the "localhost refused to connect" error.
 *
 * Each entry describes one Tauri binary to build.
 * - bin:    Rust binary name (matches [[bin]] name in Cargo.toml)
 * - config: path to the per-binary config file (relative to repo root),
 *           or null to use the default tauri.conf.json
 */
const targets = [
  { bin: "poe2-area-overlay", config: null },
  { bin: "poe2-bd-manager",   config: "src-tauri/tauri.bd-manager.conf.json" },
  { bin: "poe2-catalog-dev",  config: "src-tauri/tauri.catalog-dev.conf.json" },
];

/**
 * Common config overrides written to a temp file and passed via --config path.
 * Using a file avoids shell quote-stripping issues on Windows where passing
 * JSON inline causes the double-quotes to be eaten by the shell, producing a
 * parse error like "key must be a string".
 *
 * - beforeBuildCommand: ""  → skip the embedded "npm run build" hook; we
 *   already ran Vite once in Step 1.
 * - bundle.active: false    → produce only the .exe, no NSIS/MSI installer.
 */
const commonOverrideObj = {
  build: { beforeBuildCommand: "" },
  bundle: { active: false },
};
const commonOverridePath = path.join(os.tmpdir(), "tauri-build-override.json");
fs.writeFileSync(commonOverridePath, JSON.stringify(commonOverrideObj), "utf8");

const extraArgs = process.argv.slice(2);
if (extraArgs.length > 0) {
  console.warn(`[build] ignoring unsupported tauri build args: ${extraArgs.join(" ")}`);
}

function runNpmStep(label, args, env = process.env) {
  console.log(`[build] ${label}`);
  const result = spawnNpmSync(args, {
    cwd: repoRoot,
    stdio: "inherit",
    env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function verifyExes() {
  const missing = targets
    .map(({ bin }) => path.join(targetDirByBin.get(bin), "release", `${bin}.exe`))
    .filter((exePath) => !fs.existsSync(exePath));
  if (missing.length > 0) {
    console.error(`[build] expected release exe(s) missing: ${missing.join(", ")}`);
    process.exit(1);
  }
}

// ── Step 1: build the frontend once ─────────────────────────────────────────
runNpmStep("frontend (Vite)", ["run", "build"]);

// ── Step 2: build each binary via the Tauri CLI ──────────────────────────────
// Each invocation sets TAURI_CONFIG (via --config) so tauri_build::build()
// writes the correct per-binary context into OUT_DIR before Cargo links the
// binary.  We build one --bin at a time so Cargo only links that binary even
// if lib.rs is recompiled for the new context.
for (const { bin, config } of targets) {
  const args = ["exec", "--", "tauri", "build", "--no-bundle"];
  if (config) {
    // Per-binary config (productName, identifier, window URL, capabilities…)
    args.push("--config", config);
  }
  // Common overrides: skip beforeBuildCommand, disable bundling (via temp file
  // to avoid Windows shell quote-stripping of inline JSON)
  args.push("--config", commonOverridePath);
  // Build only this specific binary
  args.push("--", "--bin", bin);
  const targetDir = targetDirByBin.get(bin);
  const env = {
    ...process.env,
    CARGO_TARGET_DIR: targetDir,
  };
  runNpmStep(`tauri build --no-bundle (${bin})`, args, env);
}

verifyExes();
console.log("[build] release exe build complete (overlay + bd-manager + catalog-dev)");
