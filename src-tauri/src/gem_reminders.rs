use serde::{Deserialize, Serialize};

use crate::storage::{read_catalog_json, CatalogResource};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GemReminder {
    pub req_level: u32,
    pub skill_level: u32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct GemReminderBook {
    #[serde(default)]
    reminders: Vec<GemReminder>,
}

pub fn load() -> Result<Vec<GemReminder>, Box<dyn std::error::Error>> {
    log::debug!(target: "overlay-rust-catalog", "loading gem_reminders");
    let mut book: GemReminderBook = read_catalog_json(CatalogResource::GemReminders)?;
    book.reminders.sort_by_key(|reminder| reminder.req_level);
    Ok(book.reminders)
}
