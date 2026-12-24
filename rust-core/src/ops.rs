//! Fast Levenshtein fuzzy matcher for `edit_file` recovery hints,
//! reverse-chunk file tailing for negative `start_line`, and OS process listing.

use crate::json::{obj, Json};
#[cfg(any(target_os = "linux", target_os = "android", test))]
use std::fs;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
#[cfg(not(any(target_os = "linux", target_os = "android")))]
use std::process::Command;

/// Compute Levenshtein edit distance between two character slices using O(min(a,b)) space.
pub fn levenshtein(a: &[char], b: &[char]) -> usize {
    if a.is_empty() {
        return b.len();
    }
    if b.is_empty() {
        return a.len();
    }
    let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    let mut prev: Vec<usize> = (0..=short.len()).collect();
    let mut curr = vec![0usize; short.len() + 1];

    for (i, &lc) in long.iter().enumerate() {
        curr[0] = i + 1;
        for (j, &sc) in short.iter().enumerate() {
            let cost = usize::from(lc != sc);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
        }
        std::mem::swap(&mut prev, &mut curr);
    }
    prev[short.len()]
}

/// Find the closest matching line-window in `content` to `needle` for smart `edit_file` recovery.
pub fn fuzzy_find_closest(content: &str, needle: &str) -> Json {
    let file_lines: Vec<&str> = content.split('\n').collect();
    let needle_lines: Vec<&str> = needle.split('\n').collect();
    let window = needle_lines.len().max(1);
    let needle_norm: Vec<char> = needle.replace("\r\n", "\n").chars().take(600).collect();

    if file_lines.is_empty() || needle_norm.is_empty() {
        return obj([("found", Json::Bool(false))]);
    }

    let mut best_dist = usize::MAX;
    let mut best_start = 0usize;
    let mut best_text = String::new();

    let max_start = file_lines.len().saturating_sub(window).min(2000);
    for start in 0..=max_start {
        let end = (start + window).min(file_lines.len());
        let candidate = file_lines[start..end].join("\n").replace('\r', "");
        let cand_chars: Vec<char> = candidate.chars().take(600).collect();
        // Fast length lower-bound prune
        let len_diff = cand_chars.len().abs_diff(needle_norm.len());
        if len_diff >= best_dist {
            continue;
        }
        let dist = levenshtein(&needle_norm, &cand_chars);
        if dist < best_dist {
            best_dist = dist;
            best_start = start;
            best_text = candidate;
            if dist == 0 {
                break;
            }
        }
    }

    let max_len = needle_norm.len().max(best_text.chars().count()).max(1);
    let similarity = ((1.0 - (best_dist as f64 / max_len as f64)).max(0.0) * 100.0).round();

    obj([
        ("found", Json::Bool(true)),
        ("start_line", Json::Num((best_start + 1) as f64)),
        ("end_line", Json::Num((best_start + window).min(file_lines.len()) as f64)),
        ("distance", Json::Num(best_dist as f64)),
        ("similarity_pct", Json::Num(similarity)),
        ("snippet", Json::Str(best_text.chars().take(600).collect())),
    ])
}

/// Read the last `tail_lines` of a file from EOF in 64KB reverse chunks without loading the whole file.
pub fn tail_file(path: &Path, tail_lines: usize) -> Result<Json, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let file_len = file.metadata().map_err(|e| e.to_string())?.len();
    if file_len == 0 {
        return Ok(obj([
            ("lines", Json::Arr(vec![])),
            ("total_lines", Json::Num(0.0)),
            ("start_line", Json::Num(1.0)),
        ]));
    }

    const CHUNK: u64 = 65536;
    let mut pos = file_len;
    let mut rev_chunks: Vec<Vec<u8>> = Vec::new();
    let mut total_buf_len = 0usize;
    let mut newlines = 0usize;
    let want_newlines = tail_lines + 1;

    while pos > 0 && newlines < want_newlines {
        let read_size = pos.min(CHUNK) as usize;
        pos -= read_size as u64;
        file.seek(SeekFrom::Start(pos)).map_err(|e| e.to_string())?;
        let mut chunk = vec![0u8; read_size];
        file.read_exact(&mut chunk).map_err(|e| e.to_string())?;
        if chunk.contains(&0) {
            return Err("Binary file, cannot read as text".into());
        }
        newlines += chunk.iter().filter(|&&b| b == b'\n').count();
        total_buf_len += chunk.len();
        rev_chunks.push(chunk);
    }

    let mut buf_rev = Vec::with_capacity(total_buf_len);
    for chunk in rev_chunks.into_iter().rev() {
        buf_rev.extend_from_slice(&chunk);
    }

    // Trim a single trailing newline so standard LF/CRLF-terminated files don't waste a tail line on ""
    let has_trailing_nl = buf_rev.last() == Some(&b'\n');
    let effective_len = if has_trailing_nl { file_len - 1 } else { file_len };

    // Count total lines accurately if file <= 25MB (fast byte scan), otherwise estimate
    let total_lines = if effective_len == 0 {
        0
    } else if pos == 0 {
        let slice = if has_trailing_nl { &buf_rev[..buf_rev.len() - 1] } else { &buf_rev[..] };
        slice.iter().filter(|&&b| b == b'\n').count() + 1
    } else if file_len <= 25 * 1024 * 1024 {
        file.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
        let mut count = 1usize;
        let mut remaining = effective_len;
        let mut tmp = [0u8; 65536];
        while remaining > 0 {
            let to_read = (remaining as usize).min(tmp.len());
            let n = file.read(&mut tmp[..to_read]).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            count += tmp[..n].iter().filter(|&&b| b == b'\n').count();
            remaining -= n as u64;
        }
        count
    } else {
        newlines + if has_trailing_nl { 0 } else { 1 }
    };

    let raw_slice = if has_trailing_nl { &buf_rev[..buf_rev.len() - 1] } else { &buf_rev[..] };
    let text = String::from_utf8_lossy(raw_slice);
    let all_tail: Vec<&str> = text.split('\n').map(|s| s.strip_suffix('\r').unwrap_or(s)).collect();
    let keep = tail_lines.min(all_tail.len());
    let slice = &all_tail[all_tail.len() - keep..];
    let start_line = total_lines.saturating_sub(keep) + 1;

    Ok(obj([
        (
            "lines",
            Json::Arr(slice.iter().map(|s| Json::Str((*s).to_string())).collect()),
        ),
        ("total_lines", Json::Num(total_lines as f64)),
        ("start_line", Json::Num(start_line as f64)),
    ]))
}

/// Fast cross-platform OS process list (direct `/proc` read on Linux/Android, `ps` on macOS, `tasklist` on Windows).
pub fn list_processes(filter: Option<&str>, limit: usize) -> Json {
    let filter_low = filter.map(|s| s.to_ascii_lowercase());
    let mut procs: Vec<Json> = Vec::new();

    #[cfg(any(target_os = "linux", target_os = "android"))]
    {
        if let Ok(entries) = fs::read_dir("/proc") {
            let mut pids: Vec<u32> = entries
                .flatten()
                .filter_map(|e| e.file_name().to_str()?.parse::<u32>().ok())
                .collect();
            pids.sort_unstable();
            for pid in pids {
                let base = format!("/proc/{}", pid);
                let comm = fs::read_to_string(format!("{}/comm", base))
                    .unwrap_or_default()
                    .trim()
                    .to_string();
                if comm.is_empty() {
                    continue;
                }
                let cmdline = fs::read(format!("{}/cmdline", base))
                    .map(|b| {
                        b.split(|&c| c == 0)
                            .filter(|s| !s.is_empty())
                            .map(|s| String::from_utf8_lossy(s).to_string())
                            .collect::<Vec<_>>()
                            .join(" ")
                    })
                    .unwrap_or_default();
                let mut rss_kb: u64 = 0;
                if let Ok(status) = fs::read_to_string(format!("{}/status", base)) {
                    for line in status.lines() {
                        if let Some(rest) = line.strip_prefix("VmRSS:") {
                            rss_kb = rest
                                .split_whitespace()
                                .next()
                                .and_then(|v| v.parse::<u64>().ok())
                                .unwrap_or(0);
                            break;
                        }
                    }
                }
                if let Some(ref f) = filter_low {
                    if !comm.to_ascii_lowercase().contains(f)
                        && !cmdline.to_ascii_lowercase().contains(f)
                        && !pid.to_string().contains(f)
                    {
                        continue;
                    }
                }
                procs.push(obj([
                    ("pid", Json::Num(pid as f64)),
                    ("name", Json::Str(comm)),
                    ("memory_mb", Json::Num(((rss_kb as f64 / 1024.0) * 10.0).round() / 10.0)),
                    ("command", Json::Str(cmdline.chars().take(200).collect())),
                ]));
                if procs.len() >= limit {
                    break;
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("ps")
            .args(["-axo", "pid=,rss=,args="])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let Some((pid, rss_kb, name, cmd)) = parse_macos_ps_line(line) else {
                    continue;
                };
                if let Some(ref f) = filter_low {
                    if !name.to_ascii_lowercase().contains(f)
                        && !cmd.to_ascii_lowercase().contains(f)
                        && !pid.to_string().contains(f)
                    {
                        continue;
                    }
                }
                procs.push(obj([
                    ("pid", Json::Num(pid as f64)),
                    ("name", Json::Str(name)),
                    ("memory_mb", Json::Num(((rss_kb as f64 / 1024.0) * 10.0).round() / 10.0)),
                    ("command", Json::Str(cmd.chars().take(200).collect())),
                ]));
                if procs.len() >= limit {
                    break;
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("tasklist").args(["/FO", "CSV", "/NH"]).output() {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let cols: Vec<&str> = line.split("\",\"").map(|s| s.trim_matches('"')).collect();
                if cols.len() < 5 {
                    continue;
                }
                let name = cols[0].to_string();
                let pid: u32 = cols[1].parse().unwrap_or(0);
                let mem_digits: String = cols[4].chars().filter(|c| c.is_ascii_digit()).collect();
                let rss_kb: u64 = mem_digits.parse().unwrap_or(0);
                if let Some(ref f) = filter_low {
                    if !name.to_ascii_lowercase().contains(f) && !pid.to_string().contains(f) {
                        continue;
                    }
                }
                procs.push(obj([
                    ("pid", Json::Num(pid as f64)),
                    ("name", Json::Str(name.clone())),
                    ("memory_mb", Json::Num(((rss_kb as f64 / 1024.0) * 10.0).round() / 10.0)),
                    ("command", Json::Str(name)),
                ]));
                if procs.len() >= limit {
                    break;
                }
            }
        }
    }

    obj([("processes", Json::Arr(procs))])
}

#[cfg(any(target_os = "macos", test))]
fn parse_macos_ps_line(line: &str) -> Option<(u32, u64, String, String)> {
    let s = line.trim_start();
    let pid_end = s.find(char::is_whitespace)?;
    let pid: u32 = s[..pid_end].parse().ok()?;
    if pid == 0 {
        return None;
    }
    let rest = s[pid_end..].trim_start();
    let rss_end = rest.find(char::is_whitespace)?;
    let rss_kb: u64 = rest[..rss_end].parse().ok()?;
    let cmd = rest[rss_end..].trim();
    if cmd.is_empty() {
        return None;
    }
    let name = if let Some(idx) = cmd.find(".app/Contents/MacOS/") {
        let after = &cmd[idx + ".app/Contents/MacOS/".len()..];
        after.split(" -").next().unwrap_or(after).trim().to_string()
    } else {
        let first = cmd.split_whitespace().next().unwrap_or(cmd);
        first.rsplit('/').next().unwrap_or(first).to_string()
    };
    Some((pid, rss_kb, name, cmd.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn fuzzy_match_finds_close_line() {
        let content = "const alpha = 1;\nfunction computeTotal(items) {\n  return items.length;\n}\n";
        let res = fuzzy_find_closest(content, "function computeTotl(items) {\n  return items.length;\n}");
        assert_eq!(res.get("found").unwrap().as_bool(), Some(true));
        assert_eq!(res.get("start_line").unwrap().as_i64(), Some(2));
        assert!(res.get("similarity_pct").unwrap().as_i64().unwrap() >= 95);
    }

    #[test]
    fn tail_file_reads_last_n_lines() {
        let tmp = std::env::temp_dir().join("fxckmcp_tail_test.txt");
        let mut f = File::create(&tmp).unwrap();
        for i in 1..=500 {
            writeln!(f, "line number {}", i).unwrap();
        }
        let res = tail_file(&tmp, 5).unwrap();
        let _ = fs::remove_file(&tmp);
        assert_eq!(res.get("total_lines").unwrap().as_i64(), Some(500));
        assert_eq!(res.get("start_line").unwrap().as_i64(), Some(496));
    }

    #[test]
    fn list_processes_returns_current_pid() {
        let pid = std::process::id();
        let pid_str = pid.to_string();
        let res = list_processes(Some(&pid_str), usize::MAX);
        let Some(Json::Arr(procs)) = res.get("processes") else {
            panic!("expected processes array");
        };
        #[cfg(any(target_os = "linux", target_os = "android"))]
        assert!(
            procs
                .iter()
                .any(|p| p.get("pid").and_then(|v| v.as_i64()) == Some(pid as i64)),
            "expected current pid {} in process list",
            pid
        );
        #[cfg(not(any(target_os = "linux", target_os = "android")))]
        let _ = procs;
    }

    #[test]
    fn macos_ps_line_parses_multispace_and_app_paths() {
        let line1 = "  4201    65536 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --type=renderer";
        let (pid, rss, name, cmd) = parse_macos_ps_line(line1).expect("parse chrome");
        assert_eq!(pid, 4201);
        assert_eq!(rss, 65536);
        assert_eq!(name, "Google Chrome");
        assert!(cmd.contains("--type=renderer"));

        let line2 = "    1     9876   /sbin/launchd";
        let (pid2, rss2, name2, _) = parse_macos_ps_line(line2).expect("parse launchd");
        assert_eq!(pid2, 1);
        assert_eq!(rss2, 9876);
        assert_eq!(name2, "launchd");

        assert!(parse_macos_ps_line("   ").is_none());
    }
}
