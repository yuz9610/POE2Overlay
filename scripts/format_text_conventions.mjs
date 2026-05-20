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

function shouldTrimTrailingWhitespace(filePath) {
  return path.extname(filePath) !== ".md";
}

function normalizeText(text, filePath, relativePath) {
  let next = text.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
  if (shouldTrimTrailingWhitespace(filePath)) {
    next = next
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/u, ""))
      .join("\n");
  }
  if (shouldHaveFinalNewline(relativePath)) {
    next = next.replace(/\n*$/u, "\n");
  } else {
    next = next.replace(/\n+$/u, "");
  }
  return next;
}

let changed = 0;
const files = await collectFiles(root);
const textFiles = files.filter(isTextFile).filter((filePath) => {
  const relativePath = path.relative(root, filePath).replaceAll("\\", "/");
  return !isSkippedPath(relativePath);
});

for (const filePath of textFiles) {
  const relativePath = path.relative(root, filePath).replaceAll("\\", "/");
  const original = await fs.readFile(filePath, "utf8");
  const next = normalizeText(original, filePath, relativePath);
  if (next !== original) {
    await fs.writeFile(filePath, next, "utf8");
    changed += 1;
  }
}

console.log(`Formatted text conventions for ${textFiles.length} text files; changed ${changed}.`);
