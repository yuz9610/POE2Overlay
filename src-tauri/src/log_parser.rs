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

pub fn latest_area_snapshot_from_lines(lines: &[String]) -> Option<(String, Option<u32>, String)> {
    let scene_index = lines
        .iter()
        .rposition(|line| parse_scene_source(line).is_some())?;
    let scene_line = lines[scene_index].as_str();
    let area = parse_scene_source(scene_line)?;
    let area_level = lines[..scene_index]
        .iter()
        .rev()
        .map(String::as_str)
        .find_map(|line| parse_generated_area(line).map(|info| info.level));
    Some((area, area_level, line_timestamp(scene_line)))
}
