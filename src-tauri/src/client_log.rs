use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterInfo {
    pub name: String,
    pub class_name: String,
    pub level: u32,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientLogEvent {
    pub line: String,
    pub timestamp: String,
}

/// Emitted for every newly tailed Client.txt line (health indicator; not dev-only).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientTxtActivity {
    pub timestamp: String,
}
