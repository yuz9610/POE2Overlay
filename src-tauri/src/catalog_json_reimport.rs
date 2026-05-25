//! Re-import catalog SQLite tables from Catalog Dev pipeline staging files.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection};

use crate::paths;
use crate::storage::import_resource;
use crate::storage::import_resource_from_path;
use crate::storage::CatalogDb;
use crate::storage::{catalog_db, reimport_areas_catalog_from_json, CatalogResource, StorageError};

const AREA_INFO_LOCALES: &[&str] = &["zh-TW", "zh-CN", "en"];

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

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AreasInfoDocument {
    sections: Vec<AreasInfoSection>,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AreasInfoSection {
    id: String,
    #[serde(default)]
    order: i64,
    town: AreasInfoTown,
    #[serde(default)]
    maps: Vec<AreasInfoMap>,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AreasInfoTown {
    id: String,
    #[serde(default)]
    default_hint: String,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AreasInfoMap {
    id: String,
    #[serde(default)]
    order: i64,
    #[serde(default)]
    hint: String,
    #[serde(default)]
    town_hint: String,
    #[serde(default)]
    rewards: Vec<AreasInfoReward>,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct AreasInfoReward {
    id: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    text: String,
    #[serde(default)]
    priority: String,
    #[serde(default)]
    tags: Vec<String>,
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
        CatalogResource::FlaskReminders => {
            paths::data_file("flask_reminders.json").ok_or_else(|| StorageError::NotFound {
                resource: resource.label().to_string(),
                path: None,
            })?
        }
        CatalogResource::GemReminders => {
            paths::data_file("gem_reminders.json").ok_or_else(|| StorageError::NotFound {
                resource: resource.label().to_string(),
                path: None,
            })?
        }
        CatalogResource::SkillGems
        | CatalogResource::SupportGems
        | CatalogResource::LineageSupportGems
        | CatalogResource::SpiritGems
        | CatalogResource::ItemBases
        | CatalogResource::Modifiers => {
            return Err(StorageError::InvalidResource(format!(
                "{} is catalog.db-only in schema 1.0; use Catalog Dev staging data",
                resource.label()
            )));
        }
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
    let obj = document.as_object().ok_or_else(|| {
        StorageError::InvalidResource(format!(
            "{}: expected JSON array or schemaVersion envelope",
            resource.label()
        ))
    })?;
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

fn import_if_present(
    db: &CatalogDb,
    resource: CatalogResource,
) -> Result<Option<i64>, StorageError> {
    let path = resource_path(resource)?;
    if !path.is_file() {
        return Ok(None);
    }
    import_resource(db, resource)?;
    count_json_rows(resource, &path).map(Some)
}

fn read_json_file<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path)
        .map_err(|error| format!("read {} failed: {error}", path.display()))?;
    serde_json::from_str(raw.trim_start_matches('\u{feff}'))
        .map_err(|error| format!("parse {} failed: {error}", path.display()))
}

fn load_areas_info(locale: &str) -> Result<AreasInfoDocument, String> {
    let file_name = format!("areasInfo_{locale}.json");
    let path = paths::data_file(&file_name).ok_or_else(|| format!("missing {file_name}"))?;
    read_json_file(&path)
}

fn try_load_areas_info(locale: &str) -> Option<AreasInfoDocument> {
    match load_areas_info(locale) {
        Ok(document) => Some(document),
        Err(error) => {
            log::warn!(
                target: "catalog-dev-rust-import",
                "areasInfo locale {} unavailable during candidate generation; localized area info will use empty strings: {}",
                locale,
                error
            );
            None
        }
    }
}

fn areas_info_map_index(document: &AreasInfoDocument) -> HashMap<String, AreasInfoMap> {
    let mut index = HashMap::new();
    for section in &document.sections {
        for map in &section.maps {
            index.insert(map.id.clone(), map.clone());
        }
    }
    index
}

fn areas_info_town_index(document: &AreasInfoDocument) -> HashMap<String, AreasInfoTown> {
    let mut index = HashMap::new();
    for section in &document.sections {
        index.insert(section.town.id.clone(), section.town.clone());
    }
    index
}

fn reward_index(map: Option<&AreasInfoMap>) -> HashMap<&str, &AreasInfoReward> {
    let mut index = HashMap::new();
    if let Some(map) = map {
        for reward in &map.rewards {
            index.insert(reward.id.as_str(), reward);
        }
    }
    index
}

fn display_name_values_from_clean() -> HashMap<String, HashMap<String, String>> {
    let path = paths::data_dir()
        .join("stage")
        .join("clean")
        .join("areas")
        .join("map-records.json");
    let Ok(records) = read_json_file::<serde_json::Value>(&path) else {
        return HashMap::new();
    };
    let Some(records) = records.as_array() else {
        return HashMap::new();
    };
    let mut names = HashMap::new();
    for record in records {
        let Some(id) = record.get("id").and_then(serde_json::Value::as_str) else {
            continue;
        };
        let Some(values) = record
            .get("displayName")
            .and_then(|display_name| display_name.get("values"))
            .and_then(serde_json::Value::as_object)
        else {
            continue;
        };
        let mut localized = HashMap::new();
        for locale in AREA_INFO_LOCALES {
            let value = values
                .get(*locale)
                .and_then(serde_json::Value::as_str)
                .unwrap_or_default()
                .to_string();
            localized.insert((*locale).to_string(), value);
        }
        names.insert(id.to_string(), localized);
    }
    names
}

fn display_name(
    display_names: &HashMap<String, HashMap<String, String>>,
    id: &str,
    locale: &str,
) -> String {
    display_names
        .get(id)
        .and_then(|values| values.get(locale))
        .filter(|value| !value.is_empty())
        .cloned()
        .unwrap_or_else(|| id.to_string())
}

fn insert_localized_text(
    conn: &Connection,
    resource: &str,
    record_key: &str,
    field: &str,
    locale: &str,
    value: &str,
) -> Result<(), StorageError> {
    conn.execute(
        "INSERT INTO catalog_localized_text (resource, record_key, field, locale, value)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(resource, record_key, field, locale) DO UPDATE SET
           value = excluded.value",
        params![resource, record_key, field, locale, value],
    )?;
    Ok(())
}

fn area_reward_record_key(area_id: &str, sort_order: usize, reward_id: &str) -> String {
    format!("{area_id}|{sort_order}|{reward_id}")
}

fn import_areas_info_into_candidate_db(db: &CatalogDb) -> Result<i64, String> {
    let zh_tw = load_areas_info("zh-TW")?;
    let mut localized_documents = HashMap::new();
    localized_documents.insert("zh-TW".to_string(), zh_tw.clone());
    for locale in AREA_INFO_LOCALES {
        if *locale != "zh-TW" {
            if let Some(document) = try_load_areas_info(locale) {
                localized_documents.insert((*locale).to_string(), document);
            }
        }
    }
    let localized_maps: HashMap<String, HashMap<String, AreasInfoMap>> = localized_documents
        .iter()
        .map(|(locale, document)| (locale.clone(), areas_info_map_index(document)))
        .collect();
    let localized_towns: HashMap<String, HashMap<String, AreasInfoTown>> = localized_documents
        .iter()
        .map(|(locale, document)| (locale.clone(), areas_info_town_index(document)))
        .collect();
    let display_names = display_name_values_from_clean();

    let mut conn = db.connection().map_err(|error| error.to_string())?;
    let tx = conn.transaction().map_err(|error| error.to_string())?;

    tx.execute("DELETE FROM area_map_rewards", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM area_maps", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM area_towns", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM area_sections", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM catalog_area_rewards", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM catalog_area_entries", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM catalog_area_sections", [])
        .map_err(|error| error.to_string())?;
    tx.execute(
        "DELETE FROM catalog_localized_text WHERE resource = 'areas'",
        [],
    )
    .map_err(|error| error.to_string())?;

    let mut map_count = 0_i64;
    for section in &zh_tw.sections {
        tx.execute(
            "INSERT INTO catalog_area_sections (section_id, sort_order) VALUES (?1, ?2)",
            params![section.id, section.order],
        )
        .map_err(|error| error.to_string())?;
        tx.execute(
            "INSERT INTO catalog_area_entries
                (area_id, section_id, kind, sort_order, town_id, pending)
             VALUES (?1, ?2, 'town', ?3, '', ?4)",
            params![
                section.town.id,
                section.id,
                0_i64,
                section.town.id.starts_with("_dev_pending:") as i64
            ],
        )
        .map_err(|error| error.to_string())?;

        for locale in AREA_INFO_LOCALES {
            let value = localized_towns
                .get(*locale)
                .and_then(|towns| towns.get(&section.town.id))
                .map(|town| town.default_hint.as_str())
                .unwrap_or_default();
            insert_localized_text(
                &tx,
                "areas",
                &section.town.id,
                "default_hint",
                locale,
                value,
            )
            .map_err(|error| error.to_string())?;
            let name = display_name(&display_names, &section.town.id, locale);
            insert_localized_text(&tx, "areas", &section.town.id, "name", locale, &name)
                .map_err(|error| error.to_string())?;
        }

        for map in &section.maps {
            tx.execute(
                "INSERT INTO catalog_area_entries
                    (area_id, section_id, kind, sort_order, town_id, pending)
                 VALUES (?1, ?2, 'map', ?3, ?4, ?5)",
                params![
                    map.id,
                    section.id,
                    map.order,
                    section.town.id,
                    map.id.starts_with("_dev_pending:") as i64
                ],
            )
            .map_err(|error| error.to_string())?;
            map_count += 1;

            for locale in AREA_INFO_LOCALES {
                let localized_map = localized_maps
                    .get(*locale)
                    .and_then(|maps| maps.get(&map.id));
                let hint = localized_map
                    .map(|localized_map| localized_map.hint.as_str())
                    .unwrap_or_default();
                let town_hint = localized_map
                    .map(|localized_map| localized_map.town_hint.as_str())
                    .unwrap_or_default();
                insert_localized_text(&tx, "areas", &map.id, "hint", locale, hint)
                    .map_err(|error| error.to_string())?;
                insert_localized_text(&tx, "areas", &map.id, "town_hint", locale, town_hint)
                    .map_err(|error| error.to_string())?;
                let name = display_name(&display_names, &map.id, locale);
                insert_localized_text(&tx, "areas", &map.id, "name", locale, &name)
                    .map_err(|error| error.to_string())?;
            }

            for (sort_order, reward) in map.rewards.iter().enumerate() {
                let tags_json =
                    serde_json::to_string(&reward.tags).unwrap_or_else(|_| "[]".to_string());
                tx.execute(
                    "INSERT INTO catalog_area_rewards
                        (area_id, reward_id, sort_order, priority, tags_json)
                     VALUES (?1, ?2, ?3, ?4, ?5)",
                    params![
                        map.id,
                        reward.id,
                        sort_order as i64,
                        reward.priority,
                        tags_json
                    ],
                )
                .map_err(|error| error.to_string())?;

                for locale in AREA_INFO_LOCALES {
                    let localized_map = localized_maps
                        .get(*locale)
                        .and_then(|maps| maps.get(&map.id));
                    let rewards = reward_index(localized_map);
                    let localized_reward = rewards.get(reward.id.as_str()).copied();
                    let record_key = area_reward_record_key(&map.id, sort_order, &reward.id);
                    insert_localized_text(
                        &tx,
                        "areas",
                        &record_key,
                        "reward_label",
                        locale,
                        localized_reward
                            .map(|localized_reward| localized_reward.label.as_str())
                            .unwrap_or_default(),
                    )
                    .map_err(|error| error.to_string())?;
                    insert_localized_text(
                        &tx,
                        "areas",
                        &record_key,
                        "reward_text",
                        locale,
                        localized_reward
                            .map(|localized_reward| localized_reward.text.as_str())
                            .unwrap_or_default(),
                    )
                    .map_err(|error| error.to_string())?;
                }
            }
        }
    }

    tx.commit().map_err(|error| error.to_string())?;
    log::info!(
        target: "catalog-dev-rust-import",
        "imported areasInfo localized catalog into {} ({} maps, {} locales)",
        db.path().display(),
        map_count,
        AREA_INFO_LOCALES.len()
    );
    Ok(map_count)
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
                    let count = import_areas_info_into_candidate_db(&db)?;
                    results.push(CatalogJsonReimportDomainResult {
                        domain: domain.to_string(),
                        resources: vec!["areasInfo_{locale}.json".to_string()],
                        row_counts: vec![count],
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
                    resources: vec!["areasInfo_{locale}.json".to_string()],
                    row_counts: vec![count],
                });
            }
            _ => {}
        }
    }

    Ok(CatalogJsonReimportSummary { domains: results })
}
