use std::fs;
use std::path::Path;

pub fn tail_new_lines(
    path: &Path,
    position: &mut u64,
    buffer: &mut String,
) -> Result<Vec<String>, std::io::Error> {
    use std::io::{Read, Seek, SeekFrom};

    let mut file = fs::File::open(path)?;
    let len = file.metadata()?.len();
    if len < *position {
        log::debug!(
            target: "overlay-rust-watcher",
            "Client.txt truncated or rotated; resetting tail position"
        );
        *position = 0;
        buffer.clear();
    }
    if len == *position {
        return Ok(Vec::new());
    }
    file.seek(SeekFrom::Start(*position))?;
    let mut chunk = Vec::new();
    file.read_to_end(&mut chunk)?;
    *position = len;
    buffer.push_str(&String::from_utf8_lossy(&chunk));
    let mut lines = Vec::new();
    while let Some(idx) = buffer.find('\n') {
        let line = buffer[..idx].trim_end_matches('\r').to_string();
        buffer.drain(..idx + 1);
        if !line.is_empty() {
            lines.push(line);
        }
    }
    Ok(lines)
}

pub fn read_recent_lines(path: &Path, max_bytes: u64) -> Result<Vec<String>, std::io::Error> {
    use std::io::{Read, Seek, SeekFrom};

    let mut file = fs::File::open(path)?;
    let len = file.metadata()?.len();
    let start = len.saturating_sub(max_bytes);
    file.seek(SeekFrom::Start(start))?;

    let mut chunk = Vec::new();
    file.read_to_end(&mut chunk)?;
    let raw = String::from_utf8_lossy(&chunk);
    let mut lines = raw.lines();
    if start > 0 {
        lines.next();
    }

    Ok(lines
        .map(str::trim_end)
        .filter(|line| !line.is_empty())
        .map(ToString::to_string)
        .collect())
}
