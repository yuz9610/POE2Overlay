//! Shared category string normalization for item bases / modifiers (JSON + SQLite).

pub fn normalize_category(value: &str) -> String {
    value
        .replace('（', "(")
        .replace('）', ")")
        .chars()
        .filter(|ch| !ch.is_whitespace())
        .collect()
}

pub fn category_root(category: &str) -> String {
    let normalized = normalize_category(category);
    if let Some(index) = normalized.find('(') {
        normalized[..index].to_string()
    } else {
        normalized
    }
}

pub fn category_has_attribute(category: &str) -> bool {
    normalize_category(category).contains('(')
}

pub fn matches_category(record_category: &str, query_category: &str) -> bool {
    if query_category.is_empty() {
        return true;
    }

    let record = normalize_category(record_category);
    let query = normalize_category(query_category);
    if record == query {
        return true;
    }

    if !category_has_attribute(query_category) {
        return category_root(record_category) == category_root(query_category);
    }

    false
}
