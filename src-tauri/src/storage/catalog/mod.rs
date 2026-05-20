pub mod areas_loader;
pub mod areas_model;
pub mod category_norm;
pub mod json;
mod resource;
mod store;

#[cfg(feature = "catalog-sqlite")]
pub mod sqlite;

pub use areas_loader::AreasCatalogLoader;
#[cfg(not(feature = "catalog-sqlite"))]
pub use areas_loader::JsonAreasCatalogLoader;
pub use areas_model::{AreaBook, AreaMapReward, AreasCatalog};
pub use resource::CatalogResource;
pub use store::CatalogStore;

#[cfg(feature = "catalog-sqlite")]
pub use sqlite::{CatalogDb, SqliteAreasCatalogLoader, SqliteCatalogStore};
