//! Shared modifier-domain queries over `catalog.db`.
//!
//! **This is the single read entry point both BD Manager and Catalog Dev use
//! to consume the `modifiers` table.** Catalog.db itself is still authored
//! entirely by Catalog Dev's import pipeline (`import_catalog.rs`); this
//! module is read-only and never touches schema.
//!
//! Public surface:
//! * [`ModifierRow`] — typed row with locale-resolved labels and normalized
//!   `generation_type_id`.
//! * [`read_modifier_rows`] — load all rows from the `modifiers` table.
//! * [`templatize_mod_text`] — collapse numeric ranges in `mod_text` to `#`.
//! * [`normalize_generation_type_id`] — map poe2db's numeric `"1"` / `"2"`
//!   to stable English `"prefix"` / `"suffix"`.
//! * [`base_category_slug`] / [`extract_attribute_code`] /
//!   [`attribute_code_rank`] — slug decomposition helpers used by BD Manager
//!   to merge attribute-variant categories (e.g. `Gloves_str_dex`) back to a
//!   base category (`Gloves`) while preserving attribute provenance.

use rusqlite::{params, Connection, OptionalExtension};

use crate::storage::error::StorageError;

/// One row of the `modifiers` table with locale-resolved string fields and
/// normalized `generation_type_id`. Consumers downstream (`bd_catalog`,
/// `catalog_dev_browse`) build their domain views on top of these rows;
/// neither should re-query the SQLite `modifiers` table directly.
///
/// `bd_catalog` currently reads only `category_slug`, `source_type`,
/// `generation_type_id`, `mod_families`, `mod_text` and `name`. The remaining
/// fields (`group_name`, `category`, `tier`, `tier_number`,
/// `requirement_level`, `tags`, `spawn_no`, `source`, `source_title`,
/// `generation_type`) are populated for the planned `catalog_dev_browse`
/// migration so the SQL there can move off raw `Connection::prepare` queries
/// without redesigning the bucket-loader. `#[allow(dead_code)]` lives here
/// rather than per-field to keep the row type's contract obvious.
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct ModifierRow {
    /// Raw category slug from import; may carry an attribute suffix
    /// (`Gloves_str_dex`). Use [`base_category_slug`] / [`extract_attribute_code`]
    /// to decompose when needed.
    pub category_slug: String,
    /// Locale-resolved group name (`group_name` in DB).
    pub group_name: String,
    /// Locale-resolved category label.
    pub category: String,
    /// Raw source-type token (`normal` / `essence` / `perfect_essence` /
    /// `desecrated`).
    pub source_type: String,
    pub source_title: String,
    /// **Normalized** to `"prefix"` / `"suffix"` (or the raw DB value when
    /// it is neither `"1"` nor `"2"`). See [`normalize_generation_type_id`].
    pub generation_type_id: String,
    /// Locale-resolved generation type label (`前綴` / `後綴` / ...).
    pub generation_type: String,
    pub tier: String,
    pub tier_number: i64,
    pub requirement_level: i64,
    /// Locale-resolved name (used as fallback for `mod_text` when empty).
    pub name: String,
    /// Locale-resolved mod_text (the rolling string with `(N-N)` ranges).
    pub mod_text: String,
    pub tags: String,
    pub mod_families: String,
    pub spawn_no: String,
    pub source: String,
}

/// Load every row in the `modifiers` table, resolving locale-aware text fields
/// against `catalog_localized_text` and normalizing `generation_type_id`. The
/// caller passes the connection directly so that Catalog Dev (which talks to
/// runtime or candidate DBs) and BD Manager (which talks to the shared runtime
/// DB) share one implementation.
pub fn read_modifier_rows(
    conn: &Connection,
    locale: &str,
) -> Result<Vec<ModifierRow>, StorageError> {
    let mut stmt = conn.prepare(
        "SELECT group_name, category, category_slug, source_type, source_title,
                generation_type_id, generation_type, tier, tier_number, requirement_level,
                name, mod_text, tags, mod_families, spawn_no, source
         FROM modifiers ORDER BY id",
    )?;
    let mut rows = stmt.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let group_name_raw: String = row.get(0)?;
        let category_raw: String = row.get(1)?;
        let category_slug: String = row.get(2)?;
        let source_type: String = row.get(3)?;
        let source_title: String = row.get(4)?;
        let generation_type_id_raw: String = row.get(5)?;
        let generation_type_loc_raw: String = row.get(6)?;
        let tier: String = row.get(7)?;
        let tier_number: i64 = row.get(8)?;
        let requirement_level: i64 = row.get(9)?;
        let name_raw: String = row.get(10)?;
        let mod_text_raw: String = row.get(11)?;
        let tags: String = row.get(12)?;
        let mod_families: String = row.get(13)?;
        let spawn_no: String = row.get(14)?;
        let source: String = row.get(15)?;

        let record_key = modifier_record_key(
            &category_slug,
            &mod_families,
            tier_number,
            &generation_type_id_raw,
        );

        let group_name =
            localized_modifier_field(conn, &record_key, "group", locale, &group_name_raw)?;
        let category =
            localized_modifier_field(conn, &record_key, "category", locale, &category_raw)?;
        let name = localized_modifier_field(conn, &record_key, "name", locale, &name_raw)?;
        let mod_text =
            localized_modifier_field(conn, &record_key, "mod_text", locale, &mod_text_raw)?;
        let generation_type = localized_modifier_field(
            conn,
            &record_key,
            "generation_type",
            locale,
            &generation_type_loc_raw,
        )?;
        let generation_type_id =
            normalize_generation_type_id(&generation_type_id_raw, &generation_type_loc_raw);

        out.push(ModifierRow {
            category_slug,
            group_name,
            category,
            source_type,
            source_title,
            generation_type_id,
            generation_type,
            tier,
            tier_number,
            requirement_level,
            name,
            mod_text,
            tags,
            mod_families,
            spawn_no,
            source,
        });
    }
    Ok(out)
}

/// 4-part record key shared by `import_catalog.rs::modifier_record_key`. The
/// `category_slug` must come first so the detail loader can split it back
/// out (`mod_families` may contain underscores which would otherwise be
/// ambiguous).
fn modifier_record_key(
    category_slug: &str,
    mod_families: &str,
    tier_number: i64,
    generation_type_id: &str,
) -> String {
    format!("{category_slug}|{mod_families}|{tier_number}|{generation_type_id}")
}

/// Look up a localized value from `catalog_localized_text` for the
/// `modifiers` resource. Fallback chain is `[locale, "zh-TW", "zh-CN", "en"]`;
/// `fallback` is returned when no row matches.
fn localized_modifier_field(
    conn: &Connection,
    record_key: &str,
    field: &str,
    locale: &str,
    fallback: &str,
) -> Result<String, StorageError> {
    for candidate in [locale, "zh-TW", "zh-CN", "en"] {
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM catalog_localized_text
                 WHERE resource = 'modifiers' AND record_key = ?1 AND field = ?2 AND locale = ?3",
                params![record_key, field, candidate],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(text) = value {
            if !text.is_empty() {
                return Ok(text);
            }
        }
    }
    Ok(fallback.to_string())
}

/// Collapse every numeric range `(N-N)` and bare number into `#` so different
/// tiers of the same poe2db modifier converge to a single "詞綴 template".
///
/// Examples (zh-TW):
/// * `"+(150-164) 最大魔力"` → `"+# 最大魔力"`
/// * `"獲得相當於傷害 (28-30)% 的額外火焰傷害"` → `"獲得相當於傷害 #% 的額外火焰傷害"`
/// * `"(105-119)% 法術傷害提高"` → `"#% 法術傷害提高"`
///
/// The scanner is regex-free to avoid pulling in `regex` just for this hot-
/// path read. Inside a `(...)` block we accept digits, `.`, `-`, en/em dash,
/// whitespace and `%`/`,` — anything else aborts the range match and the `(`
/// is kept literal. Idempotent: `#` is not a digit so a second pass is a
/// no-op.
///
/// Compact key for cross-locale template overlap (mirrors TS `affixTemplateCompactKey`).
pub fn affix_template_compact_key(text: &str) -> String {
    text.trim()
        .to_lowercase()
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || ('\u{4e00}'..='\u{9fff}').contains(ch))
        .collect()
}

/// Score how well a saved build template matches a catalog `mod_text` / template bucket.
pub fn affix_template_overlap_score(left: &str, right: &str) -> usize {
    let left = affix_template_compact_key(left);
    let right = affix_template_compact_key(right);
    if left.len() < 4 || right.len() < 4 {
        return 0;
    }
    if left.contains(&right) || right.contains(&left) {
        return left.len().min(right.len());
    }
    0
}

/// Whether an English build `template` and a localized catalog template bucket
/// describe the same affix (when compact-key overlap is zero).
pub fn cross_locale_template_match(
    saved_template: &str,
    catalog_bucket: &str,
    mod_family: Option<&str>,
) -> bool {
    if affix_template_overlap_score(saved_template, catalog_bucket) > 0 {
        return true;
    }
    let saved = affix_template_compact_key(saved_template);
    let bucket = affix_template_compact_key(catalog_bucket);
    if saved.is_empty() || bucket.is_empty() {
        return false;
    }

    let family = mod_family.unwrap_or("");
    if family == "IncreasedLife" || saved.contains("life") || saved.contains("maximumlife") {
        return bucket.contains("最大生命")
            || bucket.contains("maximumlife")
            || bucket.contains("maxlife")
            || (bucket.contains("生命") && !bucket.contains("能量"));
    }
    if family == "MovementVelocity" || saved.contains("movementspeed") {
        return bucket.contains("移動速度")
            || bucket.contains("移动速度")
            || bucket.contains("movementspeed");
    }
    if family == "PhysicalDamage" || saved.contains("physicaldamage") {
        return bucket.contains("物理傷害")
            || bucket.contains("物理伤害")
            || bucket.contains("physicaldamage")
            || (bucket.contains("附加") && bucket.contains("物理"));
    }
    if family == "IncreasedAttackSpeed"
        || family == "LocalIncreasedAttackSpeed"
        || saved.contains("attackspeed")
    {
        return bucket.contains("攻擊速度")
            || bucket.contains("攻击速度")
            || bucket.contains("attackspeed");
    }
    if family == "IncreaseSocketedGemLevel"
        || family == "GemLevelProjectile"
        || saved.contains("projectile")
        || saved.contains("socketed")
    {
        return bucket.contains("投射物")
            || bucket.contains("projectile")
            || bucket.contains("技能等级")
            || bucket.contains("技能等級");
    }
    false
}

pub fn templatize_mod_text(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c == '(' {
            let mut j = i + 1;
            let mut saw_digit = false;
            let mut ok = true;
            while j < chars.len() && chars[j] != ')' {
                let cj = chars[j];
                if cj.is_ascii_digit() {
                    saw_digit = true;
                } else if cj == '.'
                    || cj == '-'
                    || cj == '\u{2013}' // EN DASH
                    || cj == '\u{2014}' // EM DASH
                    || cj.is_whitespace()
                    || cj == ','
                {
                    // allowed range glue characters
                } else {
                    ok = false;
                    break;
                }
                j += 1;
            }
            if ok && j < chars.len() && chars[j] == ')' && saw_digit {
                out.push('#');
                i = j + 1;
                continue;
            }
        }
        if c.is_ascii_digit() {
            while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                i += 1;
            }
            out.push('#');
            continue;
        }
        out.push(c);
        i += 1;
    }
    out
}

/// Normalize the poe2db `generation_type_id` column into the stable English
/// tokens (`"prefix"` / `"suffix"`) that BD Manager's frontend filter and
/// `BuildGearAffix.generationType` both expect.
///
/// The catalog import pipeline writes raw poe2db numeric encoding (`"1"` =
/// prefix, `"2"` = suffix) into `modifiers.generation_type_id`. Before this
/// normalization, BD Manager's affix picker showed "此分類尚無 catalog 詞綴"
/// for every gear slot — the 9335 modifier rows all carried
/// `generation_type_id ∈ {"1", "2"}` and the frontend's
/// `flatAffixPickerOptions` strips rows whose `generationType` is not
/// literally `"prefix"` or `"suffix"`.
///
/// Behaviour:
/// * `"1"` → `"prefix"` and `"2"` → `"suffix"` (poe2db convention)
/// * empty `id` → falls back to the localized `generation_type` column
///   (legacy fixtures / older snapshots used to put English values there)
/// * any other id (e.g. already `"prefix"` / `"suffix"` from older snapshots
///   or hand-written test fixtures) is returned trimmed and unchanged so
///   existing tests keep working
pub fn normalize_generation_type_id(raw_id: &str, raw_localized: &str) -> String {
    let trimmed_id = raw_id.trim();
    match trimmed_id {
        "1" => "prefix".to_string(),
        "2" => "suffix".to_string(),
        "" => raw_localized.trim().to_string(),
        other => other.to_string(),
    }
}

/// Strip attribute suffixes from a modifier `category_slug` so that
/// `Body_Armours_str_dex` → `Body_Armours`, `Boots_int` → `Boots`, etc.
/// Slugs without such suffixes (e.g. `Bows`, `Bucklers`) are returned as-is.
pub fn base_category_slug(category_slug: &str) -> &str {
    const ATTR_SUFFIXES: &[&str] = &[
        "_str_dex_int",
        "_str_dex",
        "_str_int",
        "_dex_int",
        "_str",
        "_dex",
        "_int",
    ];
    for suffix in ATTR_SUFFIXES {
        if let Some(base) = category_slug.strip_suffix(suffix) {
            return base;
        }
    }
    category_slug
}

/// Extract the attribute code from a category slug.
/// `Gloves_str_dex` → `"str_dex"`, `Bows` → `""` (no attribute requirement).
pub fn extract_attribute_code(category_slug: &str) -> &str {
    const ATTR_SUFFIXES: &[&str] = &[
        "_str_dex_int",
        "_str_dex",
        "_str_int",
        "_dex_int",
        "_str",
        "_dex",
        "_int",
    ];
    for suffix in ATTR_SUFFIXES {
        if category_slug.ends_with(suffix) {
            return &suffix[1..]; // strip leading underscore
        }
    }
    ""
}

/// Stable rank for an attribute code; used to sort the attribute_codes list
/// surfaced on `GearAffixOption` so BD Manager's picker label renders e.g.
/// `[力, 力敏, 力智]` in the canonical poe2db str < dex < int order.
///
/// Order: pure singles first (str, dex, int), then pairs in canonical order
/// (str_dex, str_int, dex_int), then the tri-hybrid, with the empty (no
/// requirement) slot sorted before everything else. Anything unrecognised
/// sorts last so the function stays total.
pub fn attribute_code_rank(code: &str) -> u8 {
    match code {
        "" => 0,
        "str" => 1,
        "dex" => 2,
        "int" => 3,
        "str_dex" => 4,
        "str_int" => 5,
        "dex_int" => 6,
        "str_dex_int" => 7,
        _ => u8::MAX,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_maps_numeric_to_english() {
        assert_eq!(normalize_generation_type_id("1", "前綴"), "prefix");
        assert_eq!(normalize_generation_type_id("2", "後綴"), "suffix");
    }

    #[test]
    fn normalize_passes_english_through_unchanged() {
        assert_eq!(normalize_generation_type_id("prefix", ""), "prefix");
        assert_eq!(normalize_generation_type_id("suffix", ""), "suffix");
    }

    #[test]
    fn normalize_falls_back_to_localized_when_id_empty() {
        assert_eq!(normalize_generation_type_id("", "前綴"), "前綴");
        assert_eq!(normalize_generation_type_id("", ""), "");
    }

    #[test]
    fn normalize_trims_whitespace_and_passes_unknown() {
        assert_eq!(normalize_generation_type_id("  3  ", ""), "3");
    }

    #[test]
    fn base_category_slug_strips_attribute_suffix() {
        assert_eq!(base_category_slug("Body_Armours_str_dex"), "Body_Armours");
        assert_eq!(base_category_slug("Gloves_str"), "Gloves");
        assert_eq!(base_category_slug("Boots_int"), "Boots");
        assert_eq!(
            base_category_slug("Body_Armours_str_dex_int"),
            "Body_Armours"
        );
    }

    #[test]
    fn base_category_slug_passes_through_unsuffixed() {
        assert_eq!(base_category_slug("Bows"), "Bows");
        assert_eq!(base_category_slug("Bucklers"), "Bucklers");
        assert_eq!(base_category_slug("Rings"), "Rings");
    }

    #[test]
    fn extract_attribute_code_returns_suffix() {
        assert_eq!(extract_attribute_code("Gloves_str_dex"), "str_dex");
        assert_eq!(
            extract_attribute_code("Body_Armours_str_dex_int"),
            "str_dex_int"
        );
        assert_eq!(extract_attribute_code("Boots_int"), "int");
        assert_eq!(extract_attribute_code("Gloves_dex"), "dex");
    }

    #[test]
    fn extract_attribute_code_empty_for_unsuffixed_slugs() {
        assert_eq!(extract_attribute_code("Bows"), "");
        assert_eq!(extract_attribute_code("Bucklers"), "");
        assert_eq!(extract_attribute_code("Rings"), "");
    }

    #[test]
    fn attribute_code_rank_orders_singles_before_pairs_before_triple() {
        // Canonical sort: empty < str < dex < int < str_dex < str_int <
        // dex_int < str_dex_int. Lets the picker render
        // `+# 力量` exists on {str, str_dex, str_int} → `[力, 力敏, 力智]`,
        // i.e. pure-str first then composite codes containing str.
        let mut codes = vec![
            "dex_int",
            "str_dex",
            "str",
            "int",
            "",
            "str_dex_int",
            "dex",
            "str_int",
        ];
        codes.sort_by_key(|c| attribute_code_rank(c));
        assert_eq!(
            codes,
            vec![
                "",
                "str",
                "dex",
                "int",
                "str_dex",
                "str_int",
                "dex_int",
                "str_dex_int"
            ]
        );
    }

    #[test]
    fn attribute_code_rank_unknown_sorts_last() {
        assert!(attribute_code_rank("dex_str") > attribute_code_rank("str_dex_int"));
    }

    #[test]
    fn templatize_collapses_zh_tw_ranges_to_hash() {
        // Real samples copied from `catalog.db` mod_text column (zh-TW).
        // Both the `+(150-164)` style and the bare `(28-30)%` style must
        // collapse to a single `#` so different tiers converge.
        assert_eq!(templatize_mod_text("+(150-164) 最大魔力"), "+# 最大魔力");
        assert_eq!(
            templatize_mod_text("獲得相當於傷害 (28-30)% 的額外火焰傷害"),
            "獲得相當於傷害 #% 的額外火焰傷害"
        );
        assert_eq!(
            templatize_mod_text("(105-119)% 法術傷害提高"),
            "#% 法術傷害提高"
        );
    }

    #[test]
    fn templatize_collapses_english_ranges_to_hash() {
        assert_eq!(
            templatize_mod_text("Adds (1-2) to (3-4) Cold Damage"),
            "Adds # to # Cold Damage"
        );
        assert_eq!(
            templatize_mod_text("(105-119)% increased Spell Damage"),
            "#% increased Spell Damage"
        );
    }

    #[test]
    fn templatize_collapses_bare_numbers_too() {
        assert_eq!(
            templatize_mod_text("+25 to maximum Mana"),
            "+# to maximum Mana"
        );
        assert_eq!(templatize_mod_text("0.5% Life Regen"), "#% Life Regen");
    }

    #[test]
    fn templatize_is_idempotent_and_leaves_non_numeric_parens_alone() {
        let once = templatize_mod_text("Adds (1-2) to (3-4) Cold Damage");
        assert_eq!(templatize_mod_text(&once), once);

        assert_eq!(
            templatize_mod_text("(only one tier) bonus"),
            "(only one tier) bonus"
        );
    }
}
