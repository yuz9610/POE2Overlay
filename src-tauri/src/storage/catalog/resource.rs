/// Read-mostly catalog documents under `data/`. Only these keys are intended to move to a local DB.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CatalogResource {
    FlaskReminders,
    GemReminders,
    SkillGems,
    SupportGems,
    LineageSupportGems,
    SpiritGems,
    ItemBases,
    Modifiers,
}

impl CatalogResource {
    /// Resources stored in `catalog.db` when `catalog-sqlite` is enabled.
    #[cfg_attr(not(feature = "catalog-sqlite"), allow(dead_code))]
    pub fn sqlite_backed(self) -> bool {
        matches!(
            self,
            CatalogResource::FlaskReminders
                | CatalogResource::GemReminders
                | CatalogResource::SkillGems
                | CatalogResource::SupportGems
                | CatalogResource::LineageSupportGems
                | CatalogResource::SpiritGems
                | CatalogResource::ItemBases
                | CatalogResource::Modifiers
        )
    }

    pub fn label(self) -> &'static str {
        match self {
            CatalogResource::FlaskReminders => "flask_reminders",
            CatalogResource::GemReminders => "gem_reminders",
            CatalogResource::SkillGems => "skill_gems",
            CatalogResource::SupportGems => "support_gems",
            CatalogResource::LineageSupportGems => "lineage_support_gems",
            CatalogResource::SpiritGems => "spirit_gems",
            CatalogResource::ItemBases => "item_bases",
            CatalogResource::Modifiers => "modifiers",
        }
    }
}
