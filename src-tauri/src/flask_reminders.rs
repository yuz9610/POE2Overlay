use serde::{Deserialize, Serialize};

use crate::storage::{read_catalog_json, CatalogResource};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlaskReminder {
    pub level: u32,
    pub life_flask: String,
    pub mana_flask: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct FlaskReminderBook {
    #[serde(default)]
    reminders: Vec<FlaskReminder>,
}

pub fn load() -> Result<Vec<FlaskReminder>, Box<dyn std::error::Error>> {
    log::debug!(target: "overlay-rust-catalog", "loading flask_reminders");
    let mut book: FlaskReminderBook = read_catalog_json(CatalogResource::FlaskReminders)?;
    book.reminders.sort_by_key(|reminder| reminder.level);
    Ok(book.reminders)
}
