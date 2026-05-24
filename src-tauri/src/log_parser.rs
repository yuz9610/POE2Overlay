use regex::Regex;

use crate::client_log::CharacterInfo;

#[derive(Debug, Clone)]
pub struct GeneratedAreaInfo {
    pub level: u32,
}

pub fn parse_scene_source(line: &str) -> Option<String> {
    static RE: std::sync::OnceLock<Regex> = std::sync::OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"\[SCENE\] Set Source \[(.+)\]\s*$").unwrap());
    let scene = re.captures(line)?.get(1)?.as_str().trim();
    match scene {
        "" | "(null)" | "(unknown)" => None,
        _ => Some(scene.to_string()),
    }
}

pub fn parse_generated_area(line: &str) -> Option<GeneratedAreaInfo> {
    static RE: std::sync::OnceLock<Regex> = std::sync::OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(r#"Generating level (?<level>\d+) area "(?<area>[^"]+)" with seed (?<seed>\d+)"#)
            .unwrap()
    });
    let captures = re.captures(line)?;
    Some(GeneratedAreaInfo {
        level: captures.name("level")?.as_str().parse().ok()?,
    })
}

pub fn parse_character_level(line: &str, timestamp: String) -> Option<CharacterInfo> {
    static RE: std::sync::OnceLock<Regex> = std::sync::OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(": (?<name>.+?)\u{FF08}(?<class>.+?)\u{FF09}目前等級：\\s*(?<level>\\d+)")
            .expect("character level regex")
    });
    let captures = re.captures(line)?;
    Some(CharacterInfo {
        name: captures.name("name")?.as_str().trim().to_string(),
        class_name: captures.name("class")?.as_str().trim().to_string(),
        level: captures.name("level")?.as_str().parse().ok()?,
        timestamp,
    })
}

fn line_timestamp(line: &str) -> String {
    line.get(0..19)
        .filter(|prefix| prefix.chars().nth(4) == Some('/') && prefix.chars().nth(13) == Some(':'))
        .unwrap_or_default()
        .to_string()
}

pub fn latest_character_level_from_lines<'a>(
    lines: impl DoubleEndedIterator<Item = &'a str> + ExactSizeIterator,
) -> Option<(usize, CharacterInfo)> {
    lines.enumerate().rev().find_map(|(index, line)| {
        parse_character_level(line, line_timestamp(line)).map(|character| (index, character))
    })
}

pub fn latest_area_snapshot_from_lines_with_pending(
    lines: &[String],
    pending: &str,
) -> Option<(String, Option<u32>, String)> {
    let pending = pending.trim();
    let scene_index = lines
        .iter()
        .rposition(|line| parse_scene_source(line).is_some())
        .or_else(|| {
            if pending.is_empty() {
                None
            } else {
                parse_scene_source(pending).map(|_| lines.len())
            }
        })?;

    let (area, timestamp) = if scene_index < lines.len() {
        let scene_line = lines[scene_index].as_str();
        (
            parse_scene_source(scene_line)?,
            line_timestamp(scene_line),
        )
    } else {
        (
            parse_scene_source(pending)?,
            line_timestamp(pending),
        )
    };

    let search_lines: Vec<&str> = if scene_index < lines.len() {
        lines[..scene_index].iter().rev().map(String::as_str).collect()
    } else {
        lines.iter().rev().map(String::as_str).collect()
    };
    let area_level = search_lines
        .into_iter()
        .find_map(|line| parse_generated_area(line).map(|info| info.level));

    Some((area, area_level, timestamp))
}

/// Last map `[SCENE]` before the latest occurrence of `current_area` in the cold-start tail.
pub fn previous_map_before_snapshot(
    lines: &[String],
    pending: &str,
    current_area: &str,
    is_map: impl Fn(&str) -> bool,
) -> Option<String> {
    let mut scenes = Vec::new();
    for line in lines {
        if let Some(area) = parse_scene_source(line) {
            scenes.push(area);
        }
    }
    let pending = pending.trim();
    if !pending.is_empty() {
        if let Some(area) = parse_scene_source(pending) {
            scenes.push(area);
        }
    }

    let current_index = scenes.iter().rposition(|area| area == current_area)?;
    for area in scenes[..current_index].iter().rev() {
        if is_map(area) {
            return Some(area.clone());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn previous_map_before_snapshot_finds_last_map_before_town() {
        let lines = vec![
            "2026/01/01 00:00:00 [SCENE] Set Source [奧格姆宅第]".to_string(),
            "2026/01/01 00:01:00 [SCENE] Set Source [皆伐營地]".to_string(),
        ];
        let is_map = |area: &str| area != "皆伐營地";
        assert_eq!(
            previous_map_before_snapshot(&lines, "", "皆伐營地", is_map).as_deref(),
            Some("奧格姆宅第")
        );
    }
}
