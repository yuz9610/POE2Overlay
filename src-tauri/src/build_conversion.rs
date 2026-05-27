use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use rusqlite::{params, Connection};
use serde::Serialize;
use serde_json::{json, Value};

use crate::affix_shorthand::{
    resolve_pseudo_affix_kind, PseudoAffixKind, PSEUDO_AFFIX_MOD_FAMILY,
};
use crate::build_data::{BuildInfo, SUPPORTED_BUILD_SCHEMA_VERSION};
use crate::build_draft::{load_build_draft, prepare_draft_document};
use crate::paths;
use crate::storage::catalog_db;
use crate::storage::{
    areas_loader_locale, base_category_slug, read_modifier_rows, templatize_mod_text,
};

const AFFIX_TEMPLATE_SOURCES: &[&str] = &["normal", "essence", "perfect_essence"];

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

#[derive(Debug, Clone)]
struct AffixTemplateEntry {
    template: String,
    mod_family: String,
    generation_type: String,
    source_type: String,
}

#[derive(Default)]
struct AffixTemplateIndex {
    /// Keyed by base category slug (`Bows`, `Body_Armours`, …).
    by_base_slug: HashMap<String, Vec<AffixTemplateEntry>>,
}

#[derive(Debug, Clone)]
struct AffixTemplateMatch {
    status: MatchStatus,
    entry: AffixTemplateEntry,
}

#[derive(Default)]
struct ConversionCatalog {
    gems: CatalogMatcher,
    item_bases: CatalogMatcher,
    /// Index for matching draft affix text (draft `language`).
    affix_templates: AffixTemplateIndex,
    /// Index for `template` strings written into the candidate (BD Manager UI locale).
    affix_templates_display: Option<AffixTemplateIndex>,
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
    #[allow(dead_code)]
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

    let mut draft = load_build_draft(build_file)?;
    prepare_draft_document(&mut draft)?;
    let db = catalog_db();
    let conn = db.connection().map_err(|error| error.to_string())?;
    let match_locale = normalize_build_language(&string_field(&draft, "language"));
    let display_locale = normalize_build_language(&areas_loader_locale());
    let catalog = load_conversion_catalog(&conn, &match_locale, &display_locale)?;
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
    let match_locale = normalize_build_language(&build.language);
    let display_locale = normalize_build_language(&areas_loader_locale());
    let catalog = load_conversion_catalog(&conn, &match_locale, &display_locale)?;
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
                None => {
                    diagnostics.push(unmatched_diagnostic(
                        "gems",
                        &path,
                        &raw_part,
                        "No catalog gem matched this draft skill text.",
                    ));
                    // Keep draft text in the candidate so the 1.0 editor can show it (marked via diagnostics).
                    gem_refs.push(Value::String(raw_part));
                }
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
            None => {
                diagnostics.push(unmatched_diagnostic(
                    "gems",
                    &path,
                    &raw_skill,
                    "No catalog gem matched this draft main skill.",
                ));
                main_skill_refs.push(Value::String(raw_skill));
            }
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
                    None => {
                        diagnostics.push(unmatched_diagnostic(
                            "item-bases",
                            &path,
                            &raw_base,
                            "No catalog item base matched this draft base.",
                        ));
                        base_refs.push(Value::String(preserve_unmatched_base_ref(&raw_base)));
                    }
                }
            }

            // P3-A: if base matching yielded no categorySlug, try the draft
            // `gear[].category` hint first (new field from P1), then `gear[].label`
            // as a last-resort fallback. A high-confidence base match is never
            // overwritten — the hint only fills the gap when bases were absent or
            // all unmatched.
            let category_hint_input = optional_string_field(item, "category")
                .or_else(|| optional_string_field(item, "label"))
                .unwrap_or_default();
            let category_slug_source: &'static str = if !derived_category_slug.is_empty() {
                "baseMatch"
            } else if let Some(slug) = resolve_category_slug_from_hint(&category_hint_input) {
                derived_category_slug = slug.to_string();
                if derived_slot.is_empty() {
                    if let Some(slot) = slot_for_category_slug(slug) {
                        derived_slot = slot;
                    }
                }
                "categoryHint"
            } else {
                "none"
            };

            // P3-D: emit a per-gear categorySlugSource diagnostic so the frontend
            // can display a badge without scanning the full diagnostics list.
            diagnostics.push(BuildDraftConversionDiagnostic {
                severity: if category_slug_source == "none" {
                    "warning"
                } else {
                    "info"
                }
                .to_string(),
                status: category_slug_source.to_string(),
                domain: "item-bases".to_string(),
                path: format!("stages[{stage_index}].gear[{gear_index}].categorySlug"),
                input: category_hint_input,
                matched_ref: if derived_category_slug.is_empty() {
                    None
                } else {
                    Some(derived_category_slug.clone())
                },
                label: None,
                message: match category_slug_source {
                    "baseMatch" => "categorySlug derived from base match.".to_string(),
                    "categoryHint" => "categorySlug derived from category hint.".to_string(),
                    _ => "categorySlug could not be determined.".to_string(),
                },
            });

            // P3-B + P3-C: affix loop — use a for loop instead of map() so we
            // can mutate the upgrade-target tracking state.
            let draft_affixes = item
                .get("affixes")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();

            let mut affixes: Vec<Value> = Vec::new();
            // P3-C accumulators
            let mut candidate_upgrade_by_affix: Option<Value> = None;
            let mut upgrade_target_unresolved = false;

            for (affix_index, affix) in draft_affixes.iter().enumerate() {
                let label = string_field(affix, "label");
                let note = optional_string_field(affix, "note").unwrap_or_default();
                let input = [label.as_str(), note.as_str()]
                    .into_iter()
                    .filter(|text| !text.trim().is_empty())
                    .collect::<Vec<_>>()
                    .join(" ");
                let template_path = format!(
                    "stages[{stage_index}].gear[{gear_index}].affixes[{affix_index}].template"
                );
                let base_slug = base_category_slug(&derived_category_slug).to_string();

                // P3-B: resolve sourceType from the new `source` hint field
                // (added to draft schema by P1).  Fall back to an explicit
                // `sourceType` pass-through for hand-edited drafts that
                // already carry a normalised value.
                let draft_source_hint = optional_string_field(affix, "source");
                let draft_source_type_passthrough =
                    optional_string_field(affix, "sourceType").filter(|s| !s.is_empty());
                let resolved_source_type: Option<String> =
                    if let Some(ref hint) = draft_source_hint {
                        match parse_source_type(hint) {
                            Some(st) => Some(st.to_string()),
                            None => {
                                // Unrecognised hint — emit P3-D warning and fall
                                // back to explicit pass-through if available.
                                log::warn!(
                                    target: "bd-rust-build",
                                    "unrecognized source hint                                      stage={stage_index} gear={gear_index}                                      affix={affix_index} hint={hint}"
                                );
                                diagnostics.push(BuildDraftConversionDiagnostic {
                                    severity: "warning".to_string(),
                                    status: "sourceTypeUnresolved".to_string(),
                                    domain: "modifiers".to_string(),
                                    path: format!(
                                        "stages[{stage_index}].gear[{gear_index}]                                         .affixes[{affix_index}].sourceType"
                                    ),
                                    input: hint.clone(),
                                    matched_ref: None,
                                    label: None,
                                    message: format!(
                                        "Unrecognized source hint \"{hint}\"; sourceType not set."
                                    ),
                                });
                                draft_source_type_passthrough.clone()
                            }
                        }
                    } else {
                        // No `source` field — preserve old explicit pass-through.
                        draft_source_type_passthrough.clone()
                    };

                // Same pass-through for `template` (I032-04 follow-up 4).
                let draft_template =
                    optional_string_field(affix, "template").filter(|s| !s.is_empty());

                // P3-C: upgradeTarget flag — set by AI when the affix is the
                // "switch-on-find" criterion.
                let is_upgrade_target = affix
                    .get("upgradeTarget")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);

                let mut matched_affix_snapshot: Option<Value> = None;

                let mut affix_value = if derived_category_slug.is_empty() {
                    diagnostics.push(unmatched_diagnostic(
                        "modifiers",
                        &template_path,
                        &input,
                        "Cannot match affix template without gear categorySlug.",
                    ));
                    json!({
                        "modFamily": if label.trim().is_empty() { input.clone() } else { label.clone() },
                        "generationType": infer_generation_type(&note)
                            .unwrap_or_else(|| "prefix".to_string()),
                    })
                } else if is_flat_damage_shorthand(&input) {
                    let pseudo_kind =
                        resolve_pseudo_affix_kind(&input).unwrap_or(PseudoAffixKind::ElementalDamage);
                    let draft_source = if label.trim().is_empty() {
                        input.clone()
                    } else {
                        label.clone()
                    };
                    diagnostics.push(BuildDraftConversionDiagnostic {
                        severity: "warning".to_string(),
                        status: "pseudoAffix".to_string(),
                        domain: "modifiers".to_string(),
                        path: template_path.clone(),
                        input: input.clone(),
                        matched_ref: Some(pseudo_kind.slug().to_string()),
                        label: Some(draft_source.clone()),
                        message: pseudo_affix_diagnostic_message(pseudo_kind),
                    });

                    // Flat damage shorthand should fan out into:
                    // 1) [Pseudo] Elemental Damage
                    // 2) [Normal Prefix] Adds # to # Physical Damage (when catalog match exists).
                    let pseudo_value = json!({
                        "modFamily": PSEUDO_AFFIX_MOD_FAMILY,
                        "generationType": infer_generation_type(&note)
                            .unwrap_or_else(|| default_generation_for_pseudo(pseudo_kind)),
                        "sourceType": "normal",
                        "template": format!("pseudo:{}", pseudo_kind.slug()),
                        "pseudoAffix": pseudo_kind.slug(),
                        "draftSourceLabel": draft_source.clone(),
                    });

                    if let Some(matched) =
                        match_flat_damage_physical_template(&catalog.affix_templates, &base_slug)
                    {
                        push_template_match_diagnostic(
                            &template_path,
                            &input,
                            &matched,
                            diagnostics,
                        );
                        let entry = localize_affix_template_entry(
                            display_affix_template_index(catalog),
                            &base_slug,
                            &matched.entry,
                            &[input.as_str(), label.as_str()],
                        );
                        let mut physical_value = json!({
                            "modFamily": entry.mod_family,
                            "generationType": entry.generation_type,
                            "sourceType": entry.source_type,
                            "template": entry.template,
                        });
                        if matched.status == MatchStatus::LowConfidence {
                            if let Some(map) = physical_value.as_object_mut() {
                                map.insert("templateMatchPending".to_string(), Value::Bool(true));
                                map.insert(
                                    "draftSourceLabel".to_string(),
                                    Value::String(draft_source.clone()),
                                );
                            }
                        }
                        matched_affix_snapshot = Some(physical_value.clone());
                        affixes.push(pseudo_value);
                        physical_value
                    } else {
                        // Keep at least pseudo elemental damage when we cannot
                        // find a suitable physical template for this base type.
                        pseudo_value
                    }
                } else if let Some(pseudo_kind) = resolve_pseudo_affix_kind(&input) {
                    let draft_source = if label.trim().is_empty() {
                        input.clone()
                    } else {
                        label.clone()
                    };
                    diagnostics.push(BuildDraftConversionDiagnostic {
                        severity: "warning".to_string(),
                        status: "pseudoAffix".to_string(),
                        domain: "modifiers".to_string(),
                        path: template_path.clone(),
                        input: input.clone(),
                        matched_ref: Some(pseudo_kind.slug().to_string()),
                        label: Some(draft_source.clone()),
                        message: pseudo_affix_diagnostic_message(pseudo_kind),
                    });
                    json!({
                        "modFamily": PSEUDO_AFFIX_MOD_FAMILY,
                        "generationType": infer_generation_type(&note)
                            .unwrap_or_else(|| default_generation_for_pseudo(pseudo_kind)),
                        "sourceType": "normal",
                        "template": format!("pseudo:{}", pseudo_kind.slug()),
                        "pseudoAffix": pseudo_kind.slug(),
                        "draftSourceLabel": draft_source,
                    })
                } else if let Some(matched) =
                    match_affix_template(&catalog.affix_templates, &base_slug, &input)
                {
                    push_template_match_diagnostic(
                        &template_path,
                        &input,
                        &matched,
                        diagnostics,
                    );
                    let entry = localize_affix_template_entry(
                        display_affix_template_index(catalog),
                        &base_slug,
                        &matched.entry,
                        &[input.as_str(), label.as_str()],
                    );
                    let mut value = json!({
                        "modFamily": entry.mod_family,
                        "generationType": entry.generation_type,
                        "sourceType": entry.source_type,
                        "template": entry.template,
                    });
                    if matched.status == MatchStatus::LowConfidence {
                        if let Some(map) = value.as_object_mut() {
                            map.insert("templateMatchPending".to_string(), Value::Bool(true));
                            let draft_source = if label.trim().is_empty() {
                                input.clone()
                            } else {
                                label.clone()
                            };
                            if !draft_source.trim().is_empty() {
                                map.insert(
                                    "draftSourceLabel".to_string(),
                                    Value::String(draft_source),
                                );
                            }
                        }
                    }
                    matched_affix_snapshot = Some(value.clone());
                    value
                } else {
                    diagnostics.push(unmatched_diagnostic(
                        "modifiers",
                        &template_path,
                        &input,
                        "No catalog affix template matched this draft affix text.",
                    ));
                    json!({
                        "modFamily": if label.trim().is_empty() { input.clone() } else { label.clone() },
                        "generationType": infer_generation_type(&note)
                            .unwrap_or_else(|| "prefix".to_string()),
                    })
                };

                if let Some(ref source_type) = resolved_source_type {
                    if let Some(map) = affix_value.as_object_mut() {
                        map.insert("sourceType".to_string(), Value::String(source_type.clone()));
                    }
                }
                if let Some(ref template) = draft_template {
                    if affix_value.get("template").is_none() {
                        if let Some(map) = affix_value.as_object_mut() {
                            map.insert("template".to_string(), Value::String(template.clone()));
                        }
                    }
                }

                if is_upgrade_target {
                    if let Some(candidate) = matched_affix_snapshot {
                        if candidate_upgrade_by_affix.is_none() {
                            candidate_upgrade_by_affix = Some(candidate);
                        }
                    } else {
                        upgrade_target_unresolved = true;
                    }
                }

                affixes.push(affix_value);
            }

            // P3-D: emit upgradeTargetUnresolved warning when the flagged affix
            // did not match any catalog modifier family.
            if upgrade_target_unresolved && candidate_upgrade_by_affix.is_none() {
                diagnostics.push(BuildDraftConversionDiagnostic {
                    severity: "warning".to_string(),
                    status: "upgradeTargetUnresolved".to_string(),
                    domain: "modifiers".to_string(),
                    path: format!(
                        "stages[{stage_index}].gear[{gear_index}].upgradeByAffix"
                    ),
                    input: String::new(),
                    matched_ref: None,
                    label: None,
                    message: "upgradeTarget affix did not match any catalog modifier; \
                              please set upgradeByAffix manually."
                        .to_string(),
                });
            }

            let slot = optional_string_field(item, "slot")
                .filter(|text| !text.trim().is_empty())
                .unwrap_or_else(|| {
                    derived_slot_for_label(&string_field(item, "label"), &derived_slot)
                });

            // Build the gear value with new P3 metadata fields.
            let mut gear_value = json!({
                "id": non_empty_or_fallback(
                    &string_field(item, "id"),
                    &format!("gear-{stage_index}-{gear_index}"),
                ),
                "slot": slot,
                "baseRefs": base_refs,
                "affixes": affixes,
                "weaponSet": optional_string_field(item, "weaponSet"),
                // P3-D: expose resolution source so frontend can show a badge
                // ("AI hint" vs "base match") without scanning diagnostics.
                "categorySlugSource": category_slug_source,
            });
            if !derived_category_slug.is_empty() {
                if let Some(map) = gear_value.as_object_mut() {
                    map.insert(
                        "categorySlug".to_string(),
                        Value::String(derived_category_slug),
                    );
                }
            }
            // P3-C: attach the upgrade candidate for the frontend to display as
            // a confirmation prompt; the user must confirm before upgradeByAffix
            // is written to the published Build JSON 1.0.
            if let Some(candidate) = candidate_upgrade_by_affix {
                if let Some(map) = gear_value.as_object_mut() {
                    map.insert("candidateUpgradeByAffix".to_string(), candidate);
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
                        area_ref: raw_area.clone(),
                        hint,
                    })
                }
            }
        })
        .collect()
}

fn load_conversion_catalog(
    conn: &Connection,
    match_locale: &str,
    display_locale: &str,
) -> Result<ConversionCatalog, String> {
    let mut catalog = ConversionCatalog::default();
    load_gems(conn, &mut catalog)?;
    load_item_bases(conn, &mut catalog)?;
    load_affix_templates(
        conn,
        match_locale,
        &mut catalog.affix_templates,
        Some(&mut catalog.valid_modifier_families),
    )?;
    if display_locale == match_locale {
        catalog.affix_templates_display = None;
    } else {
        let mut display = AffixTemplateIndex::default();
        load_affix_templates(conn, display_locale, &mut display, None)?;
        catalog.affix_templates_display = Some(display);
    }
    load_areas(conn, &mut catalog)?;
    Ok(catalog)
}

fn display_affix_template_index(catalog: &ConversionCatalog) -> &AffixTemplateIndex {
    catalog
        .affix_templates_display
        .as_ref()
        .unwrap_or(&catalog.affix_templates)
}

/// Rewrite a match-locale template to the BD Manager UI locale when the triple
/// `(modFamily, generationType, sourceType)` maps to a single row there.
fn localize_affix_template_entry(
    display_index: &AffixTemplateIndex,
    base_slug: &str,
    entry: &AffixTemplateEntry,
    draft_hints: &[&str],
) -> AffixTemplateEntry {
    let Some(candidates) = display_index.by_base_slug.get(base_slug) else {
        return entry.clone();
    };
    let matches: Vec<&AffixTemplateEntry> = candidates
        .iter()
        .filter(|candidate| {
            candidate.mod_family == entry.mod_family
                && candidate.generation_type == entry.generation_type
                && candidate.source_type == entry.source_type
        })
        .collect();
    match matches.len() {
        0 => entry.clone(),
        1 => matches[0].clone(),
        _ => {
            let mut hints: Vec<&str> = draft_hints
                .iter()
                .copied()
                .filter(|hint| !hint.trim().is_empty())
                .collect();
            if hints.is_empty() {
                hints.push(entry.template.as_str());
            }
            if let Some(best) = pick_best_affix_template_entry(&hints, &matches) {
                return best;
            }
            matches
                .into_iter()
                .find(|candidate| candidate.template == entry.template)
                .cloned()
                .unwrap_or_else(|| entry.clone())
        }
    }
}

fn semantic_compact_tokens(text: &str) -> Vec<String> {
    let compact = affix_template_compact_key(text);
    let mut tokens = vec![compact.clone()];
    let lower = text.to_lowercase();
    if compact.contains("projectile") || lower.contains("projectile") {
        tokens.push("projectile".to_string());
        tokens.push("投射物".to_string());
    }
    if compact.contains("attack") || lower.contains("attack") {
        tokens.push("attack".to_string());
        tokens.push("攻擊".to_string());
        tokens.push("攻击".to_string());
    }
    tokens.sort();
    tokens.dedup();
    tokens
}

fn affix_semantic_overlap_score(left: &str, right: &str) -> usize {
    let mut best = 0;
    for left_token in semantic_compact_tokens(left) {
        for right_token in semantic_compact_tokens(right) {
            best = best.max(affix_template_overlap_score(&left_token, &right_token));
        }
    }
    best
}

fn affix_template_overlap_score(left: &str, right: &str) -> usize {
    let left_key = affix_template_compact_key(left);
    let right_key = affix_template_compact_key(right);
    if left_key.len() < 4 || right_key.len() < 4 {
        return 0;
    }
    if left_key.contains(&right_key) || right_key.contains(&left_key) {
        left_key.len().min(right_key.len())
    } else {
        0
    }
}

fn pick_best_affix_template_entry(
    hints: &[&str],
    candidates: &[&AffixTemplateEntry],
) -> Option<AffixTemplateEntry> {
    let mut best: Option<(AffixTemplateEntry, usize)> = None;
    for candidate in candidates {
        let score = hints
            .iter()
            .map(|hint| affix_semantic_overlap_score(hint, &candidate.template))
            .max()
            .unwrap_or(0);
        if score == 0 {
            continue;
        }
        match &best {
            None => best = Some(((*candidate).clone(), score)),
            Some((_, best_score)) if score > *best_score => {
                best = Some(((*candidate).clone(), score));
            }
            Some((_, best_score)) if score == *best_score => {
                return None;
            }
            _ => {}
        }
    }
    best.map(|(entry, _)| entry)
}

fn modifier_source_order(source_type: &str) -> usize {
    AFFIX_TEMPLATE_SOURCES
        .iter()
        .position(|candidate| *candidate == source_type)
        .unwrap_or(AFFIX_TEMPLATE_SOURCES.len())
}

fn load_affix_templates(
    conn: &Connection,
    locale: &str,
    index: &mut AffixTemplateIndex,
    mut valid_modifier_families: Option<&mut HashSet<String>>,
) -> Result<(), String> {
    let rows = read_modifier_rows(conn, locale).map_err(|error| error.to_string())?;
    type DedupKey = (String, String, String);
    let mut deduped: HashMap<DedupKey, AffixTemplateEntry> = HashMap::new();

    for row in rows {
        let mod_family = row.mod_families.trim();
        if mod_family.is_empty() {
            continue;
        }
        let source_type = row.source_type.trim();
        if !AFFIX_TEMPLATE_SOURCES.contains(&source_type) {
            continue;
        }
        let generation_type = row.generation_type_id.trim();
        if generation_type != "prefix" && generation_type != "suffix" {
            continue;
        }
        let category_slug = row.category_slug.trim();
        if category_slug.is_empty() {
            continue;
        }
        let base_slug = base_category_slug(category_slug).to_string();
        let raw_text = if !row.mod_text.trim().is_empty() {
            row.mod_text.trim()
        } else if !row.name.trim().is_empty() {
            row.name.trim()
        } else {
            continue;
        };
        let template = templatize_mod_text(raw_text);
        if template.is_empty() {
            continue;
        }
        let entry = AffixTemplateEntry {
            template: template.clone(),
            mod_family: mod_family.to_string(),
            generation_type: generation_type.to_string(),
            source_type: source_type.to_string(),
        };
        let key = (base_slug, generation_type.to_string(), template);
        match deduped.get(&key) {
            Some(existing)
                if modifier_source_order(&existing.source_type)
                    <= modifier_source_order(source_type) => {}
            _ => {
                deduped.insert(key, entry);
            }
        }
    }

    index.by_base_slug.clear();
    for ((base_slug, _generation_type, _template), entry) in deduped {
        if let Some(families) = valid_modifier_families.as_deref_mut() {
            families.insert(entry.mod_family.clone());
        }
        index.by_base_slug.entry(base_slug).or_default().push(entry);
    }

    for options in index.by_base_slug.values_mut() {
        options.sort_by(|left, right| left.template.cmp(&right.template));
        options.dedup_by(|left, right| {
            left.template == right.template
                && left.generation_type == right.generation_type
                && left.mod_family == right.mod_family
        });
    }

    Ok(())
}

fn affix_template_compact_key(text: &str) -> String {
    normalize_match_text(text)
}

fn affix_query_compact_aliases(query_compact: &str) -> Vec<String> {
    let mut aliases = vec![query_compact.to_string()];
    match query_compact {
        "attackspersecond" | "attackpersecond" | "aps" => {
            aliases.push("increasedattackspeed".to_string());
            aliases.push("localincreasedattackspeed".to_string());
        }
        "ipd" | "physicaldamagepercent" | "increasedphysicaldamagepercent" => {
            aliases.push("increasedphysicaldamage".to_string());
            aliases.push("localphysicaldamagepercent".to_string());
        }
        "flatdamage" | "flatdmg" => {
            aliases.push("addstophysicaldamage".to_string());
            aliases.push("physicaldamage".to_string());
            aliases.push("addstoelementaldamage".to_string());
            aliases.push("elementaldamage".to_string());
        }
        _ => {}
    }
    aliases.sort();
    aliases.dedup();
    aliases
}

fn is_flat_damage_shorthand(input: &str) -> bool {
    matches!(
        affix_template_compact_key(input).as_str(),
        "flatdamage" | "flatdmg"
    )
}

fn looks_like_physical_damage_template(entry: &AffixTemplateEntry) -> bool {
    let template = affix_template_compact_key(&entry.template);
    let family = affix_template_compact_key(&entry.mod_family);
    (template.contains("physicaldamage") || family.contains("physicaldamage"))
        && (template.contains("adds") || template.contains("to"))
}

fn match_flat_damage_physical_template(
    index: &AffixTemplateIndex,
    base_slug: &str,
) -> Option<AffixTemplateMatch> {
    let entries = index.by_base_slug.get(base_slug)?;
    let mut best: Option<AffixTemplateEntry> = None;
    let mut best_score = 0usize;
    for entry in entries {
        if entry.source_type != "normal" || entry.generation_type != "prefix" {
            continue;
        }
        if !looks_like_physical_damage_template(entry) {
            continue;
        }
        let compact = affix_template_compact_key(&entry.template);
        let mut score = 0usize;
        if compact.contains("addsto") {
            score += 20;
        }
        if compact.contains("physicaldamage") {
            score += 20;
        }
        if compact.contains("addstophysicaldamage") {
            score += 40;
        }
        if score > best_score {
            best_score = score;
            best = Some(entry.clone());
        }
    }
    best.map(|entry| AffixTemplateMatch {
        status: MatchStatus::LowConfidence,
        entry,
    })
}

fn default_generation_for_pseudo(kind: PseudoAffixKind) -> String {
    match kind {
        PseudoAffixKind::Resistances => "suffix".to_string(),
        _ => "prefix".to_string(),
    }
}

fn pseudo_affix_diagnostic_message(kind: PseudoAffixKind) -> String {
    match kind {
        PseudoAffixKind::Evasion => {
            "Mobalytics shorthand for evasion; replace with +# to Evasion Rating or #% increased Evasion Rating."
                .to_string()
        }
        PseudoAffixKind::Armour => {
            "Mobalytics shorthand for armour; replace with +# to Armour or #% increased Armour."
                .to_string()
        }
        PseudoAffixKind::EnergyShield => {
            "Mobalytics shorthand for energy shield; replace with +# to maximum Energy Shield or #% increased Energy Shield."
                .to_string()
        }
        PseudoAffixKind::Resistances => {
            "Mobalytics shorthand for resistances; replace with +# to Fire/Cold/Lightning/Chaos Resistance or all-resist."
                .to_string()
        }
        PseudoAffixKind::ElementalDamage => {
            "Mobalytics shorthand for elemental damage; replace with Adds # to Cold/Fire/Lightning Damage."
                .to_string()
        }
    }
}

fn affix_match_tie_break(query_compact: &str, entry: &AffixTemplateEntry) -> i32 {
    let template_compact = affix_template_compact_key(&entry.template);
    let mut bonus = 0i32;

    // Mobalytics "Life" → flat max life, then % max life, then regen; deprioritize hybrids.
    if query_compact == "life" || query_compact == "生命" {
        if entry.mod_family == "LifeRegeneration"
            || template_compact.contains("liferegeneration")
            || template_compact.contains("regeneration")
            || template_compact.contains("persecond")
        {
            bonus -= 100;
        }
        if template_compact.contains("tomaximumlife") && !template_compact.contains("increased") {
            bonus += 100;
        } else if template_compact.contains("increased") && template_compact.contains("maximumlife")
        {
            bonus += 85;
        } else if template_compact.contains("maximumlife") {
            bonus += 70;
        }
        if entry.mod_family == "BaseLocalDefencesAndLife"
            || ((template_compact.contains("armour")
                || template_compact.contains("armor")
                || template_compact.contains("evasion"))
                && template_compact.contains("maximumlife"))
        {
            bonus -= 60;
        } else if entry.mod_family == "IncreasedLife" {
            bonus += 10;
        }
    }

    bonus
}

fn match_affix_template(
    index: &AffixTemplateIndex,
    base_slug: &str,
    raw_input: &str,
) -> Option<AffixTemplateMatch> {
    let input = raw_input.trim();
    if input.is_empty() {
        return None;
    }
    let query_display = templatize_mod_text(input);
    let query_compact = affix_template_compact_key(input);
    let query_aliases = affix_query_compact_aliases(&query_compact);
    if query_display.len() < 2 && query_compact.len() < 2 {
        return None;
    }
    let entries = index.by_base_slug.get(base_slug)?;

    for entry in entries {
        if entry.template == query_display {
            return Some(AffixTemplateMatch {
                status: MatchStatus::Matched,
                entry: entry.clone(),
            });
        }
    }

    let mut best_contains: Option<(AffixTemplateEntry, usize, i32)> = None;
    for entry in entries {
        let template_compact = affix_template_compact_key(&entry.template);
        let mut best_entry_score = 0usize;
        let mut best_alias_for_entry = query_compact.as_str();
        for alias in &query_aliases {
            if alias.len() < 4 || template_compact.len() < 4 {
                continue;
            }
            let score = if template_compact.contains(alias) {
                alias.len()
            } else if alias.contains(&template_compact) {
                template_compact.len()
            } else {
                0
            };
            if score > best_entry_score {
                best_entry_score = score;
                best_alias_for_entry = alias;
            }
        }
        if best_entry_score > 0 {
            let tie_break = affix_match_tie_break(best_alias_for_entry, entry);
            let replace = best_contains.as_ref().is_none_or(|(_, best_score, best_tie)| {
                best_entry_score > *best_score
                    || (best_entry_score == *best_score && tie_break > *best_tie)
            });
            if replace {
                best_contains = Some((entry.clone(), best_entry_score, tie_break));
            }
        }
    }
    if let Some((entry, _, _)) = best_contains {
        return Some(AffixTemplateMatch {
            status: MatchStatus::LowConfidence,
            entry,
        });
    }

    let mut best_lev: Option<(AffixTemplateEntry, usize)> = None;
    for entry in entries {
        let template_compact = affix_template_compact_key(&entry.template);
        let distance = query_aliases
            .iter()
            .map(|alias| levenshtein_limited(alias, &template_compact, 4))
            .min()
            .unwrap_or(5);
        if distance <= 3
            && best_lev
                .as_ref()
                .is_none_or(|(_, best_distance)| distance < *best_distance)
        {
            best_lev = Some((entry.clone(), distance));
        }
    }
    best_lev.map(|(entry, _)| AffixTemplateMatch {
        status: MatchStatus::LowConfidence,
        entry,
    })
}

fn push_template_match_diagnostic(
    path: &str,
    input: &str,
    matched: &AffixTemplateMatch,
    diagnostics: &mut Vec<BuildDraftConversionDiagnostic>,
) {
    let (severity, status, message) = match matched.status {
        MatchStatus::Matched => ("info", "matched", "Matched catalog affix template."),
        MatchStatus::LowConfidence => (
            "warning",
            "lowConfidence",
            "Low-confidence template match; confirm in BD Manager before publishing.",
        ),
    };
    diagnostics.push(BuildDraftConversionDiagnostic {
        severity: severity.to_string(),
        status: status.to_string(),
        domain: "modifiers".to_string(),
        path: path.to_string(),
        input: input.to_string(),
        matched_ref: Some(matched.entry.template.clone()),
        label: Some(matched.entry.template.clone()),
        message: message.to_string(),
    });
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
                if family == PSEUDO_AFFIX_MOD_FAMILY {
                    let pseudo = affix
                        .get("pseudoAffix")
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    if pseudo.trim().is_empty() {
                        return Err(format!(
                            "pseudo modFamily requires pseudoAffix at stages[{stage_index}].gear[{gear_index}].affixes[{affix_index}]"
                        ));
                    }
                    continue;
                }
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

/// Placeholder `baseRef` for draft bases that did not match catalog (shown in UI, blocked on publish).
fn preserve_unmatched_base_ref(raw_base: &str) -> String {
    let trimmed = raw_base.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.contains('|') {
        return trimmed.to_string();
    }
    format!("legacy|{trimmed}")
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
    let left_chars: Vec<char> = left.chars().collect();
    let right_chars: Vec<char> = right.chars().collect();
    if left_chars.len().abs_diff(right_chars.len()) > limit {
        return limit + 1;
    }
    let mut prev: Vec<usize> = (0..=right_chars.len()).collect();
    let mut curr = vec![0; right_chars.len() + 1];
    for (i, lc) in left_chars.iter().enumerate() {
        curr[0] = i + 1;
        let mut row_min = curr[0];
        for (j, rc) in right_chars.iter().enumerate() {
            let cost = usize::from(lc != rc);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
            row_min = row_min.min(curr[j + 1]);
        }
        if row_min > limit {
            return limit + 1;
        }
        std::mem::swap(&mut prev, &mut curr);
    }
    prev[right_chars.len()]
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

// ============================================================
// P3-A: Category hint → categorySlug
// ============================================================

/// Normalise a free-text category hint for lookup-table matching.
/// Unlike `normalize_match_text` this does **not** strip common gem suffixes.
fn normalize_hint_text(input: &str) -> String {
    input
        .trim()
        .to_lowercase()
        .chars()
        .filter(|ch| ch.is_alphanumeric())
        .collect()
}

/// Map a free-text category hint (from `gear[].category` or `gear[].label`)
/// to a canonical `categorySlug` string used in the Build JSON 1.0 schema.
///
/// Accepts simplified Chinese, traditional Chinese, and English names for all
/// major equipment categories.  Returns `None` when the hint is too ambiguous
/// or not in the lookup table; the caller falls back to the existing
/// base-derived `categorySlug` path.
fn resolve_category_slug_from_hint(hint: &str) -> Option<&'static str> {
    match normalize_hint_text(hint).as_str() {
        // ── Ranged weapons ────────────────────────────────────────────────
        "弓" | "弓箭" | "弓类" | "弓類" | "bow" | "bows" => Some("Bows"),
        "弩" | "十字弓" | "弩弓" | "crossbow" | "crossbows" => Some("Crossbows"),
        // ── Staves / wands ───────────────────────────────────────────────
        "法杖" | "魔杖" | "wand" | "wands" => Some("Wands"),
        "权杖" | "權杖" | "节杖" | "節杖" | "sceptre" | "sceptres" | "scepter" | "scepters" => {
            Some("Sceptres")
        }
        "法棍" | "长杖" | "長杖" | "staff" | "staves" => Some("Staves"),
        "四分杖" | "短节杖" | "短節杖" | "quarterstaff" | "quarterstaves" => {
            Some("Quarterstaves")
        }
        // ── One-handed melee ────────────────────────────────────────────
        "单手剑" | "單手劍" | "单手刀" | "onehandsword" | "onehandswords" => {
            Some("One_Hand_Swords")
        }
        "单手斧" | "單手斧" | "onehandaxe" | "onehandaxes" => Some("One_Hand_Axes"),
        "单手锤" | "單手錘" | "单手棍" | "onehandmace" | "onehandmaces" => {
            Some("One_Hand_Maces")
        }
        "匕首" | "短刃" | "短剑" | "短劍" | "dagger" | "daggers" => Some("Daggers"),
        "爪" | "爪子" | "claw" | "claws" => Some("Claws"),
        "连枷" | "連枷" | "flail" | "flails" => Some("Flails"),
        "长矛" | "長矛" | "长枪" | "長槍" | "矛" | "spear" | "spears" => Some("Spears"),
        // ── Two-handed melee ────────────────────────────────────────────
        "双手剑" | "雙手劍" | "twohandsword" | "twohandswords" => Some("Two_Hand_Swords"),
        "双手斧" | "雙手斧" | "twohandaxe" | "twohandaxes" => Some("Two_Hand_Axes"),
        "双手锤" | "雙手錘" | "双手棍" | "twohandmace" | "twohandmaces" => {
            Some("Two_Hand_Maces")
        }
        // ── Off-hand ────────────────────────────────────────────────────
        "盾" | "盾牌" | "shield" | "shields" => Some("Shields"),
        "圆盾" | "圓盾" | "buckler" | "bucklers" => Some("Bucklers"),
        "焦点" | "焦點" | "法器" | "focus" | "foci" => Some("Foci"),
        "箭袋" | "箙" | "箭囊" | "quiver" | "quivers" => Some("Quivers"),
        // ── Armour ──────────────────────────────────────────────────────
        "身甲" | "躯甲" | "軀甲" | "体甲" | "胸甲" | "体铠" | "身体护甲" | "身體護甲"
        | "bodyarmour" | "bodyarmours" | "bodyarmor" => Some("Body_Armours"),
        "头盔" | "頭盔" | "战盔" | "戰盔" | "盔" | "helmet" | "helmets" => Some("Helmets"),
        "手套" | "glove" | "gloves" => Some("Gloves"),
        "鞋" | "靴" | "护靴" | "護靴" | "鞋子" | "boot" | "boots" => Some("Boots"),
        // ── Jewellery ───────────────────────────────────────────────────
        "戒指" | "戒环" | "戒環" | "ring" | "rings" => Some("Rings"),
        "项链" | "項鍊" | "吊坠" | "吊墜" | "护身符" | "護身符" | "amulet" | "amulets" => {
            Some("Amulets")
        }
        "腰带" | "腰帶" | "腰链" | "腰鍊" | "belt" | "belts" => Some("Belts"),
        _ => None,
    }
}

// ============================================================
// P3-B: Source type parsing
// ============================================================

/// Normalise a free-text source hint (from `affixes[].source`) to a canonical
/// `sourceType` value used in the Build JSON 1.0 schema.
///
/// Returns:
/// - `Some("normal")` for empty, "normal", or equivalent Chinese terms
/// - `Some("essence")` for essence / 精髓 / 精华
/// - `Some("perfect_essence")` for perfect essence / 完美精髓 / 完美精华
/// - `None` when the hint is non-empty but unrecognised (caller emits a
///   diagnostic warning and leaves `sourceType` unset)
fn parse_source_type(hint: &str) -> Option<&'static str> {
    match normalize_hint_text(hint).as_str() {
        "" | "normal" | "基础" | "基礎" | "普通" | "一般" => Some("normal"),
        "essence" | "精髓" | "精华" | "精華" => Some("essence"),
        "perfectessence" | "完美精髓" | "完美精华" | "完美精華" => {
            Some("perfect_essence")
        }
        _ => None,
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
    fn life_shorthand_prefers_flat_max_life_over_percent_and_regen() {
        let regen = AffixTemplateEntry {
            template: "# Life Regeneration per second".to_string(),
            mod_family: "LifeRegeneration".to_string(),
            generation_type: "suffix".to_string(),
            source_type: "normal".to_string(),
        };
        let percent = AffixTemplateEntry {
            template: "#% increased maximum Life".to_string(),
            mod_family: "IncreasedLife".to_string(),
            generation_type: "prefix".to_string(),
            source_type: "normal".to_string(),
        };
        let flat = AffixTemplateEntry {
            template: "+# to maximum Life".to_string(),
            mod_family: "IncreasedLife".to_string(),
            generation_type: "prefix".to_string(),
            source_type: "normal".to_string(),
        };
        let mut index = AffixTemplateIndex::default();
        index.by_base_slug.insert(
            "Body_Armours".to_string(),
            vec![regen.clone(), percent, flat.clone()],
        );
        let matched = match_affix_template(&index, "Body_Armours", "Life").expect("match");
        assert_eq!(matched.entry.template, flat.template);
    }

    #[test]
    fn life_shorthand_prefers_maximum_life_over_regeneration() {
        let regen = AffixTemplateEntry {
            template: "# Life Regeneration per second".to_string(),
            mod_family: "LifeRegeneration".to_string(),
            generation_type: "suffix".to_string(),
            source_type: "normal".to_string(),
        };
        let max_life = AffixTemplateEntry {
            template: "+# to maximum Life".to_string(),
            mod_family: "IncreasedLife".to_string(),
            generation_type: "prefix".to_string(),
            source_type: "normal".to_string(),
        };
        let mut index = AffixTemplateIndex::default();
        index
            .by_base_slug
            .insert("Body_Armours".to_string(), vec![regen, max_life]);
        let matched = match_affix_template(&index, "Body_Armours", "Life").expect("match");
        assert_eq!(matched.entry.template, "+# to maximum Life");
    }

    #[test]
    fn pick_best_affix_template_disambiguates_projectile_vs_attack() {
        let attack = AffixTemplateEntry {
            template: "+# to Level of all Attack Skills".to_string(),
            mod_family: "IncreaseSocketedGemLevel".to_string(),
            generation_type: "suffix".to_string(),
            source_type: "normal".to_string(),
        };
        let projectile = AffixTemplateEntry {
            template: "+# to Level of all Projectile Skills".to_string(),
            mod_family: "IncreaseSocketedGemLevel".to_string(),
            generation_type: "suffix".to_string(),
            source_type: "normal".to_string(),
        };
        let candidates = vec![&attack, &projectile];
        let picked = pick_best_affix_template_entry(&["+# Projectile Skills"], &candidates)
            .expect("projectile hint should win");
        assert_eq!(picked.template, projectile.template);

        let zh_attack = AffixTemplateEntry {
            template: "全部攻擊技能等級+#".to_string(),
            ..attack.clone()
        };
        let zh_projectile = AffixTemplateEntry {
            template: "全部投射物技能等級+#".to_string(),
            ..projectile.clone()
        };
        let zh_candidates = vec![&zh_attack, &zh_projectile];
        let zh_picked = pick_best_affix_template_entry(&["+# Projectile Skills"], &zh_candidates)
            .expect("mobalytics shorthand should map to zh projectile row");
        assert_eq!(zh_picked.template, zh_projectile.template);
    }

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

    #[test]
    fn affix_query_aliases_cover_common_mobalytics_shorthands() {
        assert!(affix_query_compact_aliases("attackspersecond").contains(&"increasedattackspeed".to_string()));
        assert!(affix_query_compact_aliases("ipd").contains(&"increasedphysicaldamage".to_string()));
        assert!(affix_query_compact_aliases("flatdmg").contains(&"addstophysicaldamage".to_string()));
        assert!(affix_query_compact_aliases("flatdamage").contains(&"addstoelementaldamage".to_string()));
    }

    #[test]
    fn flat_damage_prefers_normal_prefix_physical_template() {
        let mut index = AffixTemplateIndex::default();
        index.by_base_slug.insert(
            "Bows".to_string(),
            vec![
                AffixTemplateEntry {
                    template: "Adds # to # Elemental Damage".to_string(),
                    mod_family: "ElementalDamage".to_string(),
                    generation_type: "prefix".to_string(),
                    source_type: "normal".to_string(),
                },
                AffixTemplateEntry {
                    template: "Adds # to # Physical Damage".to_string(),
                    mod_family: "PhysicalDamage".to_string(),
                    generation_type: "prefix".to_string(),
                    source_type: "normal".to_string(),
                },
            ],
        );
        let matched = match_flat_damage_physical_template(&index, "Bows").expect("match");
        assert_eq!(matched.entry.template, "Adds # to # Physical Damage");
    }

    // P3-A tests
    #[test]
    fn resolve_category_slug_covers_common_types() {
        // Exact simplified / traditional Chinese
        assert_eq!(resolve_category_slug_from_hint("弓"), Some("Bows"));
        assert_eq!(resolve_category_slug_from_hint("法杖"), Some("Wands"));
        assert_eq!(resolve_category_slug_from_hint("权杖"), Some("Sceptres"));
        assert_eq!(resolve_category_slug_from_hint("權杖"), Some("Sceptres"));
        assert_eq!(resolve_category_slug_from_hint("头盔"), Some("Helmets"));
        assert_eq!(resolve_category_slug_from_hint("頭盔"), Some("Helmets"));
        assert_eq!(resolve_category_slug_from_hint("手套"), Some("Gloves"));
        assert_eq!(resolve_category_slug_from_hint("鞋"), Some("Boots"));
        assert_eq!(resolve_category_slug_from_hint("护靴"), Some("Boots"));
        assert_eq!(resolve_category_slug_from_hint("戒指"), Some("Rings"));
        assert_eq!(resolve_category_slug_from_hint("项链"), Some("Amulets"));
        assert_eq!(resolve_category_slug_from_hint("項鍊"), Some("Amulets"));
        assert_eq!(resolve_category_slug_from_hint("腰带"), Some("Belts"));
        assert_eq!(resolve_category_slug_from_hint("腰帶"), Some("Belts"));
        assert_eq!(
            resolve_category_slug_from_hint("身甲"),
            Some("Body_Armours")
        );
        assert_eq!(
            resolve_category_slug_from_hint("身体护甲"),
            Some("Body_Armours")
        );
        assert_eq!(resolve_category_slug_from_hint("箭袋"), Some("Quivers"));
        // English (case-insensitive)
        assert_eq!(resolve_category_slug_from_hint("Bow"), Some("Bows"));
        assert_eq!(resolve_category_slug_from_hint("Wands"), Some("Wands"));
        assert_eq!(
            resolve_category_slug_from_hint("Body Armour"),
            Some("Body_Armours")
        );
        assert_eq!(resolve_category_slug_from_hint("Helmets"), Some("Helmets"));
        assert_eq!(resolve_category_slug_from_hint("Gloves"), Some("Gloves"));
        assert_eq!(resolve_category_slug_from_hint("Boots"), Some("Boots"));
        assert_eq!(resolve_category_slug_from_hint("Rings"), Some("Rings"));
        assert_eq!(resolve_category_slug_from_hint("Amulets"), Some("Amulets"));
        assert_eq!(resolve_category_slug_from_hint("Belts"), Some("Belts"));
        // Unknown / empty
        assert_eq!(resolve_category_slug_from_hint("unknown"), None);
        assert_eq!(resolve_category_slug_from_hint(""), None);
        assert_eq!(resolve_category_slug_from_hint("   "), None);
    }

    /// Integration: requires `data/catalog.db` (run from repo root in CI/dev).
    #[test]
    #[ignore]
    fn affix_match_explain_mobalytics_shorthands() {
        crate::paths::init_data_dir().expect("data dir");
        let db = crate::storage::catalog_db();
        let conn = db.connection().expect("catalog db");
        let catalog = load_conversion_catalog(&conn, "en", "zh-TW").expect("catalog");
        for input in ["%IPD", "Flat Damage", "+# Projectile Skills"] {
            let matched = match_affix_template(&catalog.affix_templates, "Bows", input);
            eprintln!(
                "template_match({input:?}) => {:?}",
                matched
                    .as_ref()
                    .map(|m| { (&m.entry.template, &m.entry.mod_family, &m.status,) })
            );
        }
    }

    // P3-B tests
    #[test]
    fn parse_source_type_normalizes_all_variants() {
        // normal / empty
        assert_eq!(parse_source_type("normal"), Some("normal"));
        assert_eq!(parse_source_type(""), Some("normal"));
        assert_eq!(parse_source_type("  "), Some("normal"));
        assert_eq!(parse_source_type("基础"), Some("normal"));
        assert_eq!(parse_source_type("基礎"), Some("normal"));
        assert_eq!(parse_source_type("普通"), Some("normal"));
        assert_eq!(parse_source_type("一般"), Some("normal"));
        // essence
        assert_eq!(parse_source_type("essence"), Some("essence"));
        assert_eq!(parse_source_type("Essence"), Some("essence"));
        assert_eq!(parse_source_type("精髓"), Some("essence"));
        assert_eq!(parse_source_type("精华"), Some("essence"));
        assert_eq!(parse_source_type("精華"), Some("essence"));
        // perfect_essence
        assert_eq!(
            parse_source_type("perfect_essence"),
            Some("perfect_essence")
        );
        assert_eq!(
            parse_source_type("perfect essence"),
            Some("perfect_essence")
        );
        assert_eq!(parse_source_type("完美精髓"), Some("perfect_essence"));
        assert_eq!(parse_source_type("完美精华"), Some("perfect_essence"));
        assert_eq!(parse_source_type("完美精華"), Some("perfect_essence"));
        // unrecognised
        assert_eq!(parse_source_type("foo"), None);
        assert_eq!(parse_source_type("desecrated"), None);
    }
}
