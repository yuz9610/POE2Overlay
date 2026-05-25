use std::fs;
use std::path::{Path, PathBuf};

use crate::paths;

pub const ALL_CATALOG_DOMAINS: [&str; 4] = ["areas", "skills", "item-bases", "modifiers"];

pub const ALL_CATALOG_LOCALES: [&str; 3] = ["zh-TW", "zh-CN", "en"];

fn normalize_path(path: PathBuf) -> PathBuf {
    #[cfg(windows)]
    {
        let text = path.display().to_string();
        if let Some(stripped) = text.strip_prefix(r"\\?\") {
            return PathBuf::from(stripped);
        }
    }
    path
}

fn canonicalize_existing(path: PathBuf) -> PathBuf {
    normalize_path(fs::canonicalize(&path).unwrap_or(path))
}

fn is_repo_root(path: &Path) -> bool {
    path.join("package.json").is_file()
        && path
            .join("scripts")
            .join("poe2db")
            .join("diff_poe2db_catalog.mjs")
            .is_file()
}

/// Repo root containing `package.json` and pipeline scripts. Prefer walking CWD so
/// pipeline artifacts stay under `<repo>/data/` even when runtime `paths::data_dir()`
/// resolved elsewhere (e.g. sibling `data/` next to exe).
pub fn resolve_repo_root() -> PathBuf {
    if let Ok(cwd) = std::env::current_dir() {
        let mut dir = cwd;
        loop {
            if is_repo_root(&dir) {
                return canonicalize_existing(dir);
            }
            if !dir.pop() {
                break;
            }
        }
    }

    let data_dir = paths::data_dir();
    if let Some(parent) = data_dir.parent() {
        if is_repo_root(parent) {
            return canonicalize_existing(parent.to_path_buf());
        }
    }

    if let Ok(cwd) = std::env::current_dir() {
        return canonicalize_existing(cwd);
    }

    canonicalize_existing(
        paths::data_dir()
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(paths::data_dir),
    )
}

/// Canonical `<repo>/data` used by poe2db pipeline read/write paths.
pub fn pipeline_data_dir() -> PathBuf {
    let repo_root = resolve_repo_root();
    let data_dir = repo_root.join("data");
    let _ = fs::create_dir_all(&data_dir);
    canonicalize_existing(data_dir)
}

pub fn ensure_pipeline_path(path: PathBuf) -> PathBuf {
    if path.is_absolute() {
        return canonicalize_existing(path);
    }
    canonicalize_existing(resolve_repo_root().join(path))
}

pub fn poe2db_staging_dir_for(smoke: bool) -> PathBuf {
    let data = pipeline_data_dir();
    if smoke {
        data.join("stage").join("fetch-smoke")
    } else {
        data.join("stage").join("fetch")
    }
}

pub fn poe2db_normalized_dir_for(smoke: bool) -> PathBuf {
    let data = pipeline_data_dir();
    if smoke {
        data.join("stage").join("clean-smoke")
    } else {
        data.join("stage").join("clean")
    }
}

pub fn poe2db_diff_dir_for(smoke: bool) -> PathBuf {
    let data = pipeline_data_dir();
    if smoke {
        data.join("stage").join("diff-smoke")
    } else {
        data.join("stage").join("diff")
    }
}

pub fn poe2db_import_dir_for(smoke: bool) -> PathBuf {
    let data = pipeline_data_dir();
    if smoke {
        data.join("stage").join("publish-smoke")
    } else {
        data.join("stage").join("publish")
    }
}

pub fn stage_dir() -> PathBuf {
    pipeline_data_dir().join("stage")
}

pub fn catalog_candidate_db_path() -> PathBuf {
    stage_dir().join("catalog.db")
}

pub fn catalog_candidate_backup_path() -> PathBuf {
    stage_dir().join("catalog.db.backup")
}

pub fn runtime_catalog_db_path() -> PathBuf {
    pipeline_data_dir().join("catalog.db")
}

fn status_file_mtime(dir: &Path, status_file: &str) -> Option<std::time::SystemTime> {
    fs::metadata(dir.join(status_file))
        .ok()
        .and_then(|metadata| metadata.modified().ok())
}

pub fn pick_active_pipeline_dir(full_dir: &Path, test_dir: &Path, status_file: &str) -> PathBuf {
    let full_canon = ensure_pipeline_path(full_dir.to_path_buf());
    let test_canon = ensure_pipeline_path(test_dir.to_path_buf());
    let full_mtime = status_file_mtime(&full_canon, status_file);
    let test_mtime = status_file_mtime(&test_canon, status_file);
    match (full_mtime, test_mtime) {
        (_, Some(test)) if full_mtime.map(|full| test > full).unwrap_or(true) => test_canon,
        _ => full_canon,
    }
}

pub fn poe2db_staging_dir() -> PathBuf {
    pick_active_pipeline_dir(
        &poe2db_staging_dir_for(false),
        &poe2db_staging_dir_for(true),
        "fetch-status.json",
    )
}

pub fn poe2db_normalized_dir() -> PathBuf {
    pick_active_pipeline_dir(
        &poe2db_normalized_dir_for(false),
        &poe2db_normalized_dir_for(true),
        "process-status.json",
    )
}

pub fn poe2db_diff_dir() -> PathBuf {
    pick_active_pipeline_dir(
        &poe2db_diff_dir_for(false),
        &poe2db_diff_dir_for(true),
        "diff-status.json",
    )
}

pub fn poe2db_import_dir() -> PathBuf {
    pick_active_pipeline_dir(
        &poe2db_import_dir_for(false),
        &poe2db_import_dir_for(true),
        "import-status.json",
    )
}

pub fn clear_pipeline_dir_pair(full_dir: &Path, test_dir: &Path) -> Result<u64, String> {
    Ok(clear_directory_contents(full_dir)? + clear_directory_contents(test_dir)?)
}

pub fn join_ps_string_array(values: &[String]) -> String {
    values.join(",")
}

pub fn normalize_domains(domains: Option<&[String]>) -> Vec<String> {
    let Some(list) = domains.filter(|d| !d.is_empty()) else {
        return ALL_CATALOG_DOMAINS.iter().map(|d| d.to_string()).collect();
    };
    let mut out = Vec::new();
    for domain in list {
        let trimmed = domain.trim();
        if trimmed.is_empty() {
            continue;
        }
        if trimmed == "all" {
            return ALL_CATALOG_DOMAINS.iter().map(|d| d.to_string()).collect();
        }
        if ALL_CATALOG_DOMAINS.contains(&trimmed) && !out.iter().any(|d| d == trimmed) {
            out.push(trimmed.to_string());
        }
    }
    if out.is_empty() {
        ALL_CATALOG_DOMAINS.iter().map(|d| d.to_string()).collect()
    } else {
        out
    }
}

pub fn clear_directory_contents(dir: &Path) -> Result<u64, String> {
    fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    let mut cleared = 0u64;
    let entries = fs::read_dir(dir).map_err(|error| error.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        if path.is_dir() {
            fs::remove_dir_all(&path).map_err(|error| error.to_string())?;
        } else {
            fs::remove_file(&path).map_err(|error| error.to_string())?;
        }
        cleared += 1;
    }
    Ok(cleared)
}

pub fn normalize_locales(locales: Option<&[String]>) -> Vec<String> {
    let Some(list) = locales.filter(|d| !d.is_empty()) else {
        return ALL_CATALOG_LOCALES.iter().map(|d| d.to_string()).collect();
    };
    let mut out = Vec::new();
    for locale in list {
        let trimmed = locale.trim();
        if trimmed.is_empty() {
            continue;
        }
        if ALL_CATALOG_LOCALES.contains(&trimmed) && !out.iter().any(|d| d == trimmed) {
            out.push(trimmed.to_string());
        }
    }
    if out.is_empty() {
        ALL_CATALOG_LOCALES.iter().map(|d| d.to_string()).collect()
    } else {
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pipeline_data_dir_is_under_repo_root() {
        let repo = resolve_repo_root();
        let data = pipeline_data_dir();
        assert!(repo.join("data") == data || data.ends_with("data"));
        assert!(repo.join("package.json").is_file());
    }
}
