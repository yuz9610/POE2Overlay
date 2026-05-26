use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use rusqlite::{params, Connection};
use serde::Serialize;
use serde_json::{json, Value};

use crate::build_data::{BuildInfo, SUPPORTED_BUILD_SCHEMA_VERSION};
use crate::build_draft::{load_build_draft, validate_draft_document};
use crate::paths;
use crate::storage::catalog_db;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildDraftConversionResult {
    pub build_file: String,
    pub output_file: String,
    pub candidate: BuildInfo,
    pub diagnostics: Vec<BuildDraftConversionDiagnostic>,
    pub summary: BuildDraftConversionSummary,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildDraftConversionSummary {
    pub matched: usize,
    pub low_confidence: usize,
    pub unmatched: usize,
    pub errors: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildDraftConversionDiagnostic {
    pub severity: String,
    pub status: String,
    pub domain: String,
    pub path: String,
    pub input: String,
    pub matched_ref: Option<String>,
    pub label: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone)]
struct CatalogEntry {
    id: String,
    labels: Vec<String>,
    generation_type: Option<String>,
    slot: Option<String>,
}

#[derive(Default)]
struct CatalogMatcher {
    entries: Vec<CatalogEntry>,
    exact: HashMap<String, Vec<usize>>,
}

#[derive(Default)]
struct ConversionCatalog {
    gems: CatalogMatcher,
    item_bases: CatalogMatcher,
    modifiers: CatalogMatcher,
    areas: CatalogMatcher,
    valid_gems: HashSet<String>,
    valid_item_bases: HashSet<String>,
    valid_modifier_families: HashSet<String>,
    valid_areas: HashSet<String>,
}

#[derive(Debug, Clone)]
struct MatchResult {
    status: MatchStatus,
    id: String,
    label: String,
    generation_type: Option<String>,
    slot: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MatchStatus {
    Matched,
    LowConfidence,
}

pub fn convert_build_draft(build_file: &str) -> Result<BuildDraftConversionResult, String> {
    let started = std::time::Instant::now();
    log::info!(
        target: "bd-rust-build",
        "convert_build_draft start file={build_file}"
    );

    let draft = load_build_draft(build_file)?;
    validate_draft_document(&draft)?;
    let db = catalog_db();
    let conn = db.connection().map_err(|error| error.to_string())?;
    let catalog = load_conversion_catalog(&conn)?;
    let result = convert_draft_value(build_file, &draft, &catalog)?;

    log::info!(
        target: "bd-rust-build",
        "convert_build_draft complete file={} output={} matched={} lowConfidence={} unmatched={} errors={} elapsedMs={}",
        build_file,
        result.output_file,
        result.summary.matched,
        result.summary.low_confidence,
        result.summary.unmatched,
        result.summary.errors,
        started.elapsed().as_millis()
    );
    Ok(result)
}

pub fn publish_converted_build(
    build_file: &str,
    build: &BuildInfo,
) -> Result<BuildDraftPublishResult, String> {
    let db = catalog_db();
    let conn = db.connection().map_err(|error| error.to_string())?;
    let catalog = load_conversion_catalog(&conn)?;
    let output_file = if build_file.trim().is_empty() {
        build_file_name_from_id(&build.id)?
    } else {
        build_file_name_from_id(build_file.trim().trim_end_matches(".json"))?
    };

    if let Err(error) = validate_build_refs(build, &catalog) {
        log::warn!(
            target: "bd-rust-build",
            "publish_converted_build blocked file={} error={}",
            output_file,
            error
        );
        return Err(error);
    }

    let path = paths::build_file_path(&output_file)
        .ok_or_else(|| format!("invalid build output file: {output_file}"))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let raw = format!(
        "{}\n",
        serde_json::to_string_pretty(build).map_err(|error| error.to_string())?
    );
    fs::write(&path, raw.as_bytes()).map_err(|error| error.to_string())?;
    log::info!(
        target: "bd-rust-build",
        "publish_converted_build ok file={} path={}",
        output_file,
        path.display()
    );
    Ok(BuildDraftPublishResult {
        file_name: output_file,
        saved_path: format!("data/build{}", path_display_suffix(&path)),
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildDraftPublishResult {
    pub file_name: String,
    pub saved_path: String,
}

fn convert_draft_value(
    build_file: &str,
    draft: &Value,
    catalog: &ConversionCatalog,
) -> Result<BuildDraftConversionResult, String> {
    let id = string_field(draft, "id");
    let output_file = build_file_name_from_id(&id)?;
    let mut diagnostics = Vec::new();
    let language = normalize_build_language(&string_field(draft, "language"));
    let stages = draft
        .get("stages")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let converted_stages: Vec<Value> = stages
        .iter()
        .enumerate()
        .map(|(stage_index, stage)| convert_stage(stage_index, stage, catalog, &mut diagnostics))
        .collect();

    let extra_hints = convert_extra_hints(draft, catalog, &mut diagnostics);
    let build = BuildInfo {
        schema_version: SUPPORTED_BUILD_SCHEMA_VERSION.to_string(),
        id,
        name: string_field(draft, "name"),
        game_version: string_field(draft, "gameVersion"),
        language,
        source: serde_json::from_value(draft.get("source").cloned().unwrap_or_else(|| json!({})))
            .ok(),
        character: serde_json::from_value(
            draft
                .get("character")
                .cloned()
                .unwrap_or_else(|| json!({"classes":[],"ascendancies":[]})),
        )
        .ok(),
        tags: string_array_field(draft, "tags"),
        overview: string_field(draft, "overview"),
        stages: converted_stages,
        extra_hints,
    };

    let summary = summarize_diagnostics(&diagnostics);
    Ok(BuildDraftConversionResult {
        build_file: build_file.to_string(),
        output_file,
        candidate: build,
        diagnostics,
        summary,
    })
}

fn convert_stage(
    stage_index: usize,
    stage: &Value,
    catalog: &ConversionCatalog,
    diagnostics: &mut Vec<BuildDraftConversionDiagnostic>,
) -> Value {
    let stage_id = string_field(stage, "id");
    let skill_links = stage
        .get("skillLinks")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut converted_links = Vec::new();
    let mut active_gems_in_links = HashSet::new();

    for (link_index, link) in skill_links.iter().enumerate() {
        let text = string_field(link, "text");
        let mut gem_refs = Vec::new();
        for (part_index, raw_part) in split_skill_link_text(&text).into_iter().enumerate() {
            let path =
                format!("stages[{stage_index}].skillLinks[{link_index}].gemRefs[{part_index}]");
            match catalog.gems.match_text(&raw_part) {
                Some(matched) => {
                    push_match_diagnostic("gems", &path, &raw_part, &matched, diagnostics);
                    if part_index == 0 {
                        active_gems_in_links.insert(matched.id.clone());
                    }
                    gem_refs.push(Value::String(matched.id));
                }
                None => diagnostics.push(unmatched_diagnostic(
                    "gems",
                    &path,
                    &raw_part,
                    "No catalog gem matched this draft skill text.",
                )),
            }
        }
        converted_links.push(json!({
            "gemRefs": gem_refs,
            "weaponSet": optional_string_field(link, "weaponSet"),
        }));
    }

    let mut main_skill_refs = Vec::new();
    for (index, raw_skill) in string_array_field(stage, "mainSkills")
        .into_iter()
        .enumerate()
    {
        let path = format!("stages[{stage_index}].mainSkillRefs[{index}]");
        match catalog.gems.match_text(&raw_skill) {
            Some(matched) => {
                push_match_diagnostic("gems", &path, &raw_skill, &matched, diagnostics);
                main_skill_refs.push(Value::String(matched.id));
            }
            None => diagnostics.push(unmatched_diagnostic(
                "gems",
                &path,
                &raw_skill,
                "No catalog gem matched this draft main skill.",
            )),
        }
    }
    if main_skill_refs.is_empty() {
        main_skill_refs.extend(active_gems_in_links.into_iter().map(Value::String));
    }

    let gear_same_as_previous = stage
        .get("gearSameAsPrevious")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let gear = if gear_same_as_previous {
        Vec::new()
    } else {
        convert_gear(stage_index, stage, catalog, diagnostics)
    };

    json!({
        "id": stage_id,
        "label": string_field(stage, "label"),
        "levelRange": stage.get("levelRange").cloned().unwrap_or_else(|| json!([1, 1])),
        "skillLinks": converted_links,
        "mainSkillRefs": main_skill_refs,
        "passivePoints": null,
        "passives": [],
        "gear": gear,
        "gearSameAsPrevious": gear_same_as_previous,
        "transition": [],
        "notes": draft_text_sections(stage, "notes"),
    })
}

fn convert_gear(
    stage_index: usize,
    stage: &Value,
    catalog: &ConversionCatalog,
    diagnostics: &mut Vec<BuildDraftConversionDiagnostic>,
) -> Vec<Value> {
    let gear = stage
        .get("gear")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    gear.iter()
        .enumerate()
        .map(|(gear_index, item)| {
            let mut base_refs = Vec::new();
            let mut derived_slot = String::new();
            let mut derived_category_slug = String::new();
            for (base_index, raw_base) in string_array_field(item, "bases").into_iter().enumerate() {
                let path = format!(
                    "stages[{stage_index}].gear[{gear_index}].baseRefs[{base_index}]"
                );
                match catalog.item_bases.match_text(&raw_base) {
                    Some(matched) => {
                        if derived_slot.is_empty() {
                            derived_slot = matched.slot.clone().unwrap_or_default();
                        }
                        // item_slug is shaped `<category_slug>|<short_slug>`,
                        // e.g. `Body_Armours|Simple_Robe`. Persist the prefix
                        // so BD Manager can index this gear plan by stable key.
                        if derived_category_slug.is_empty() {
                            if let Some((slug, _)) = matched.id.split_once('|') {
                                derived_category_slug = slug.to_string();
                            }
                        }
                        push_match_diagnostic(
                            "item-bases",
                            &path,
                            &raw_base,
                            &matched,
                            diagnostics,
                        );
                        base_refs.push(Value::String(matched.id));
                    }
                    None => diagnostics.push(unmatched_diagnostic(
                        "item-bases",
                        &path,
                        &raw_base,
                        "No catalog item base matched this draft base.",
                    )),
                }
            }

            let affixes = item
                .get("affixes")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default()
                .iter()
                .enumerate()
                .map(|(affix_index, affix)| {
                    let label = string_field(affix, "label");
                    let note = optional_string_field(affix, "note").unwrap_or_default();
                    let input = [label.as_str(), note.as_str()]
                        .into_iter()
                        .filter(|text| !text.trim().is_empty())
                        .collect::<Vec<_>>()
                        .join(" ");
                    let path = format!(
                        "stages[{stage_index}].gear[{gear_index}].affixes[{affix_index}].modFamily"
                    );
                    // Draft schema has no `sourceType` concept of its own; the
                    // BD Manager picker is where users assign one. We forward
                    // the field through if a future draft variant carries it
                    // (e.g. AI prompt enriched with essence/perfect_essence
                    // hints) so the output JSON stays lossless.
                    let draft_source_type =
                        optional_string_field(affix, "sourceType").filter(|text| !text.is_empty());
                    // Same pass-through for `template` (I032-04 follow-up 4):
                    // a draft hand-edited to carry a "詞綴" template string
                    // should round-trip into the published Build JSON 1.0.
                    let draft_template =
                        optional_string_field(affix, "template").filter(|text| !text.is_empty());
                    let mut affix_value = match catalog.modifiers.match_text(&input) {
                        Some(matched) => {
                            push_match_diagnostic("modifiers", &path, &input, &matched, diagnostics);
                            json!({
                                "modFamily": matched.id,
                                "generationType": infer_generation_type(&note)
                                    .or(matched.generation_type)
                                    .unwrap_or_else(|| "prefix".to_string()),
                            })
                        }
                        None => {
                            diagnostics.push(unmatched_diagnostic(
                                "modifiers",
                                &path,
                                &input,
                                "No catalog modifier family matched this draft affix.",
                            ));
                            json!({
                                "modFamily": "",
                                "generationType": infer_generation_type(&note).unwrap_or_else(|| "prefix".to_string()),
                            })
                        }
                    };
                    if let Some(source_type) = draft_source_type {
                        if let Some(map) = affix_value.as_object_mut() {
                            map.insert("sourceType".to_string(), Value::String(source_type));
                        }
                    }
                    if let Some(template) = draft_template {
                        if let Some(map) = affix_value.as_object_mut() {
                            map.insert("template".to_string(), Value::String(template));
                        }
                    }
                    affix_value
                })
                .collect::<Vec<_>>();

            let slot = optional_string_field(item, "slot")
                .filter(|text| !text.trim().is_empty())
                .unwrap_or_else(|| derived_slot_for_label(&string_field(item, "label"), &derived_slot));
            let mut gear_value = json!({
                "id": non_empty_or_fallback(&string_field(item, "id"), &format!("gear-{stage_index}-{gear_index}")),
                "slot": slot,
                "baseRefs": base_refs,
                "affixes": affixes,
                "weaponSet": optional_string_field(item, "weaponSet"),
            });
            if !derived_category_slug.is_empty() {
                if let Some(map) = gear_value.as_object_mut() {
                    map.insert(
                        "categorySlug".to_string(),
                        Value::String(derived_category_slug),
                    );
                }
            }
            gear_value
        })
        .collect()
}

fn convert_extra_hints(
    draft: &Value,
    catalog: &ConversionCatalog,
    diagnostics: &mut Vec<BuildDraftConversionDiagnostic>,
) -> Vec<crate::build_data::BuildExtraHint> {
    draft
        .get("extraHints")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .filter_map(|(index, entry)| {
            let hint = string_field(entry, "hint");
            if hint.trim().is_empty() {
                return None;
            }
            let raw_area = optional_string_field(entry, "areaRef")
                .or_else(|| optional_string_field(entry, "name"))
                .unwrap_or_default();
            let path = format!("extraHints[{index}].areaRef");
            match catalog.areas.match_text(&raw_area) {
                Some(matched) => {
                    push_match_diagnostic("areas", &path, &raw_area, &matched, diagnostics);
                    Some(crate::build_data::BuildExtraHint {
                        area_ref: matched.id,
                        hint,
                    })
                }
                None => {
                    diagnostics.push(unmatched_diagnostic(
                        "areas",
                        &path,
                        &raw_area,
                        "No catalog area matched this draft area hint.",
                    ));
                    Some(crate::build_data::BuildExtraHint {
                        area_ref: String::new(),
                        hint,
                    })
                }
            }
        })
        .collect()
}

fn load_conversion_catalog(conn: &Connection) -> Result<ConversionCatalog, String> {
    let mut catalog = ConversionCatalog::default();
    load_gems(conn, &mut catalog)?;
    load_item_bases(conn, &mut catalog)?;
    load_modifier_families(conn, &mut catalog)?;
    load_areas(conn, &mut catalog)?;
    Ok(catalog)
}

fn load_gems(conn: &Connection, catalog: &mut ConversionCatalog) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT resource, slug, name FROM gems ORDER BY resource, slug")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    for row in rows {
        let (resource, slug, name) = row.map_err(|error| error.to_string())?;
        catalog.valid_gems.insert(slug.clone());
        let mut labels = vec![slug.clone(), slug.replace('_', " "), name];
        labels.extend(localized_values(conn, &resource, &slug)?);
        catalog.gems.add(CatalogEntry {
            id: slug,
            labels,
            generation_type: None,
            slot: None,
        });
    }
    Ok(())
}

fn load_item_bases(conn: &Connection, catalog: &mut ConversionCatalog) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT item_slug, name, category, group_name, category_slug FROM item_bases WHERE TRIM(item_slug) != ''")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    for row in rows {
        let (item_slug, name, category, group_name, category_slug) =
            row.map_err(|error| error.to_string())?;
        catalog.valid_item_bases.insert(item_slug.clone());
        let mut labels = vec![
            item_slug.clone(),
            short_slug(&item_slug),
            name,
            category,
            group_name,
        ];
        labels.extend(localized_values(conn, "item_bases", &item_slug)?);
        catalog.item_bases.add(CatalogEntry {
            id: item_slug,
            labels,
            generation_type: None,
            slot: slot_for_category_slug(&category_slug),
        });
    }
    Ok(())
}

fn load_modifier_families(
    conn: &Connection,
    catalog: &mut ConversionCatalog,
) -> Result<(), String> {
    let mut stmt = conn
        .prepare(
            "SELECT DISTINCT f.family, m.generation_type_id, m.generation_type, m.name, m.mod_text,
                    m.category_slug, m.tier_number
             FROM modifier_families f
             JOIN modifiers m ON m.id = f.modifier_id
             ORDER BY f.family, m.tier_number",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, i64>(6)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let mut seen: HashSet<String> = HashSet::new();
    for row in rows {
        let (family, generation_type_id, generation_type, name, mod_text, category_slug, tier) =
            row.map_err(|error| error.to_string())?;
        catalog.valid_modifier_families.insert(family.clone());
        let key = format!("{family}\0{generation_type_id}");
        if !seen.insert(key) {
            continue;
        }
        let record_key = format!("{category_slug}|{family}|{tier}|{generation_type_id}");
        let mut labels = vec![
            family.clone(),
            family.replace('_', " "),
            generation_type.clone(),
            name,
            mod_text,
        ];
        labels.extend(localized_values(conn, "modifiers", &record_key)?);
        catalog.modifiers.add(CatalogEntry {
            id: family,
            labels,
            generation_type: Some(generation_type_id),
            slot: None,
        });
    }
    Ok(())
}

fn load_areas(conn: &Connection, catalog: &mut ConversionCatalog) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT area_id FROM catalog_area_entries ORDER BY area_id")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| error.to_string())?;
    for row in rows {
        let area_id = row.map_err(|error| error.to_string())?;
        catalog.valid_areas.insert(area_id.clone());
        let mut labels = vec![area_id.clone(), area_id.replace('_', " ")];
        labels.extend(localized_values(conn, "areas", &area_id)?);
        catalog.areas.add(CatalogEntry {
            id: area_id,
            labels,
            generation_type: None,
            slot: None,
        });
    }
    Ok(())
}

fn localized_values(
    conn: &Connection,
    resource: &str,
    record_key: &str,
) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT value FROM catalog_localized_text
             WHERE resource = ?1 AND record_key = ?2 AND locale IN ('zh-TW', 'zh-CN', 'en')",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map(params![resource, record_key], |row| row.get::<_, String>(0))
        .map_err(|error| error.to_string())?;
    let mut values = Vec::new();
    for row in rows {
        let value = row.map_err(|error| error.to_string())?;
        if !value.trim().is_empty() {
            values.push(value);
        }
    }
    Ok(values)
}

fn validate_build_refs(build: &BuildInfo, catalog: &ConversionCatalog) -> Result<(), String> {
    if build.schema_version != SUPPORTED_BUILD_SCHEMA_VERSION {
        return Err(format!(
            "schemaVersion must be {:?}",
            SUPPORTED_BUILD_SCHEMA_VERSION
        ));
    }
    if build.id.trim().is_empty() || build.name.trim().is_empty() {
        return Err("build id and name are required".to_string());
    }

    for (stage_index, stage) in build.stages.iter().enumerate() {
        let skill_links = stage
            .get("skillLinks")
            .and_then(Value::as_array)
            .ok_or_else(|| format!("stages[{stage_index}].skillLinks must be an array"))?;
        for (link_index, link) in skill_links.iter().enumerate() {
            let gem_refs = link
                .get("gemRefs")
                .and_then(Value::as_array)
                .ok_or_else(|| {
                    format!(
                        "stages[{stage_index}].skillLinks[{link_index}].gemRefs must be an array"
                    )
                })?;
            if gem_refs.is_empty() {
                return Err(format!(
                    "stages[{stage_index}].skillLinks[{link_index}] has no gemRefs"
                ));
            }
            for (gem_index, gem) in gem_refs.iter().enumerate() {
                let gem = gem.as_str().unwrap_or_default();
                if !catalog.valid_gems.contains(gem) {
                    return Err(format!(
                        "invalid gemRef at stages[{stage_index}].skillLinks[{link_index}].gemRefs[{gem_index}]: {gem}"
                    ));
                }
            }
        }
        for (index, gem) in stage
            .get("mainSkillRefs")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .enumerate()
        {
            let gem = gem.as_str().unwrap_or_default();
            if !catalog.valid_gems.contains(gem) {
                return Err(format!(
                    "invalid mainSkillRef at stages[{stage_index}].mainSkillRefs[{index}]: {gem}"
                ));
            }
        }
        for (gear_index, gear) in stage
            .get("gear")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .enumerate()
        {
            let base_refs = gear
                .get("baseRefs")
                .and_then(Value::as_array)
                .ok_or_else(|| {
                    format!("stages[{stage_index}].gear[{gear_index}].baseRefs must be an array")
                })?;
            if base_refs.is_empty() {
                return Err(format!(
                    "stages[{stage_index}].gear[{gear_index}] has no valid baseRefs"
                ));
            }
            for (base_index, base) in base_refs.iter().enumerate() {
                let base = base.as_str().unwrap_or_default();
                if !catalog.valid_item_bases.contains(base) {
                    return Err(format!(
                        "invalid baseRef at stages[{stage_index}].gear[{gear_index}].baseRefs[{base_index}]: {base}"
                    ));
                }
            }
            for (affix_index, affix) in gear
                .get("affixes")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .enumerate()
            {
                let family = affix
                    .get("modFamily")
                    .and_then(Value::as_str)
                    .unwrap_or_default();
                if !catalog.valid_modifier_families.contains(family) {
                    return Err(format!(
                        "invalid modFamily at stages[{stage_index}].gear[{gear_index}].affixes[{affix_index}]: {family}"
                    ));
                }
            }
        }
    }
    for (index, hint) in build.extra_hints.iter().enumerate() {
        if !catalog.valid_areas.contains(&hint.area_ref) {
            return Err(format!(
                "invalid areaRef at extraHints[{index}]: {}",
                hint.area_ref
            ));
        }
    }
    Ok(())
}

impl CatalogMatcher {
    fn add(&mut self, mut entry: CatalogEntry) {
        entry.labels.sort();
        entry.labels.dedup();
        let index = self.entries.len();
        for label in &entry.labels {
            let normalized = normalize_match_text(label);
            if !normalized.is_empty() {
                self.exact.entry(normalized).or_default().push(index);
            }
        }
        self.entries.push(entry);
    }

    fn match_text(&self, input: &str) -> Option<MatchResult> {
        let normalized = normalize_match_text(input);
        if normalized.is_empty() {
            return None;
        }
        for candidate in normalized_candidates(input) {
            if let Some(indices) = self.exact.get(&candidate) {
                if let Some(entry) = indices.first().and_then(|index| self.entries.get(*index)) {
                    return Some(MatchResult {
                        status: MatchStatus::Matched,
                        id: entry.id.clone(),
                        label: display_label(entry),
                        generation_type: entry.generation_type.clone(),
                        slot: entry.slot.clone(),
                    });
                }
            }
        }

        let mut best: Option<(&CatalogEntry, usize)> = None;
        for entry in &self.entries {
            for label in &entry.labels {
                let candidate = normalize_match_text(label);
                if candidate.is_empty() {
                    continue;
                }
                let distance = levenshtein_limited(&normalized, &candidate, 3);
                let contains = normalized.len() >= 4
                    && candidate.len() >= 4
                    && (candidate.contains(&normalized) || normalized.contains(&candidate));
                if (contains || distance <= 2)
                    && best.as_ref().is_none_or(|(_, current)| distance < *current)
                {
                    best = Some((entry, distance));
                }
            }
        }
        best.map(|(entry, _)| MatchResult {
            status: MatchStatus::LowConfidence,
            id: entry.id.clone(),
            label: display_label(entry),
            generation_type: entry.generation_type.clone(),
            slot: entry.slot.clone(),
        })
    }
}

fn push_match_diagnostic(
    domain: &str,
    path: &str,
    input: &str,
    matched: &MatchResult,
    diagnostics: &mut Vec<BuildDraftConversionDiagnostic>,
) {
    let (severity, status, message) = match matched.status {
        MatchStatus::Matched => ("info", "matched", "Matched catalog ref."),
        MatchStatus::LowConfidence => (
            "warning",
            "lowConfidence",
            "Low-confidence catalog match; please review before publishing.",
        ),
    };
    diagnostics.push(BuildDraftConversionDiagnostic {
        severity: severity.to_string(),
        status: status.to_string(),
        domain: domain.to_string(),
        path: path.to_string(),
        input: input.to_string(),
        matched_ref: Some(matched.id.clone()),
        label: Some(matched.label.clone()),
        message: message.to_string(),
    });
}

fn unmatched_diagnostic(
    domain: &str,
    path: &str,
    input: &str,
    message: &str,
) -> BuildDraftConversionDiagnostic {
    BuildDraftConversionDiagnostic {
        severity: "error".to_string(),
        status: "unmatched".to_string(),
        domain: domain.to_string(),
        path: path.to_string(),
        input: input.to_string(),
        matched_ref: None,
        label: None,
        message: message.to_string(),
    }
}

fn summarize_diagnostics(
    diagnostics: &[BuildDraftConversionDiagnostic],
) -> BuildDraftConversionSummary {
    BuildDraftConversionSummary {
        matched: diagnostics
            .iter()
            .filter(|item| item.status == "matched")
            .count(),
        low_confidence: diagnostics
            .iter()
            .filter(|item| item.status == "lowConfidence")
            .count(),
        unmatched: diagnostics
            .iter()
            .filter(|item| item.status == "unmatched")
            .count(),
        errors: diagnostics
            .iter()
            .filter(|item| item.severity == "error")
            .count(),
    }
}

fn normalize_match_text(input: &str) -> String {
    let mut output = String::new();
    for ch in input.trim().to_lowercase().chars() {
        if ch.is_alphanumeric() {
            output.push(ch);
        }
    }
    strip_common_suffixes(&output)
}

fn normalized_candidates(input: &str) -> Vec<String> {
    let trimmed = input.trim();
    let mut values = vec![normalize_match_text(trimmed)];
    let without_tier = trimmed
        .split_whitespace()
        .filter(|part| {
            let lower = part.to_lowercase();
            !matches!(
                lower.as_str(),
                "i" | "ii" | "iii" | "iv" | "v" | "1" | "2" | "3" | "4" | "5"
            )
        })
        .collect::<Vec<_>>()
        .join(" ");
    values.push(normalize_match_text(&without_tier));
    values.sort();
    values.dedup();
    values
}

fn strip_common_suffixes(input: &str) -> String {
    for suffix in ["supportgem", "skillgem", "gem", "iii", "ii", "iv", "i", "v"] {
        if input.len() > suffix.len() + 2 && input.ends_with(suffix) {
            return input[..input.len() - suffix.len()].to_string();
        }
    }
    input.to_string()
}

fn levenshtein_limited(left: &str, right: &str, limit: usize) -> usize {
    if left.len().abs_diff(right.len()) > limit {
        return limit + 1;
    }
    let mut prev: Vec<usize> = (0..=right.len()).collect();
    let mut curr = vec![0; right.len() + 1];
    for (i, lc) in left.chars().enumerate() {
        curr[0] = i + 1;
        let mut row_min = curr[0];
        for (j, rc) in right.chars().enumerate() {
            let cost = usize::from(lc != rc);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
            row_min = row_min.min(curr[j + 1]);
        }
        if row_min > limit {
            return limit + 1;
        }
        std::mem::swap(&mut prev, &mut curr);
    }
    prev[right.len()]
}

fn split_skill_link_text(text: &str) -> Vec<String> {
    text.replace(['—', '–'], "-")
        .split(" - ")
        .flat_map(|part| part.split(" / "))
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(ToString::to_string)
        .collect()
}

fn infer_generation_type(input: &str) -> Option<String> {
    let normalized = normalize_match_text(input);
    if normalized.contains("prefix") || normalized.contains("前綴") || normalized.contains("前缀")
    {
        return Some("prefix".to_string());
    }
    if normalized.contains("suffix") || normalized.contains("後綴") || normalized.contains("后缀")
    {
        return Some("suffix".to_string());
    }
    None
}

fn slot_for_category_slug(category_slug: &str) -> Option<String> {
    match category_slug {
        "Bows" | "Crossbows" | "Quarterstaves" | "Staves" | "Two_Hand_Axes" | "Two_Hand_Maces"
        | "Two_Hand_Swords" => Some("weapon".to_string()),
        "Claws" | "Daggers" | "Flails" | "One_Hand_Axes" | "One_Hand_Maces" | "One_Hand_Swords"
        | "Sceptres" | "Spears" | "Wands" => Some("weapon".to_string()),
        "Bucklers" | "Foci" | "Shields" => Some("offhand".to_string()),
        "Quivers" => Some("quiver".to_string()),
        "Boots" => Some("boots".to_string()),
        "Gloves" => Some("gloves".to_string()),
        "Helmets" => Some("helm".to_string()),
        "Body_Armours" => Some("body".to_string()),
        "Rings" => Some("ring".to_string()),
        "Amulets" => Some("amulet".to_string()),
        "Belts" => Some("belt".to_string()),
        _ => None,
    }
}

fn derived_slot_for_label(label: &str, derived_slot: &str) -> String {
    if !derived_slot.is_empty() {
        return derived_slot.to_string();
    }
    let normalized = normalize_match_text(label);
    if normalized.contains("bow") || normalized.contains("弓") {
        return "weapon".to_string();
    }
    if normalized.contains("boot") || normalized.contains("鞋") {
        return "boots".to_string();
    }
    if normalized.contains("glove") || normalized.contains("手套") {
        return "gloves".to_string();
    }
    if normalized.contains("ring") || normalized.contains("戒") {
        return "ring".to_string();
    }
    if normalized.contains("amulet") || normalized.contains("項鍊") || normalized.contains("项链")
    {
        return "amulet".to_string();
    }
    if normalized.contains("belt") || normalized.contains("腰帶") || normalized.contains("腰带")
    {
        return "belt".to_string();
    }
    "weapon".to_string()
}

fn display_label(entry: &CatalogEntry) -> String {
    entry
        .labels
        .iter()
        .find(|label| !label.trim().is_empty())
        .cloned()
        .unwrap_or_else(|| entry.id.clone())
}

fn short_slug(item_slug: &str) -> String {
    item_slug
        .split('|')
        .next_back()
        .unwrap_or(item_slug)
        .replace('_', " ")
}

fn draft_text_sections(stage: &Value, field: &str) -> Vec<Value> {
    let items = string_array_field(stage, field);
    if items.is_empty() {
        return Vec::new();
    }
    vec![json!({
        "title": field,
        "items": items,
    })]
}

fn normalize_build_language(language: &str) -> String {
    match language {
        "zh-CN" | "zh-TW" | "en" => language.to_string(),
        "mixed" => "zh-TW".to_string(),
        _ => "zh-TW".to_string(),
    }
}

fn string_field(value: &Value, key: &str) -> String {
    value
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn optional_string_field(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(ToString::to_string)
}

fn string_array_field(value: &Value, key: &str) -> Vec<String> {
    value
        .get(key)
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(ToString::to_string)
        .collect()
}

fn non_empty_or_fallback(value: &str, fallback: &str) -> String {
    if value.trim().is_empty() {
        fallback.to_string()
    } else {
        value.to_string()
    }
}

fn build_file_name_from_id(id: &str) -> Result<String, String> {
    let normalized = id.trim().trim_end_matches(".json");
    if normalized.is_empty()
        || normalized.contains('/')
        || normalized.contains('\\')
        || normalized.contains("..")
    {
        return Err(format!("invalid id for file name: {id}"));
    }
    Ok(format!("{normalized}.json"))
}

fn path_display_suffix(path: &Path) -> String {
    let normalized = path.to_string_lossy().replace('\\', "/");
    if let Some(index) = normalized.find("/data/build") {
        return normalized[index + "/data/build".len()..].to_string();
    }
    if let Some(index) = normalized.find("data/build") {
        return normalized[index + "data/build".len()..].to_string();
    }
    format!("/{}", normalized)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_match_text_strips_common_noise() {
        assert_eq!(normalize_match_text("Ice Shot II"), "iceshot");
        assert_eq!(normalize_match_text("Bows|Crude_Bow"), "bowscrudebow");
        assert_eq!(normalize_match_text("物理點傷（前綴）"), "物理點傷前綴");
    }

    #[test]
    fn split_skill_link_text_handles_dash_links() {
        assert_eq!(
            split_skill_link_text("Ice Shot - Martial Tempo – Rapid Attacks"),
            vec![
                "Ice Shot".to_string(),
                "Martial Tempo".to_string(),
                "Rapid Attacks".to_string()
            ]
        );
    }
}
