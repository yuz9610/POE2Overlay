pub const ALL_CATALOG_DOMAINS: [&str; 4] = ["areas", "skills", "item-bases", "modifiers"];

pub const ALL_CATALOG_LOCALES: [&str; 3] = ["zh-TW", "zh-CN", "en"];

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
