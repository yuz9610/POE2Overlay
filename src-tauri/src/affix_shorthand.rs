//! Mobalytics / build-guide affix shorthands → pseudo affix keys for draft conversion.
//!
//! These are **not** catalog modifier families. Conversion emits `pseudoAffix` +
//! `draftSourceLabel` so BD Manager can show `[PSEUDO] …` chips until the user
//! picks a real catalog template.

/// Placeholder `modFamily` on pseudo rows (not in `catalog.db`).
pub const PSEUDO_AFFIX_MOD_FAMILY: &str = "MobalyticsPseudo";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PseudoAffixKind {
    Evasion,
    Armour,
    EnergyShield,
    Resistances,
    ElementalDamage,
}

impl PseudoAffixKind {
    pub fn slug(self) -> &'static str {
        match self {
            Self::Evasion => "evasion",
            Self::Armour => "armour",
            Self::EnergyShield => "energy_shield",
            Self::Resistances => "resistances",
            Self::ElementalDamage => "elemental_damage",
        }
    }
}

/// Normalize guide / Mobalytics checkbox text for alias lookup.
pub fn normalize_shorthand_input(raw: &str) -> String {
    let mut s = raw.trim();
    if let Some(stripped) = s.strip_prefix('[') {
        if let Some((_, rest)) = stripped.split_once(']') {
            s = rest.trim_start();
        }
    }
    let mut output = String::new();
    for ch in s.to_lowercase().chars() {
        if ch.is_alphanumeric() {
            output.push(ch);
        }
    }
    output
}

/// Resolve draft affix free text to a pseudo kind, if it is a known shorthand.
pub fn resolve_pseudo_affix_kind(raw_input: &str) -> Option<PseudoAffixKind> {
    let key = normalize_shorthand_input(raw_input);
    if key.is_empty() {
        return None;
    }

    const EXACT: &[(&str, PseudoAffixKind)] = &[
        ("evasion", PseudoAffixKind::Evasion),
        ("evasionrating", PseudoAffixKind::Evasion),
        ("閃避", PseudoAffixKind::Evasion),
        ("闪避", PseudoAffixKind::Evasion),
        ("闪避值", PseudoAffixKind::Evasion),
        ("armour", PseudoAffixKind::Armour),
        ("armor", PseudoAffixKind::Armour),
        ("armourrating", PseudoAffixKind::Armour),
        ("護甲", PseudoAffixKind::Armour),
        ("护甲", PseudoAffixKind::Armour),
        ("护甲值", PseudoAffixKind::Armour),
        ("energyshield", PseudoAffixKind::EnergyShield),
        ("energyshieldrating", PseudoAffixKind::EnergyShield),
        ("es", PseudoAffixKind::EnergyShield),
        ("能量護盾", PseudoAffixKind::EnergyShield),
        ("能量护盾", PseudoAffixKind::EnergyShield),
        ("resistances", PseudoAffixKind::Resistances),
        ("resistance", PseudoAffixKind::Resistances),
        ("resist", PseudoAffixKind::Resistances),
        ("resists", PseudoAffixKind::Resistances),
        ("抗性", PseudoAffixKind::Resistances),
        ("全抗性", PseudoAffixKind::Resistances),
        ("元素抗性", PseudoAffixKind::Resistances),
        ("elementaldamage", PseudoAffixKind::ElementalDamage),
        ("addstoelementaldamage", PseudoAffixKind::ElementalDamage),
        ("flatdamage", PseudoAffixKind::ElementalDamage),
        ("flatdmg", PseudoAffixKind::ElementalDamage),
        ("元素傷害", PseudoAffixKind::ElementalDamage),
        ("元素伤害", PseudoAffixKind::ElementalDamage),
        ("元素点伤", PseudoAffixKind::ElementalDamage),
        ("元素點傷", PseudoAffixKind::ElementalDamage),
    ];

    for (alias, kind) in EXACT {
        if key == *alias {
            return Some(*kind);
        }
    }

    if key.contains("elementaldamage")
        || (key.contains("adds") && key.contains("elemental"))
        || key.contains("元素") && (key.contains("傷") || key.contains("伤") || key.contains("点"))
    {
        return Some(PseudoAffixKind::ElementalDamage);
    }
    if key == "resists"
        || key == "resist"
        || key == "resistance"
        || key == "resistances"
        || key.contains("resistance")
        || key.contains("抗性")
    {
        return Some(PseudoAffixKind::Resistances);
    }
    if key == "es"
        || key.contains("energyshield")
        || (key.contains("能量") && key.contains("盾"))
    {
        return Some(PseudoAffixKind::EnergyShield);
    }
    if key.contains("evasion") || key.contains("閃避") || key.contains("闪避") {
        return Some(PseudoAffixKind::Evasion);
    }
    if key.contains("armour") || key.contains("armor") || key.contains("護甲") || key.contains("护甲")
    {
        return Some(PseudoAffixKind::Armour);
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_mobalytics_shorthands() {
        assert_eq!(resolve_pseudo_affix_kind("Life"), None);
        assert_eq!(
            resolve_pseudo_affix_kind("[]Adds # to # Elemental Damage"),
            Some(PseudoAffixKind::ElementalDamage)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Flat Damage"),
            Some(PseudoAffixKind::ElementalDamage)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Flat dmg"),
            Some(PseudoAffixKind::ElementalDamage)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Resistances"),
            Some(PseudoAffixKind::Resistances)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Resists"),
            Some(PseudoAffixKind::Resistances)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Resist"),
            Some(PseudoAffixKind::Resistances)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Resistance"),
            Some(PseudoAffixKind::Resistances)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("Evasion"),
            Some(PseudoAffixKind::Evasion)
        );
        assert_eq!(
            resolve_pseudo_affix_kind("能量护盾"),
            Some(PseudoAffixKind::EnergyShield)
        );
        assert_eq!(resolve_pseudo_affix_kind("Attacks per Second"), None);
    }
}
