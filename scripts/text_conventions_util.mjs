/** Paths excluded from encoding/format checks (build-generated; see docs/ENCODING.md). */
export function isSkippedPath(relativePath) {
  const normalized = relativePath.replaceAll("\\", "/");
  return (
    normalized.startsWith("src-tauri/gen/") ||
    normalized.startsWith("data/poe2db-staging/") ||
    normalized.startsWith("data/poe2db-staging-test/") ||
    normalized.startsWith("data/poe2db-normalized/")
  );
}
