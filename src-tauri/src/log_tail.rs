use std::fs;
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TailSnapshot {
    /// File length captured when the snapshot was taken (initial tail offset).
    pub position: u64,
    /// Trailing bytes after the last `\n` (may be a complete final log line).
    pub buffer: String,
}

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
    drain_complete_lines(buffer)
}

/// Cold-start scan: read up to `max_bytes` from EOF and return complete lines plus tail state.
pub fn read_tail_snapshot(
    path: &Path,
    max_bytes: u64,
) -> Result<(Vec<String>, TailSnapshot), std::io::Error> {
    use std::io::{Read, Seek, SeekFrom};

    let mut file = fs::File::open(path)?;
    let len = file.metadata()?.len();
    let start = len.saturating_sub(max_bytes);
    file.seek(SeekFrom::Start(start))?;
    let mut chunk = Vec::new();
    file.read_to_end(&mut chunk)?;
    let raw = String::from_utf8_lossy(&chunk);
    let mut text = raw.as_ref();
    if start > 0 {
        if let Some(idx) = text.find('\n') {
            text = &text[idx + 1..];
        } else {
            return Ok((
                Vec::new(),
                TailSnapshot {
                    position: len,
                    buffer: text.to_string(),
                },
            ));
        }
    }
    let (lines, remainder) = split_complete_and_remainder(text);
    Ok((
        lines,
        TailSnapshot {
            position: len,
            buffer: remainder,
        },
    ))
}

fn split_complete_and_remainder(text: &str) -> (Vec<String>, String) {
    match text.rfind('\n') {
        Some(idx) => {
            let complete = &text[..idx];
            let remainder = text[idx + 1..].to_string();
            let lines = complete
                .lines()
                .map(str::trim_end)
                .filter(|line| !line.is_empty())
                .map(ToString::to_string)
                .collect();
            (lines, remainder)
        }
        None => (Vec::new(), text.to_string()),
    }
}

fn drain_complete_lines(buffer: &mut String) -> Result<Vec<String>, std::io::Error> {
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    #[test]
    fn read_tail_snapshot_includes_final_line_without_trailing_newline() {
        let mut file = NamedTempFile::new().unwrap();
        write!(
            file,
            "older\n2026/01/01 00:00:00 [SCENE] Set Source [TestArea]"
        )
        .unwrap();
        file.flush().unwrap();

        let (lines, snapshot) = read_tail_snapshot(file.path(), 1024).unwrap();
        assert_eq!(lines, vec!["older".to_string()]);
        assert_eq!(
            snapshot.buffer,
            "2026/01/01 00:00:00 [SCENE] Set Source [TestArea]"
        );
    }

    #[test]
    fn tail_new_lines_preserves_buffer_on_partial_line() {
        let mut file = NamedTempFile::new().unwrap();
        write!(file, "line1\npartial").unwrap();
        file.flush().unwrap();

        let mut position = 0;
        let mut buffer = String::new();
        let first = tail_new_lines(file.path(), &mut position, &mut buffer).unwrap();
        assert_eq!(first, vec!["line1".to_string()]);
        assert_eq!(buffer, "partial");
        assert_eq!(position, std::fs::metadata(file.path()).unwrap().len());

        write!(file, " end\nline2\n").unwrap();
        file.flush().unwrap();
        let second = tail_new_lines(file.path(), &mut position, &mut buffer).unwrap();
        assert_eq!(second, vec!["partial end".to_string(), "line2".to_string()]);
        assert!(buffer.is_empty());
    }

    #[test]
    fn tail_new_lines_resets_after_truncate() {
        let mut file = NamedTempFile::new().unwrap();
        write!(file, "old content\n").unwrap();
        file.flush().unwrap();

        let mut position = std::fs::metadata(file.path()).unwrap().len();
        let mut buffer = String::new();

        file.as_file_mut().set_len(0).unwrap();
        write!(file, "fresh\n").unwrap();
        file.flush().unwrap();

        let lines = tail_new_lines(file.path(), &mut position, &mut buffer).unwrap();
        assert_eq!(lines, vec!["fresh".to_string()]);
        assert_eq!(position, std::fs::metadata(file.path()).unwrap().len());
        assert!(buffer.is_empty());
    }
}
