//! Re-import catalog SQLite tables after poe2db pipeline updates legacy JSON files.

use std::fs;
use std::path::{Path, PathBuf};

use crate::paths;
use crate::storage::CatalogDb;
use crate::storage::import_resource;
use crate::storage::import_resource_from_path;
use crate::storage::{catalog_db, reimport_areas_catalog_from_json, CatalogResource, StorageError};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogJsonReimportDomainResult {
    pub domain: String,
    pub resources: Vec<String>,
    pub row_counts: Vec<i64>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogJsonReimportSummary {
    pub domains: Vec<CatalogJsonReimportDomainResult>,
}

pub fn init_catalog_paths() -> Result<(), String> {
    paths::init_data_dir().map_err(|error| error.to_string())
}

fn resolve_catalog_db(catalog_db_path: Option<&Path>) -> Result<CatalogDb, String> {
    init_catalog_paths()?;
    Ok(match catalog_db_path {
        Some(path) => CatalogDb::new(path.to_path_buf()),
        None => catalog_db().clone(),
    })
}

fn resource_path(resource: CatalogResource) -> Result<PathBuf, StorageError> {
    let path = match resource {
        CatalogResource::FlaskReminders => paths::data_file("flask_reminders.json").ok_or_else(|| {
            StorageError::NotFound {
                resource: resource.label().to_string(),
                path: None,
            }
        })?,
        CatalogResource::GemReminders => paths::data_file("gem_reminders.json").ok_or_else(|| {
            StorageError::NotFound {
                resource: resource.label().to_string(),
                path: None,
            }
        })?,
        CatalogResource::SkillGems => paths::data_dir().join("skills/poe2_skill_gems_tw.json"),
        CatalogResource::SupportGems => paths::data_dir().join("skills/poe2_support_gems_tw.json"),
        CatalogResource::LineageSupportGems => {
            paths::data_dir().join("skills/poe2_lineage_support_gems_tw.json")
        }
        CatalogResource::SpiritGems => paths::data_dir().join("skills/poe2_spirit_gems_tw.json"),
        CatalogResource::ItemBases => paths::data_dir().join("poe2_item_bases_tw.json"),
        CatalogResource::Modifiers => paths::data_dir().join("poe2_modifiers_tw.json"),
    };
    Ok(path)
}

fn count_json_rows(resource: CatalogResource, path: &PathBuf) -> Result<i64, StorageError> {
    let raw = fs::read_to_string(path)?;
    let value: serde_json::Value = serde_json::from_str(raw.trim_start_matches('\u{feff}'))?;
    if let Ok(rows) = parse_import_rows_for_count(&value, resource) {
        return Ok(rows.len() as i64);
    }
    Ok(match resource {
        CatalogResource::FlaskReminders | CatalogResource::GemReminders => value
            .get("reminders")
            .and_then(|rows| rows.as_array())
            .map(|rows| rows.len() as i64)
            .unwrap_or(0),
        _ => value.as_array().map(|rows| rows.len() as i64).unwrap_or(0),
    })
}

fn parse_import_rows_for_count(
    document: &serde_json::Value,
    resource: CatalogResource,
) -> Result<&[serde_json::Value], StorageError> {
    if let Some(rows) = document.as_array() {
        return Ok(rows);
    }
    let obj = document.as_object().ok_or_else(|| StorageError::InvalidResource(format!(
        "{}: expected JSON array or schemaVersion envelope",
        resource.label()
    )))?;
    let version = obj
        .get("schemaVersion")
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(2);
    if version >= 3 {
        return obj
            .get("rows")
            .and_then(serde_json::Value::as_array)
            .ok_or_else(|| {
                StorageError::InvalidResource(format!(
                    "{}: schemaVersion 3 document missing rows array",
                    resource.label()
                ))
            })
            .map(|rows| rows.as_slice());
    }
    Err(StorageError::InvalidResource(format!(
        "{}: unsupported schemaVersion {version}",
        resource.label()
    )))
}

fn staging_resource_path(staging_dir: &Path, resource: CatalogResource) -> PathBuf {
    match resource {
        CatalogResource::SkillGems => staging_dir.join("skills/poe2_skill_gems_tw.json"),
        CatalogResource::SupportGems => staging_dir.join("skills/poe2_support_gems_tw.json"),
        CatalogResource::LineageSupportGems => {
            staging_dir.join("skills/poe2_lineage_support_gems_tw.json")
        }
        CatalogResource::SpiritGems => staging_dir.join("skills/poe2_spirit_gems_tw.json"),
        CatalogResource::ItemBases => staging_dir.join("poe2_item_bases_tw.json"),
        CatalogResource::Modifiers => staging_dir.join("poe2_modifiers_tw.json"),
        _ => staging_dir.join(format!("{}.json", resource.label())),
    }
}

fn import_if_present_from_path(
    db: &CatalogDb,
    resource: CatalogResource,
    path: &PathBuf,
) -> Result<Option<i64>, StorageError> {
    if !path.is_file() {
        return Ok(None);
    }
    import_resource_from_path(db, resource, path)?;
    count_json_rows(resource, path).map(Some)
}

fn import_if_present(db: &CatalogDb, resource: CatalogResource) -> Result<Option<i64>, StorageError> {
    let path = resource_path(resource)?;
    if !path.is_file() {
        return Ok(None);
    }
    import_resource(db, resource)?;
    count_json_rows(resource, &path).map(Some)
}

pub fn reimport_catalog_domains(
    domains: &[String],
    staging_dir: Option<&PathBuf>,
    catalog_db_path: Option<&Path>,
) -> Result<CatalogJsonReimportSummary, String> {
    let db = resolve_catalog_db(catalog_db_path)?;

    let mut results = Vec::new();

    for domain in domains {
        match domain.as_str() {
            "skills" => {
                let mut resources = Vec::new();
                let mut row_counts = Vec::new();
                for resource in [
                    CatalogResource::SkillGems,
                    CatalogResource::SupportGems,
                    CatalogResource::LineageSupportGems,
                    CatalogResource::SpiritGems,
                ] {
                    let count = if let Some(staging_dir) = staging_dir {
                        import_if_present_from_path(
                            &db,
                            resource,
                            &staging_resource_path(staging_dir, resource),
                        )
                        .map_err(|error| error.to_string())?
                    } else {
                        import_if_present(&db, resource).map_err(|error| error.to_string())?
                    };
                    if let Some(count) = count {
                        resources.push(resource.label().to_string());
                        row_counts.push(count);
                    }
                }
                results.push(CatalogJsonReimportDomainResult {
                    domain: domain.to_string(),
                    resources,
                    row_counts,
                });
            }
            "item-bases" => {
                let count = if let Some(staging_dir) = staging_dir {
                    import_if_present_from_path(
                        &db,
                        CatalogResource::ItemBases,
                        &staging_resource_path(staging_dir, CatalogResource::ItemBases),
                    )
                    .map_err(|error| error.to_string())?
                    .unwrap_or(0)
                } else {
                    import_if_present(&db, CatalogResource::ItemBases)
                        .map_err(|error| error.to_string())?
                        .unwrap_or(0)
                };
                results.push(CatalogJsonReimportDomainResult {
                    domain: domain.to_string(),
                    resources: vec![CatalogResource::ItemBases.label().to_string()],
                    row_counts: vec![count],
                });
            }
            "modifiers" => {
                let count = if let Some(staging_dir) = staging_dir {
                    import_if_present_from_path(
                        &db,
                        CatalogResource::Modifiers,
                        &staging_resource_path(staging_dir, CatalogResource::Modifiers),
                    )
                    .map_err(|error| error.to_string())?
                    .unwrap_or(0)
                } else {
                    import_if_present(&db, CatalogResource::Modifiers)
                        .map_err(|error| error.to_string())?
                        .unwrap_or(0)
                };
                results.push(CatalogJsonReimportDomainResult {
                    domain: domain.to_string(),
                    resources: vec![CatalogResource::Modifiers.label().to_string()],
                    row_counts: vec![count],
                });
            }
            "areas" => {
                if staging_dir.is_some() {
                    results.push(CatalogJsonReimportDomainResult {
                        domain: domain.to_string(),
                        resources: vec!["areas.json (unchanged)".to_string()],
                        row_counts: vec![0],
                    });
                    continue;
                }
                if catalog_db_path.is_some() {
                    return Err(
                        "areas reimport is not supported for pipeline test catalog.db".to_string(),
                    );
                }
                reimport_areas_catalog_from_json().map_err(|error| error.to_string())?;
                let count = db
                    .connection()
                    .map_err(|error| error.to_string())?
                    .query_row("SELECT COUNT(*) FROM area_maps", [], |row| row.get(0))
                    .map_err(|error| error.to_string())?;
                results.push(CatalogJsonReimportDomainResult {
                    domain: domain.to_string(),
                    resources: vec!["areas.json".to_string()],
                    row_counts: vec![count],
                });
            }
            _ => {}
        }
    }

    Ok(CatalogJsonReimportSummary { domains: results })
}
