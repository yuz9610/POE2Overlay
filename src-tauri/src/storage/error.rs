use std::fmt;
use std::io;
use std::path::PathBuf;

#[derive(Debug)]
pub enum StorageError {
    NotFound {
        resource: String,
        path: Option<PathBuf>,
    },
    InvalidResource(String),
    Io(io::Error),
    Json(serde_json::Error),
    TimedOut {
        resource: String,
        timeout_secs: u64,
    },
    #[cfg(feature = "catalog-sqlite")]
    Sqlite(rusqlite::Error),
}

impl fmt::Display for StorageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StorageError::NotFound { resource, path } => {
                if let Some(path) = path {
                    write!(f, "{resource} not found at {}", path.display())
                } else {
                    write!(f, "{resource} not found")
                }
            }
            StorageError::InvalidResource(message) => f.write_str(message),
            StorageError::Io(error) => write!(f, "io error: {error}"),
            StorageError::Json(error) => write!(f, "json error: {error}"),
            StorageError::TimedOut {
                resource,
                timeout_secs,
            } => write!(f, "{resource} timed out after {timeout_secs}s"),
            #[cfg(feature = "catalog-sqlite")]
            StorageError::Sqlite(error) => write!(f, "sqlite error: {error}"),
        }
    }
}

impl std::error::Error for StorageError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            StorageError::Io(error) => Some(error),
            StorageError::Json(error) => Some(error),
            _ => None,
        }
    }
}

impl From<io::Error> for StorageError {
    fn from(error: io::Error) -> Self {
        StorageError::Io(error)
    }
}

impl From<serde_json::Error> for StorageError {
    fn from(error: serde_json::Error) -> Self {
        StorageError::Json(error)
    }
}

#[cfg(feature = "catalog-sqlite")]
impl From<rusqlite::Error> for StorageError {
    fn from(error: rusqlite::Error) -> Self {
        StorageError::Sqlite(error)
    }
}

impl From<StorageError> for String {
    fn from(error: StorageError) -> Self {
        error.to_string()
    }
}
