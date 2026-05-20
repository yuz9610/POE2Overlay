import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isSkippedPath } from "./text_conventions_util.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ignoredDirs = new Set([
  ".git",
  "node_modules",
  "target",
  "dist",
  "build",
  ".next",
  ".venv",
]);
const textExtensions = new Set([
  ".rs",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".json",
  ".html",
  ".css",
  ".md",
  ".toml",
  ".ps1",
  ".csv",
  ".yml",
  ".yaml",
]);
const textNames = new Set([
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
]);

async function collectFiles(dir, files = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && ignoredDirs.has(entry.name)) {
      continue;
    }
    const filePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(filePath, files);
    } else {
      files.push(filePath);
    }
  }
  return files;
}

function isTextFile(filePath) {
  const ext = path.extname(filePath);
  const name = path.basename(filePath);
  return textExtensions.has(ext) || textNames.has(name);
}

function shouldHaveFinalNewline(relativePath) {
  return !/package-lock\.json$|\.min\.json$/u.test(relativePath);
}

const errors = [];
const files = await collectFiles(root);
const textFiles = files.filter(isTextFile).filter((filePath) => {
  const relativePath = path.relative(root, filePath).replaceAll("\\", "/");
  return !isSkippedPath(relativePath);
});

for (const filePath of textFiles) {
  const relativePath = path.relative(root, filePath).replaceAll("\\", "/");
  const ext = path.extname(filePath);
  const bytes = await fs.readFile(filePath);
  const text = bytes.toString("utf8");

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    errors.push(`${relativePath}: UTF-8 BOM is not allowed`);
  }
  if (ext !== ".bat" && ext !== ".cmd" && text.includes("\r\n")) {
    errors.push(`${relativePath}: CRLF line endings are not allowed`);
  }
  if (shouldHaveFinalNewline(relativePath) && bytes.length > 0 && bytes.at(-1) !== 0x0a) {
    errors.push(`${relativePath}: final newline is required`);
  }
  if (ext === ".json") {
    try {
      JSON.parse(text.replace(/^\uFEFF/u, ""));
    } catch (error) {
      errors.push(`${relativePath}: invalid JSON (${error.message})`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Checked ${textFiles.length} text files: encoding conventions OK.`);
