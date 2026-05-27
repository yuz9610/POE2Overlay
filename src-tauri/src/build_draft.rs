use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::{json, Map, Value};

use crate::paths;

pub const DRAFT_SCHEMA_VERSION: &str = "draft-1";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportBuildStats {
    pub prompt_version: String,
    pub stage_count: u32,
    pub skill_link_count: u32,
    pub gear_count: u32,
    pub affix_count: u32,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportBuildResult {
    pub kind: String,
    pub file_name: String,
    pub saved_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stats: Option<ImportBuildStats>,
}

pub fn list_build_draft_files() -> Vec<String> {
    let Some(dir) = paths::build_drafts_dir() else {
        return Vec::new();
    };
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files: Vec<String> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
                return None;
            }
            path.file_name()?.to_str().map(ToString::to_string)
        })
        .collect();
    files.sort();
    files
}

pub fn load_build_draft(build_file: &str) -> Result<Value, String> {
    let normalized = build_file.trim();
    if normalized.is_empty() {
        return Err("build file name is required".to_string());
    }
    let path = paths::build_draft_file(normalized)
        .ok_or_else(|| format!("draft json not found: {build_file}"))?;
    let raw = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw).map_err(|error| error.to_string())
}

pub fn save_build_draft(build_file: &str, draft: &Value) -> Result<(), String> {
    let normalized = build_file.trim();
    if normalized.is_empty() {
        return Err("build file name is required".to_string());
    }
    let mut prepared = draft.clone();
    prepare_draft_document(&mut prepared)?;
    let path = paths::build_draft_file(normalized)
        .ok_or_else(|| format!("invalid draft file: {normalized}"))?;
    log::info!(
        target: "bd-rust-build",
        "save_build_draft file={normalized}"
    );
    write_pretty_json(&path, &prepared)
}

pub fn import_build_json(raw: &str) -> Result<ImportBuildResult, String> {
    import_build_json_inner(raw, None)
}

pub fn import_build_json_from_path(source_path: &Path) -> Result<ImportBuildResult, String> {
    let raw = fs::read_to_string(source_path)
        .map_err(|error| format!("failed to read {}: {error}", source_path.display()))?;
    import_build_json_inner(&raw, Some(source_path))
}

pub fn pick_and_import_build_json() -> Result<Option<ImportBuildResult>, String> {
    let Some(source_path) = crate::file_dialog::pick_json_file() else {
        return Ok(None);
    };
    Ok(Some(import_build_json_from_path(&source_path)?))
}

fn import_build_json_inner(
    raw: &str,
    source_path: Option<&Path>,
) -> Result<ImportBuildResult, String> {
    let trimmed = raw.trim().trim_start_matches('\u{feff}');
    let mut value: Value =
        serde_json::from_str(trimmed).map_err(|error| format!("invalid JSON: {error}"))?;

    match schema_version_kind(&value) {
        SchemaVersionKind::Draft => {
            prepare_draft_document(&mut value)?;
            let id = required_non_empty_string(&value, "id")?;
            let file_name = build_file_name_from_id(&id)?;
            paths::ensure_build_drafts_dir()?;
            let path = paths::build_draft_file(&file_name)
                .ok_or_else(|| format!("invalid draft path for id: {id}"))?;
            let stats = draft_import_stats(&value);
            log::info!(
                target: "bd-rust-build",
                "import_build_json draft id={id} file={file_name} promptVersion={} stages={} skillLinks={} gear={} affixes={} warnings={}",
                stats.prompt_version,
                stats.stage_count,
                stats.skill_link_count,
                stats.gear_count,
                stats.affix_count,
                stats.warnings.len()
            );
            for warning in &stats.warnings {
                log::warn!(target: "bd-rust-build", "import_build_json draft warning: {warning}");
            }
            write_pretty_json(&path, &value)?;
            maybe_remove_import_source(source_path, &path)?;
            Ok(build_import_result("draft", file_name, path, Some(stats)))
        }
        SchemaVersionKind::Published(version) => {
            let id = required_non_empty_string(&value, "id")?;
            let file_name = build_file_name_from_id(&id)?;
            let path = paths::build_file_path(&file_name)
                .ok_or_else(|| format!("invalid build path for id: {id}"))?;
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).map_err(|error| error.to_string())?;
            }
            log::info!(
                target: "bd-rust-build",
                "import_build_json published schemaVersion={version} file={file_name}"
            );
            write_pretty_json(&path, &value)?;
            Ok(build_import_result("published", file_name, path, None))
        }
        SchemaVersionKind::Unsupported => Err(
            "unsupported or missing schemaVersion (expected \"draft-1\" or \"1.0\")".to_string(),
        ),
    }
}

fn build_import_result(
    kind: &str,
    file_name: String,
    path: PathBuf,
    stats: Option<ImportBuildStats>,
) -> ImportBuildResult {
    ImportBuildResult {
        kind: kind.to_string(),
        file_name,
        saved_path: format!("data/build{}", path_display_suffix(&path)),
        stats,
    }
}

fn sanitize_draft_url_field(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if let Some(start) = trimmed.find("http://").or_else(|| trimmed.find("https://")) {
        let tail = &trimmed[start..];
        let end = tail
            .find(|c: char| c.is_whitespace() || matches!(c, ')' | ']' | '"' | '\'' | '<' | '>'))
            .unwrap_or(tail.len());
        const TRIM_URL_TAIL: &[char] = &[')', ']', '"', '\'', '.', ',', ';'];
        return tail[..end]
            .trim_end_matches(|c| TRIM_URL_TAIL.contains(&c))
            .to_string();
    }
    if let Some(caps) = regex_lite_markdown_link(trimmed) {
        return caps;
    }
    trimmed
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string()
}

fn regex_lite_markdown_link(text: &str) -> Option<String> {
    let open = text.find("](")?;
    let url_start = open + 2;
    let close = text[url_start..].find(')')?;
    Some(text[url_start..url_start + close].trim().to_string())
}

fn sanitize_draft_plain_text(value: &str) -> String {
    let mut text = value.trim().to_string();
    if text.is_empty() {
        return text;
    }
    if text.contains("%22") && text.contains("overview%22") {
        if let Some(idx) = text.rfind(") ") {
            text = text[idx + 2..].trim().to_string();
        }
    }
    if text.contains("](http") {
        let parts: Vec<&str> = text.split("](").collect();
        text = parts
            .iter()
            .flat_map(|part| part.split(')').next())
            .map(str::trim)
            .filter(|segment| !segment.is_empty() && !segment.starts_with("http"))
            .collect::<Vec<_>>()
            .join(" ");
    }
    while let Some(start) = text.find('[') {
        if let Some(end) = text[start..].find(']') {
            let inner = text[start + 1..start + end].to_string();
            text.replace_range(start..start + end + 1, &inner);
        } else {
            break;
        }
    }
    text.trim().to_string()
}

fn sanitize_draft_top_level(value: &mut Value) {
    let Some(obj) = value.as_object_mut() else {
        return;
    };
    if let Some(name) = obj.get("name").and_then(Value::as_str) {
        obj.insert(
            "name".to_string(),
            Value::String(sanitize_draft_plain_text(name)),
        );
    }
    if let Some(overview) = obj.get("overview").and_then(Value::as_str) {
        obj.insert(
            "overview".to_string(),
            Value::String(sanitize_draft_plain_text(overview)),
        );
    }
    if let Some(source) = obj.get_mut("source").and_then(Value::as_object_mut) {
        for key in ["site", "author"] {
            if let Some(text) = source.get(key).and_then(Value::as_str) {
                source.insert(
                    key.to_string(),
                    Value::String(sanitize_draft_plain_text(text)),
                );
            }
        }
        if let Some(url) = source.get("url").and_then(Value::as_str) {
            source.insert(
                "url".to_string(),
                Value::String(sanitize_draft_url_field(url)),
            );
        }
    }
}

fn collect_import_warnings(value: &Value) -> Vec<String> {
    let mut warnings = Vec::new();
    let overview = value
        .get("overview")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if overview.contains("%22") || overview.contains("](http") {
        warnings.push("overview may contain page metadata (sanitized on import)".to_string());
    }
    let url = value
        .get("source")
        .and_then(|v| v.get("url"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    if url.contains('[') || url.contains("%22") {
        warnings
            .push("source.url had markdown or encoding noise (sanitized on import)".to_string());
    }
    let mut skill_link_total = 0u32;
    let mut gear_total = 0u32;
    if let Some(stages) = value.get("stages").and_then(Value::as_array) {
        for stage in stages.iter() {
            skill_link_total += stage
                .get("skillLinks")
                .and_then(Value::as_array)
                .map(|a| a.len() as u32)
                .unwrap_or(0);
            if stage
                .get("gearSameAsPrevious")
                .and_then(Value::as_bool)
                .unwrap_or(false)
            {
                continue;
            }
            gear_total += stage
                .get("gear")
                .and_then(Value::as_array)
                .map(|a| a.len() as u32)
                .unwrap_or(0);
        }
    }
    if gear_total == 0 && skill_link_total > 0 {
        let url = value
            .get("source")
            .and_then(|v| v.get("url"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_lowercase();
        if url.contains("docs.qq.com") {
            warnings.push(
                "no gear rows: Tencent Docs is often login-gated; only skill text may be available"
                    .to_string(),
            );
        } else if url.contains("maxroll.gg") && url.contains("planner") {
            warnings.push(
                "no gear rows: Maxroll planner is client-rendered; paste a written guide or export"
                    .to_string(),
            );
        } else {
            warnings.push(
                "no gear rows in draft while skill links were captured; guide may omit equipment"
                    .to_string(),
            );
        }
    }

    if let Some(stages) = value.get("stages").and_then(Value::as_array) {
        for (stage_index, stage) in stages.iter().enumerate() {
            if stage
                .get("gearSameAsPrevious")
                .and_then(Value::as_bool)
                .unwrap_or(false)
            {
                continue;
            }
            if let Some(gear_items) = stage.get("gear").and_then(Value::as_array) {
                for (gear_index, item) in gear_items.iter().enumerate() {
                    let slot = item.get("slot").and_then(Value::as_str).unwrap_or_default();
                    let category = item
                        .get("category")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .trim();
                    if slot == "weapon" && category.is_empty() {
                        warnings.push(format!(
                            "stages[{stage_index}].gear[{gear_index}]: weapon missing category"
                        ));
                    }
                }
            }
        }
    }
    warnings
}

fn draft_import_stats(value: &Value) -> ImportBuildStats {
    let prompt_version = value
        .get("draft")
        .and_then(|v| v.get("promptVersion"))
        .and_then(Value::as_str)
        .unwrap_or("1")
        .to_string();
    let mut skill_link_count = 0u32;
    let mut gear_count = 0u32;
    let mut affix_count = 0u32;
    let stage_count = value
        .get("stages")
        .and_then(Value::as_array)
        .map(|stages| stages.len() as u32)
        .unwrap_or(0);
    if let Some(stages) = value.get("stages").and_then(Value::as_array) {
        for stage in stages {
            skill_link_count += stage
                .get("skillLinks")
                .and_then(Value::as_array)
                .map(|links| links.len() as u32)
                .unwrap_or(0);
            if stage
                .get("gearSameAsPrevious")
                .and_then(Value::as_bool)
                .unwrap_or(false)
            {
                continue;
            }
            if let Some(gear) = stage.get("gear").and_then(Value::as_array) {
                gear_count += gear.len() as u32;
                for item in gear {
                    affix_count += item
                        .get("affixes")
                        .and_then(Value::as_array)
                        .map(|a| a.len() as u32)
                        .unwrap_or(0);
                }
            }
        }
    }
    ImportBuildStats {
        prompt_version,
        stage_count,
        skill_link_count,
        gear_count,
        affix_count,
        warnings: collect_import_warnings(value),
    }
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

fn maybe_remove_import_source(
    source_path: Option<&Path>,
    target_path: &Path,
) -> Result<(), String> {
    let Some(source_path) = source_path else {
        return Ok(());
    };
    if paths_are_same_file(source_path, target_path) {
        return Ok(());
    }
    if let Some(drafts_dir) = paths::build_drafts_dir() {
        if source_path.starts_with(&drafts_dir) {
            return Ok(());
        }
    }
    fs::remove_file(source_path).map_err(|error| {
        format!(
            "saved to {} but failed to remove source {}: {error}",
            target_path.display(),
            source_path.display()
        )
    })?;
    log::info!(
        target: "bd-rust-build",
        "import moved {} -> {}",
        source_path.display(),
        target_path.display()
    );
    Ok(())
}

fn paths_are_same_file(left: &Path, right: &Path) -> bool {
    match (fs::canonicalize(left), fs::canonicalize(right)) {
        (Ok(left), Ok(right)) => left == right,
        _ => left == right,
    }
}

/// Strip legacy / unsupported draft-1 keys, then validate. Used on import, save, and conversion.
pub fn prepare_draft_document(value: &mut Value) -> Result<(), String> {
    normalize_draft_document(value)?;
    validate_draft_document(value)
}

fn normalize_draft_document(value: &mut Value) -> Result<(), String> {
    let obj = value
        .as_object_mut()
        .ok_or_else(|| "draft must be a JSON object".to_string())?;
    obj.insert(
        "schemaVersion".to_string(),
        Value::String(DRAFT_SCHEMA_VERSION.to_string()),
    );

    ensure_string_field(obj, "id", "");
    ensure_string_field(obj, "name", "");
    ensure_string_field(obj, "gameVersion", "");
    ensure_string_field(obj, "language", "zh-TW");
    ensure_string_field(obj, "overview", "");
    ensure_array_field(obj, "tags");
    obj.remove("extraHints");

    let source = ensure_object_field(obj, "source");
    for key in ["site", "author", "url", "updatedAt"] {
        ensure_string_field(source, key, "");
    }

    let character = ensure_object_field(obj, "character");
    ensure_string_array_field(character, "classes");
    ensure_string_array_field(character, "ascendancies");

    let draft = ensure_object_field(obj, "draft");
    ensure_string_field(draft, "createdAt", "");
    ensure_string_field(draft, "promptVersion", "1");
    ensure_string_field(draft, "status", "raw");
    ensure_string_field(draft, "notes", "");

    let stages = obj
        .get_mut("stages")
        .and_then(Value::as_array_mut)
        .ok_or_else(|| "stages must be an array".to_string())?;
    for stage in stages {
        normalize_draft_stage(stage)?;
    }

    sanitize_draft_top_level(value);
    Ok(())
}

fn normalize_draft_stage(stage: &mut Value) -> Result<(), String> {
    let stage_obj = stage
        .as_object_mut()
        .ok_or_else(|| "stage must be an object".to_string())?;
    ensure_string_field(stage_obj, "id", "");
    ensure_string_field(stage_obj, "label", "");
    if !stage_obj.contains_key("levelRange") {
        stage_obj.insert("levelRange".to_string(), json!([1, 1]));
    }
    ensure_string_array_field(stage_obj, "mainSkills");
    ensure_string_array_field(stage_obj, "notes");
    stage_obj.remove("passives");
    stage_obj.remove("transition");
    if !stage_obj.contains_key("gear") {
        stage_obj.insert("gear".to_string(), json!([]));
    }

    let skill_links = stage_obj
        .entry("skillLinks".to_string())
        .or_insert_with(|| Value::Array(Vec::new()));
    let Some(links) = skill_links.as_array_mut() else {
        *skill_links = Value::Array(Vec::new());
        return Ok(());
    };
    for link in links.iter_mut() {
        if link.is_string() {
            let text = link.as_str().unwrap_or_default().to_string();
            *link = json!({ "text": text });
        }
    }

    if let Some(gear_items) = stage_obj.get_mut("gear").and_then(Value::as_array_mut) {
        for gear in gear_items {
            let Some(gear_obj) = gear.as_object_mut() else {
                continue;
            };
            if let Some(affixes) = gear_obj.get_mut("affixes").and_then(Value::as_array_mut) {
                for affix in affixes {
                    if let Some(affix_obj) = affix.as_object_mut() {
                        affix_obj.remove("note");
                        affix_obj.remove("source");
                    }
                }
            }
        }
    }

    Ok(())
}

fn ensure_object_field<'a>(
    parent: &'a mut Map<String, Value>,
    key: &str,
) -> &'a mut Map<String, Value> {
    if !parent.get(key).is_some_and(Value::is_object) {
        parent.insert(key.to_string(), Value::Object(Map::new()));
    }
    parent
        .get_mut(key)
        .and_then(Value::as_object_mut)
        .expect("object field")
}

fn ensure_string_field(obj: &mut Map<String, Value>, key: &str, default: &str) {
    match obj.get(key) {
        Some(Value::String(_)) => {}
        _ => {
            obj.insert(key.to_string(), Value::String(default.to_string()));
        }
    }
}

fn ensure_array_field(obj: &mut Map<String, Value>, key: &str) {
    if !obj.get(key).is_some_and(Value::is_array) {
        obj.insert(key.to_string(), Value::Array(Vec::new()));
    }
}

fn ensure_string_array_field(obj: &mut Map<String, Value>, key: &str) {
    if !obj.get(key).is_some_and(Value::is_array) {
        obj.insert(key.to_string(), Value::Array(Vec::new()));
    }
}

#[derive(Debug)]
enum SchemaVersionKind {
    Draft,
    Published(String),
    Unsupported,
}

fn schema_version_kind(value: &Value) -> SchemaVersionKind {
    let Some(schema) = value.get("schemaVersion") else {
        return SchemaVersionKind::Unsupported;
    };
    if let Some(text) = schema.as_str() {
        if text == DRAFT_SCHEMA_VERSION {
            return SchemaVersionKind::Draft;
        }
        if text == crate::build_data::SUPPORTED_BUILD_SCHEMA_VERSION {
            return SchemaVersionKind::Published(text.to_string());
        }
    }
    SchemaVersionKind::Unsupported
}

pub fn validate_draft_document(value: &Value) -> Result<(), String> {
    let label = value.get("id").and_then(Value::as_str).unwrap_or("draft");

    if value.get("schemaVersion").and_then(Value::as_str) != Some(DRAFT_SCHEMA_VERSION) {
        return Err(format!(
            "{label}: schemaVersion must be \"{DRAFT_SCHEMA_VERSION}\""
        ));
    }

    assert_string_field(value, "id", label, false)?;
    assert_string_field(value, "name", label, false)?;
    assert_string_field(value, "gameVersion", label, true)?;
    assert_string_field(value, "language", label, false)?;
    let language = value
        .get("language")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !matches!(language, "zh-CN" | "zh-TW" | "en" | "mixed") {
        return Err(format!(
            "{label}: language must be zh-CN, zh-TW, en, or mixed"
        ));
    }

    let source = value
        .get("source")
        .and_then(Value::as_object)
        .ok_or_else(|| format!("{label}: \"source\" must be an object"))?;
    for key in ["site", "author", "url", "updatedAt"] {
        assert_string_field(source, key, label, true)?;
    }

    let character = value
        .get("character")
        .and_then(Value::as_object)
        .ok_or_else(|| format!("{label}: \"character\" must be an object"))?;
    assert_string_array(character.get("classes"), label, "character.classes")?;
    assert_string_array(
        character.get("ascendancies"),
        label,
        "character.ascendancies",
    )?;

    if !value.get("tags").is_some_and(Value::is_array) {
        return Err(format!("{label}: \"tags\" must be an array"));
    }
    assert_string_field(value, "overview", label, true)?;

    let draft = value
        .get("draft")
        .and_then(Value::as_object)
        .ok_or_else(|| format!("{label}: \"draft\" must be an object"))?;
    assert_string_field(draft, "createdAt", label, false)?;
    assert_string_field(draft, "promptVersion", label, false)?;
    assert_string_field(draft, "status", label, false)?;
    assert_string_field(draft, "notes", label, true)?;

    let stages = value
        .get("stages")
        .and_then(Value::as_array)
        .ok_or_else(|| format!("{label}: \"stages\" must be an array"))?;
    if stages.is_empty() {
        return Err(format!("{label}: \"stages\" must not be empty"));
    }
    for (index, stage) in stages.iter().enumerate() {
        validate_draft_stage(stage, label, index)?;
    }

    if value.get("extraHints").is_some() {
        return Err(format!(
            "{label}: \"extraHints\" is not part of draft-1 (add after converting to 1.0)"
        ));
    }

    Ok(())
}

fn validate_draft_stage(stage: &Value, file_label: &str, stage_index: usize) -> Result<(), String> {
    let label = format!("{file_label} stage[{stage_index}]");
    let stage_obj = stage
        .as_object()
        .ok_or_else(|| format!("{label}: must be an object"))?;

    assert_string_field(stage_obj, "id", &label, false)?;
    assert_string_field(stage_obj, "label", &label, false)?;

    let level_range = stage_obj
        .get("levelRange")
        .and_then(Value::as_array)
        .ok_or_else(|| format!("{label}: \"levelRange\" must be [min, max]"))?;
    if level_range.len() != 2 {
        return Err(format!("{label}: \"levelRange\" must be [min, max]"));
    }

    let skill_links = stage_obj
        .get("skillLinks")
        .and_then(Value::as_array)
        .ok_or_else(|| format!("{label}: \"skillLinks\" must be an array"))?;
    for (link_index, link) in skill_links.iter().enumerate() {
        let link_obj = link
            .as_object()
            .ok_or_else(|| format!("{label} skillLinks[{link_index}] must be an object"))?;
        assert_string_field(link_obj, "text", &label, false)?;
        if let Some(weapon_set) = link_obj.get("weaponSet") {
            let weapon_set = weapon_set
                .as_str()
                .ok_or_else(|| format!("{label} skillLinks[{link_index}]: invalid weaponSet"))?;
            if weapon_set != "set1" && weapon_set != "set2" {
                return Err(format!(
                    "{label} skillLinks[{link_index}]: invalid weaponSet"
                ));
            }
        }
    }

    assert_string_array(stage_obj.get("mainSkills"), &label, "mainSkills")?;

    let gear = stage_obj
        .get("gear")
        .and_then(Value::as_array)
        .ok_or_else(|| format!("{label}: \"gear\" must be an array"))?;
    if stage_obj
        .get("gearSameAsPrevious")
        .and_then(Value::as_bool)
        .unwrap_or(false)
        && !gear.is_empty()
    {
        return Err(format!("{label}: gearSameAsPrevious requires gear: []"));
    }

    if !stage_obj.contains_key("notes") {
        return Err(format!("{label}: missing \"notes\""));
    }
    assert_string_array(stage_obj.get("notes"), &label, "notes")?;

    if let Some(passives) = stage_obj.get("passives") {
        let Some(items) = passives.as_array() else {
            return Err(format!("{label}: \"passives\" must be an array"));
        };
        if !items.is_empty() {
            return Err(format!(
                "{label}: \"passives\" must be [] when present (not supported in draft-1)"
            ));
        }
    }

    Ok(())
}

fn assert_string_field(
    value: &impl serde::Serialize,
    key: &str,
    label: &str,
    allow_empty: bool,
) -> Result<(), String> {
    let obj = serde_json::to_value(value)
        .ok()
        .and_then(|v| v.as_object().cloned())
        .ok_or_else(|| format!("{label}: invalid object"))?;
    let Some(field) = obj.get(key) else {
        return Err(format!("{label}: missing \"{key}\""));
    };
    let Some(text) = field.as_str() else {
        return Err(format!("{label}: \"{key}\" must be a string"));
    };
    if !allow_empty && text.trim().is_empty() {
        return Err(format!("{label}: \"{key}\" must not be empty"));
    }
    Ok(())
}

fn assert_string_array(value: Option<&Value>, label: &str, field_name: &str) -> Result<(), String> {
    let Some(array) = value.and_then(Value::as_array) else {
        return Err(format!("{label}: \"{field_name}\" must be an array"));
    };
    for entry in array {
        if !entry.is_string() {
            return Err(format!("{label}: \"{field_name}\" entries must be strings"));
        }
    }
    Ok(())
}

fn required_non_empty_string(value: &Value, key: &str) -> Result<String, String> {
    let text = value
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .ok_or_else(|| format!("missing or empty \"{key}\""))?;
    Ok(text.to_string())
}

fn build_file_name_from_id(id: &str) -> Result<String, String> {
    if id.contains('/') || id.contains('\\') || id.contains("..") {
        return Err(format!("invalid id for file name: {id}"));
    }
    Ok(format!("{id}.json"))
}

fn write_pretty_json(path: &std::path::Path, value: &Value) -> Result<(), String> {
    let raw = format!(
        "{}\n",
        serde_json::to_string_pretty(value).map_err(|error| error.to_string())?
    );
    fs::write(path, raw.as_bytes()).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn schema_version_kind_detects_draft_and_published() {
        assert!(matches!(
            schema_version_kind(&json!({"schemaVersion":"draft-1"})),
            SchemaVersionKind::Draft
        ));
        match schema_version_kind(&json!({"schemaVersion":"1.0"})) {
            SchemaVersionKind::Published(v) => assert_eq!(v, "1.0"),
            other => panic!("expected Published(\"1.0\"), got {other:?}"),
        }
    }

    #[test]
    fn sanitize_draft_url_strips_markdown_and_brackets() {
        assert_eq!(
            sanitize_draft_url_field("[https://mobalytics.gg/poe-2/builds/example"),
            "https://mobalytics.gg/poe-2/builds/example"
        );
        assert_eq!(
            sanitize_draft_url_field("[guide](https://maxroll.gg/poe2/planner/cm6v00cr)"),
            "https://maxroll.gg/poe2/planner/cm6v00cr"
        );
    }

    #[test]
    fn sanitize_draft_plain_text_strips_encoded_overview_noise() {
        let polluted = "Campaign-focused](https://example.com%22,%22overview%22:%22x) Twister Huntress levelling.";
        let cleaned = sanitize_draft_plain_text(polluted);
        assert!(cleaned.contains("Twister Huntress levelling"));
        assert!(!cleaned.contains("%22"));
    }

    #[test]
    fn prepare_draft_document_strips_legacy_import_fields() {
        let mut value = json!({
            "schemaVersion": "draft-1",
            "id": "legacy-draft",
            "name": "Legacy",
            "gameVersion": "0.5",
            "language": "zh-CN",
            "source": { "site": "", "author": "", "url": "", "updatedAt": "" },
            "character": { "classes": ["游侠"], "ascendancies": [] },
            "tags": [],
            "overview": "test",
            "draft": {
                "createdAt": "2026-05-27",
                "promptVersion": "1",
                "status": "raw",
                "notes": ""
            },
            "extraHints": [{ "areaRef": "old-hint", "hint": "x" }],
            "stages": [{
                "id": "s1",
                "label": "Act 1",
                "levelRange": [1, 14],
                "skillLinks": [{ "text": "旋风斩 - 怒火" }],
                "mainSkills": ["旋风斩"],
                "gear": [{
                    "id": "w1",
                    "slot": "weapon",
                    "label": "矛",
                    "bases": [],
                    "affixes": [
                        { "label": "攻击速度", "note": "前缀", "source": "normal", "upgradeTarget": true }
                    ]
                }],
                "notes": [],
                "passives": [],
                "transition": { "label": "next" }
            }]
        });

        prepare_draft_document(&mut value).expect("legacy draft should import after normalize");

        assert!(value.get("extraHints").is_none());
        let stage = &value["stages"][0];
        assert!(stage.get("transition").is_none());
        assert!(stage.get("passives").is_none());
        let affix = &stage["gear"][0]["affixes"][0];
        assert_eq!(affix["label"], "攻击速度");
        assert!(affix.get("note").is_none());
        assert!(affix.get("source").is_none());
        assert_eq!(affix["upgradeTarget"], true);
    }

    #[test]
    fn validate_draft_document_rejects_extra_hints_without_normalize() {
        let value = json!({
            "schemaVersion": "draft-1",
            "id": "x",
            "name": "X",
            "gameVersion": "",
            "language": "en",
            "source": { "site": "", "author": "", "url": "", "updatedAt": "" },
            "character": { "classes": [], "ascendancies": [] },
            "tags": [],
            "overview": "",
            "draft": {
                "createdAt": "2026-05-27",
                "promptVersion": "1",
                "status": "raw",
                "notes": ""
            },
            "extraHints": [],
            "stages": [{
                "id": "s1",
                "label": "S1",
                "levelRange": [1, 2],
                "skillLinks": [{ "text": "A - B" }],
                "mainSkills": ["A"],
                "gear": [],
                "notes": []
            }]
        });
        assert!(validate_draft_document(&value).is_err());
    }

    #[test]
    fn schema_version_kind_rejects_legacy_numeric_versions() {
        assert!(matches!(
            schema_version_kind(&json!({"schemaVersion":2})),
            SchemaVersionKind::Unsupported
        ));
        assert!(matches!(
            schema_version_kind(&json!({"schemaVersion":3})),
            SchemaVersionKind::Unsupported
        ));
        assert!(matches!(
            schema_version_kind(&json!({"schemaVersion":"2"})),
            SchemaVersionKind::Unsupported
        ));
    }
}
