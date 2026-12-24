//! Parallel multi-threaded file search engine (ripgrep-style) with linear-time regex.

use crate::json::{obj, Json};
use crate::regex_engine::{glob_match, Regex, RegexScratch};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "target",
    "__pycache__",
    ".venv",
    "venv",
];

pub fn should_skip_dir(name: &str) -> bool {
    SKIP_DIRS.contains(&name)
}

pub fn walk_files(root: &Path, max_files: usize, max_depth: usize) -> Vec<PathBuf> {
    let mut out = Vec::with_capacity(256);
    fn recurse(dir: &Path, out: &mut Vec<PathBuf>, depth: usize, max_files: usize, max_depth: usize) {
        if depth > max_depth || out.len() >= max_files {
            return;
        }
        let Ok(entries) = fs::read_dir(dir) else { return };
        let mut items: Vec<_> = entries.flatten().collect();
        items.sort_by_key(|e| e.file_name());
        for entry in items {
            if out.len() >= max_files {
                break;
            }
            let Ok(ft) = entry.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            if ft.is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    if should_skip_dir(name) {
                        continue;
                    }
                }
                recurse(&entry.path(), out, depth + 1, max_files, max_depth);
            } else if ft.is_file() {
                out.push(entry.path());
            }
        }
    }
    if root.is_file() {
        out.push(root.to_path_buf());
    } else {
        recurse(root, &mut out, 0, max_files, max_depth);
    }
    out
}

pub struct SearchParams {
    pub root: PathBuf,
    pub rel_base: PathBuf,
    pub query: String,
    pub regex: bool,
    pub case_insensitive: bool,
    pub file_pattern: Option<String>,
    pub context_lines: usize,
    pub max_results: usize,
    pub offset: usize,
}

enum Matcher {
    Literal(String),
    LiteralCi(String),
    Re(Regex),
}

impl Matcher {
    fn is_match(&self, line: &str, scratch: &mut RegexScratch) -> bool {
        match self {
            Matcher::Literal(q) => line.contains(q.as_str()),
            Matcher::LiteralCi(q_low) => line.to_ascii_lowercase().contains(q_low.as_str()),
            Matcher::Re(re) => re.is_match_with_scratch(line, scratch),
        }
    }
}

pub fn run_search(params: &SearchParams) -> Result<Json, String> {
    if params.query.is_empty() {
        return Err("query must be a non-empty string".into());
    }
    let matcher = if params.regex {
        Matcher::Re(Regex::compile(&params.query, params.case_insensitive)?)
    } else if params.case_insensitive {
        Matcher::LiteralCi(params.query.to_ascii_lowercase())
    } else {
        Matcher::Literal(params.query.clone())
    };

    let all_files = walk_files(&params.root, 20_000, 14);
    let files: Vec<(PathBuf, String)> = all_files
        .into_iter()
        .filter_map(|p| {
            let rel = p
                .strip_prefix(&params.rel_base)
                .unwrap_or(&p)
                .to_string_lossy()
                .replace('\\', "/");
            if let Some(ref pat) = params.file_pattern {
                if !glob_match(pat, &rel) {
                    return None;
                }
            }
            Some((p, rel))
        })
        .collect();

    let total_files_scanned = files.len();
    let window_end = params.offset.saturating_add(params.max_results);
    let need_matches = window_end.saturating_add(1);

    let num_threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(4)
        .min(files.len().max(1));

    struct FileHit {
        idx: usize,
        matched_idx: Vec<usize>,
        lines: Vec<String>,
    }

    let mut total_matches_seen = 0usize;
    let mut returned_matches = 0usize;
    let mut has_more = false;
    let mut output_lines: Vec<Json> = Vec::new();

    let batch_size = (num_threads * 4).max(16);
    let mut batch_start = 0usize;

    while batch_start < files.len() && !has_more {
        let batch_end = (batch_start + batch_size).min(files.len());
        let batch_slice = &files[batch_start..batch_end];
        let remaining_needed = need_matches.saturating_sub(total_matches_seen);
        let batch_results: Mutex<Vec<FileHit>> = Mutex::new(Vec::new());
        let next_local = AtomicUsize::new(0);
        let threads_for_batch = num_threads.min(batch_slice.len().max(1));

        std::thread::scope(|s| {
            for _ in 0..threads_for_batch {
                s.spawn(|| {
                    let mut scratch = RegexScratch::default();
                    loop {
                        let local = next_local.fetch_add(1, Ordering::Relaxed);
                        if local >= batch_slice.len() {
                            break;
                        }
                        let global_idx = batch_start + local;
                        let (ref abs, _) = batch_slice[local];
                        let Ok(meta) = fs::metadata(abs) else { continue };
                        if meta.len() > 4 * 1024 * 1024 {
                            continue;
                        }
                        let Ok(bytes) = fs::read(abs) else { continue };
                        let check_len = bytes.len().min(8192);
                        if bytes[..check_len].contains(&0) {
                            continue;
                        }
                        let text = String::from_utf8_lossy(&bytes);
                        let lines: Vec<String> = text.split('\n').map(|l| l.to_string()).collect();
                        let mut matched_idx = Vec::new();
                        for (i, line) in lines.iter().enumerate() {
                            if matcher.is_match(line, &mut scratch) {
                                matched_idx.push(i);
                                if matched_idx.len() >= remaining_needed {
                                    break;
                                }
                            }
                        }
                        if matched_idx.is_empty() {
                            continue;
                        }
                        batch_results.lock().unwrap().push(FileHit {
                            idx: global_idx,
                            matched_idx,
                            lines,
                        });
                    }
                });
            }
        });

        let mut ordered = batch_results.into_inner().unwrap();
        ordered.sort_by_key(|h| h.idx);

        for hit in ordered {
            let file_start = total_matches_seen;
            let file_count = hit.matched_idx.len();
            let file_end = file_start.saturating_add(file_count);

            if file_end > params.offset && file_start < window_end {
                let local_start = params.offset.saturating_sub(file_start);
                let local_end = window_end.saturating_sub(file_start).min(file_count);
                let selected = &hit.matched_idx[local_start..local_end];
                let rel = &files[hit.idx].1;
                returned_matches += selected.len();

                if params.context_lines == 0 {
                    for &i in selected {
                        let trimmed = hit.lines[i].trim();
                        let clipped: String = trimmed.chars().take(200).collect();
                        output_lines.push(Json::Str(format!("{}:{}: {}", rel, i + 1, clipped)));
                    }
                } else {
                    let match_set: BTreeSet<usize> = selected.iter().copied().collect();
                    let mut emitted: BTreeSet<usize> = BTreeSet::new();
                    let mut last_line: isize = -2;
                    for &idx_m in selected {
                        let start = idx_m.saturating_sub(params.context_lines);
                        let end = (idx_m + params.context_lines).min(hit.lines.len() - 1);
                        if last_line >= 0 && (start as isize) > last_line + 1 {
                            output_lines.push(Json::Str("--".to_string()));
                        }
                        for j in start..=end {
                            if !emitted.insert(j) {
                                continue;
                            }
                            let sep = if match_set.contains(&j) { ':' } else { '-' };
                            let clean = hit.lines[j].trim_end_matches('\r');
                            let clipped: String = clean.chars().take(200).collect();
                            output_lines.push(Json::Str(format!("{}{}{}{} {}", rel, sep, j + 1, sep, clipped)));
                            last_line = j as isize;
                        }
                    }
                }
            }

            total_matches_seen = file_end;
            if total_matches_seen >= need_matches {
                has_more = true;
                break;
            }
        }

        batch_start = batch_end;
    }

    let total_lines = output_lines.len();
    Ok(obj([
        ("lines", Json::Arr(output_lines)),
        ("returned_matches", Json::Num(returned_matches as f64)),
        ("total_returned", Json::Num(total_lines as f64)),
        ("files_scanned", Json::Num(total_files_scanned as f64)),
        ("has_more", Json::Bool(has_more)),
    ]))
}

pub fn find_files(root: &Path, rel_base: &Path, pattern: &str, max_results: usize) -> Json {
    let files = walk_files(root, 25_000, 14);
    let mut matches = Vec::new();
    for f in files {
        let rel = f
            .strip_prefix(rel_base)
            .unwrap_or(&f)
            .to_string_lossy()
            .replace('\\', "/");
        if glob_match(pattern, &rel) {
            matches.push(Json::Str(rel));
            if matches.len() >= max_results {
                break;
            }
        }
    }
    obj([("files", Json::Arr(matches))])
}

pub fn build_tree(root: &Path, max_depth: usize, max_entries: usize) -> String {
    let mut lines = Vec::new();
    let mut count = 0usize;
    let mut truncated = false;

    fn walk(
        cur: &Path,
        prefix: &str,
        depth: usize,
        max_depth: usize,
        max_entries: usize,
        lines: &mut Vec<String>,
        count: &mut usize,
        truncated: &mut bool,
    ) {
        if depth > max_depth || *truncated {
            return;
        }
        let Ok(rd) = fs::read_dir(cur) else { return };
        let mut entries: Vec<(String, PathBuf, bool)> = Vec::new();
        for e in rd.flatten() {
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            let name = e.file_name().to_string_lossy().to_string();
            let is_dir = ft.is_dir();
            if is_dir && should_skip_dir(&name) {
                continue;
            }
            entries.push((name, e.path(), is_dir));
        }
        entries.sort_by(|a, b| match (a.2, b.2) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.0.to_ascii_lowercase().cmp(&b.0.to_ascii_lowercase()),
        });
        let len = entries.len();
        for (i, (name, full, is_dir)) in entries.into_iter().enumerate() {
            if *count >= max_entries {
                *truncated = true;
                return;
            }
            let is_last = i + 1 == len;
            let connector = if is_last { "└── " } else { "├── " };
            *count += 1;
            if is_dir {
                lines.push(format!("{}{}{}/", prefix, connector, name));
                if depth < max_depth {
                    let next_prefix = format!("{}{}", prefix, if is_last { "    " } else { "│   " });
                    walk(&full, &next_prefix, depth + 1, max_depth, max_entries, lines, count, truncated);
                }
            } else {
                let size_str = match fs::metadata(&full) {
                    Ok(m) => {
                        let sz = m.len();
                        if sz >= 1024 {
                            format!(" ({:.1} KB)", sz as f64 / 1024.0)
                        } else {
                            format!(" ({} B)", sz)
                        }
                    }
                    Err(_) => String::new(),
                };
                lines.push(format!("{}{}{}{}", prefix, connector, name, size_str));
            }
        }
    }

    walk(root, "", 1, max_depth, max_entries, &mut lines, &mut count, &mut truncated);
    if truncated {
        lines.push(format!("... (truncated at {} entries)", max_entries));
    }
    if lines.is_empty() {
        "(empty)".to_string()
    } else {
        lines.join("\n")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("fxckmcp_search_test_{}_{}", label, nanos));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn extract_lines(val: &Json) -> Vec<String> {
        let Some(Json::Arr(arr)) = val.get("lines") else {
            return Vec::new();
        };
        arr.iter()
            .filter_map(|item| item.as_str().map(|s| s.to_string()))
            .collect()
    }

    #[test]
    fn deterministic_parallel_search_and_pagination() {
        let dir = make_temp_dir("det");
        for i in 0..40 {
            let file = dir.join(format!("file_{:02}.txt", i));
            let content = format!(
                "before_{i}\nneedle_hit_{i}_a\nmiddle_{i}\nneedle_hit_{i}_b\nafter_{i}\n"
            );
            fs::write(&file, content).unwrap();
        }

        let first = run_search(&SearchParams {
            root: dir.clone(),
            rel_base: dir.clone(),
            query: "needle_hit_".to_string(),
            regex: false,
            case_insensitive: false,
            file_pattern: None,
            max_results: 15,
            context_lines: 0,
            offset: 0,
        })
        .unwrap();
        let first_lines = extract_lines(&first);
        assert_eq!(first_lines.len(), 15);
        assert_eq!(first.get("returned_matches").and_then(|v| v.as_i64()), Some(15));
        assert_eq!(first.get("has_more").and_then(|v| v.as_bool()), Some(true));

        // Repeat multiple times to ensure determinism across parallel batches
        for _ in 0..5 {
            let again = run_search(&SearchParams {
                root: dir.clone(),
                rel_base: dir.clone(),
                query: "needle_hit_".to_string(),
                regex: false,
                case_insensitive: false,
                file_pattern: None,
                max_results: 15,
                context_lines: 0,
                offset: 0,
            })
            .unwrap();
            assert_eq!(extract_lines(&again), first_lines);
        }

        // Page 2 with offset=15
        let second = run_search(&SearchParams {
            root: dir.clone(),
            rel_base: dir.clone(),
            query: "needle_hit_".to_string(),
            regex: false,
            case_insensitive: false,
            file_pattern: None,
            max_results: 15,
            context_lines: 0,
            offset: 15,
        })
        .unwrap();
        let second_lines = extract_lines(&second);
        assert_eq!(second_lines.len(), 15);
        assert_eq!(second.get("has_more").and_then(|v| v.as_bool()), Some(true));
        assert_ne!(first_lines[0], second_lines[0]);
        assert!(first_lines[0].starts_with("file_00.txt:2:"));
        assert!(second_lines[0].starts_with("file_07.txt:4:"));

        // Final page
        let tail = run_search(&SearchParams {
            root: dir.clone(),
            rel_base: dir.clone(),
            query: "needle_hit_".to_string(),
            regex: false,
            case_insensitive: false,
            file_pattern: None,
            max_results: 20,
            context_lines: 0,
            offset: 70,
        })
        .unwrap();
        assert_eq!(tail.get("returned_matches").and_then(|v| v.as_i64()), Some(10));
        assert_eq!(tail.get("has_more").and_then(|v| v.as_bool()), Some(false));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn context_blocks_preserve_complete_after_context() {
        let dir = make_temp_dir("ctx");
        fs::write(
            dir.join("a.txt"),
            "line1\nMATCH_ONE\nline3\nline4\nline5\nMATCH_TWO\nline7\n",
        )
        .unwrap();

        let res = run_search(&SearchParams {
            root: dir.clone(),
            rel_base: dir.clone(),
            query: "MATCH_".to_string(),
            regex: false,
            case_insensitive: false,
            file_pattern: None,
            max_results: 1,
            context_lines: 1,
            offset: 0,
        })
        .unwrap();
        let lines = extract_lines(&res);
        // Should contain before-context (line1), match (MATCH_ONE), AND after-context (line3)
        assert_eq!(lines.len(), 3);
        assert!(lines[0].contains("a.txt-1- line1"));
        assert!(lines[1].contains("a.txt:2: MATCH_ONE"));
        assert!(lines[2].contains("a.txt-3- line3"));
        assert_eq!(res.get("returned_matches").and_then(|v| v.as_i64()), Some(1));
        assert_eq!(res.get("has_more").and_then(|v| v.as_bool()), Some(true));

        let _ = fs::remove_dir_all(&dir);
    }
}

