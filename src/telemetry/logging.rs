use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::mpsc::{self, UnboundedReceiver, UnboundedSender};

/// Standard logging severity levels
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum LogLevel {
    Trace,
    Debug,
    Info,
    Warn,
    Error,
}

impl std::fmt::Display for LogLevel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LogLevel::Trace => write!(f, "TRACE"),
            LogLevel::Debug => write!(f, "DEBUG"),
            LogLevel::Info => write!(f, "INFO"),
            LogLevel::Warn => write!(f, "WARN"),
            LogLevel::Error => write!(f, "ERROR"),
        }
    }
}

impl std::str::FromStr for LogLevel {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_uppercase().as_str() {
            "TRACE" => Ok(LogLevel::Trace),
            "DEBUG" => Ok(LogLevel::Debug),
            "INFO" => Ok(LogLevel::Info),
            "WARN" | "WARNING" => Ok(LogLevel::Warn),
            "ERROR" => Ok(LogLevel::Error),
            other => Err(format!("Unknown log level: {}", other)),
        }
    }
}

/// Unified log entry stored in SQLite, fractured files, and transmitted to UI
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogRecord {
    pub id: Option<i64>,
    pub timestamp: u64,
    pub iso_time: String,
    pub level: String,
    pub target: String,
    pub message: String,
    pub bucket: Option<String>,
    pub client_ip: Option<String>,
    pub status_code: Option<u16>,
    pub duration_ms: Option<f64>,
    pub metadata: serde_json::Value,
}

/// Query parameters for SQLite lazy datatable
#[derive(Debug, Clone, Default, Deserialize)]
pub struct LogDbQuery {
    pub level: Option<String>,
    pub target: Option<String>,
    pub bucket: Option<String>,
    pub search: Option<String>,
    pub start_time: Option<u64>,
    pub end_time: Option<u64>,
    pub sort_by: Option<String>,     // "timestamp", "level", "target", "duration_ms", "status_code"
    pub sort_order: Option<String>,  // "asc", "desc"
    pub page: Option<usize>,
    pub page_size: Option<usize>,
}

/// Paginated SQLite log query response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogDbQueryResult {
    pub total: usize,
    pub page: usize,
    pub page_size: usize,
    pub logs: Vec<LogRecord>,
}

/// Fractured log file item
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogFileInfo {
    pub relative_path: String,
    pub file_name: String,
    pub date: String,
    pub size_bytes: u64,
    pub modified_at: u64,
}

static GLOBAL_LOGGING: OnceLock<Arc<LoggingEngine>> = OnceLock::new();

/// Enterprise Logging Engine managing Console, SQLite DB, and Fractured File logging.
pub struct LoggingEngine {
    #[allow(dead_code)]
    storage_root: PathBuf,
    #[allow(dead_code)]
    db_path: PathBuf,
    files_dir: PathBuf,
    sender: UnboundedSender<LogRecord>,
    active_part: AtomicUsize,
    current_file_path: Arc<RwLock<PathBuf>>,
    db_conn: Arc<Mutex<Connection>>,
}

impl LoggingEngine {
    /// Initializes logging under `<storage_root>/SM_logging`
    pub fn init(storage_root: &Path) -> Arc<Self> {
        let logging_root = storage_root.join("SM_logging");
        let db_dir = logging_root.join("db");
        let files_dir = logging_root.join("files");

        let _ = fs::create_dir_all(&db_dir);
        let _ = fs::create_dir_all(&files_dir);

        let db_path = db_dir.join("audit_logs.db");
        let conn = Connection::open(&db_path).expect("Failed to initialize SQLite audit_logs.db");

        // Initialize schema with WAL mode for high concurrency
        let _ = conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             CREATE TABLE IF NOT EXISTS audit_logs (
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 timestamp INTEGER NOT NULL,
                 iso_time TEXT NOT NULL,
                 level TEXT NOT NULL,
                 target TEXT NOT NULL,
                 message TEXT NOT NULL,
                 bucket TEXT,
                 client_ip TEXT,
                 status_code INTEGER,
                 duration_ms REAL,
                 metadata_json TEXT
             );
             CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON audit_logs(timestamp DESC);
             CREATE INDEX IF NOT EXISTS idx_logs_level ON audit_logs(level);
             CREATE INDEX IF NOT EXISTS idx_logs_target ON audit_logs(target);
             CREATE INDEX IF NOT EXISTS idx_logs_bucket ON audit_logs(bucket);"
        );

        let (tx, rx) = mpsc::unbounded_channel::<LogRecord>();

        let today = format_date_utc(SystemTime::now());
        let date_dir = files_dir.join(&today);
        let _ = fs::create_dir_all(&date_dir);
        let initial_part = 1;
        let initial_file = date_dir.join(format!("log-{}-part{:03}.log", today, initial_part));

        let engine = Arc::new(Self {
            storage_root: storage_root.to_path_buf(),
            db_path: db_path.clone(),
            files_dir: files_dir.clone(),
            sender: tx,
            active_part: AtomicUsize::new(initial_part),
            current_file_path: Arc::new(RwLock::new(initial_file)),
            db_conn: Arc::new(Mutex::new(conn)),
        });

        // Spawn background worker for batched SQLite writes and fractured file appending
        let engine_clone = engine.clone();
        tokio::spawn(async move {
            engine_clone.run_worker(rx).await;
        });

        let _ = GLOBAL_LOGGING.set(engine.clone());
        engine
    }

    /// Returns the global logging engine instance
    pub fn global() -> Arc<Self> {
        GLOBAL_LOGGING
            .get()
            .cloned()
            .unwrap_or_else(|| Self::init(Path::new("./data")))
    }

    /// Asynchronous queue background worker
    async fn run_worker(&self, mut rx: UnboundedReceiver<LogRecord>) {
        let mut buffer: Vec<LogRecord> = Vec::with_capacity(128);
        let mut ticker = tokio::time::interval(Duration::from_millis(100));

        loop {
            tokio::select! {
                Some(record) = rx.recv() => {
                    buffer.push(record);
                    if buffer.len() >= 100 {
                        self.flush_buffer(&mut buffer);
                    }
                }
                _ = ticker.tick() => {
                    if !buffer.is_empty() {
                        self.flush_buffer(&mut buffer);
                    }
                }
            }
        }
    }

    /// Flushes queued records to SQLite DB and Fractured Log Files
    fn flush_buffer(&self, buffer: &mut Vec<LogRecord>) {
        if buffer.is_empty() {
            return;
        }

        // 1. Batch insert into SQLite DB
        if let Ok(mut conn) = self.db_conn.lock() {
            if let Ok(tx) = conn.transaction() {
                for rec in buffer.iter() {
                    let meta_str = rec.metadata.to_string();
                    let _ = tx.execute(
                        "INSERT INTO audit_logs (timestamp, iso_time, level, target, message, bucket, client_ip, status_code, duration_ms, metadata_json)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                        params![
                            rec.timestamp as i64,
                            rec.iso_time,
                            rec.level,
                            rec.target,
                            rec.message,
                            rec.bucket,
                            rec.client_ip,
                            rec.status_code,
                            rec.duration_ms,
                            meta_str,
                        ],
                    );
                }
                let _ = tx.commit();
            }
        }

        // 2. Append to Fractured File
        self.append_to_fractured_file(buffer);

        buffer.clear();
    }

    /// Appends lines to active fractured file, rotating if file exceeds 5MB or upon new date
    fn append_to_fractured_file(&self, records: &[LogRecord]) {
        let today = format_date_utc(SystemTime::now());
        let date_dir = self.files_dir.join(&today);
        let _ = fs::create_dir_all(&date_dir);

        let mut current_path = {
            let read_lock = self.current_file_path.read().unwrap();
            read_lock.clone()
        };

        // Check if day rolled over or file size >= 5MB
        let should_rotate = match fs::metadata(&current_path) {
            Ok(meta) => {
                let size = meta.len();
                let parent_dir = current_path.parent();
                let is_different_day = parent_dir != Some(&date_dir);
                size >= 5 * 1024 * 1024 || is_different_day
            }
            Err(_) => false,
        };

        if should_rotate {
            let next_part = self.active_part.fetch_add(1, Ordering::SeqCst) + 1;
            let new_path = date_dir.join(format!("log-{}-part{:03}.log", today, next_part));
            let mut write_lock = self.current_file_path.write().unwrap();
            *write_lock = new_path.clone();
            current_path = new_path;
        }

        if let Ok(mut file) = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&current_path)
        {
            for rec in records {
                let line = format!(
                    "[{}] [{}] [{}] {}{}{}\n",
                    rec.iso_time,
                    rec.level,
                    rec.target,
                    rec.message,
                    rec.bucket.as_ref().map(|b| format!(" (bucket: {})", b)).unwrap_or_default(),
                    rec.status_code.map(|s| format!(" -> {}", s)).unwrap_or_default()
                );
                let _ = file.write_all(line.as_bytes());
            }
            let _ = file.flush();
        }
    }

    /// Records an event across Console, SQLite DB, and Fractured Files
    pub fn record(
        &self,
        level: LogLevel,
        target: &str,
        message: &str,
        bucket: Option<&str>,
        client_ip: Option<&str>,
        status_code: Option<u16>,
        duration_ms: Option<f64>,
        metadata: Option<serde_json::Value>,
    ) {
        let now = SystemTime::now();
        let timestamp = now.duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let iso_time = format_iso_timestamp(now);

        // 1. Instant Formatted Console Output
        let color_code = match level {
            LogLevel::Trace => "\x1b[90m",  // Gray
            LogLevel::Debug => "\x1b[36m",  // Cyan
            LogLevel::Info  => "\x1b[32m",  // Green
            LogLevel::Warn  => "\x1b[33m",  // Yellow
            LogLevel::Error => "\x1b[31m",  // Red
        };
        let reset_code = "\x1b[0m";

        println!(
            "{}[{}] [{}] [{}] {}{}{}",
            color_code,
            iso_time,
            level,
            target,
            message,
            status_code.map(|s| format!(" [{}]", s)).unwrap_or_default(),
            reset_code
        );

        let record = LogRecord {
            id: None,
            timestamp,
            iso_time,
            level: level.to_string(),
            target: target.to_string(),
            message: message.to_string(),
            bucket: bucket.map(|s| s.to_string()),
            client_ip: client_ip.map(|s| s.to_string()),
            status_code,
            duration_ms,
            metadata: metadata.unwrap_or_else(|| serde_json::json!({})),
        };

        // 2. Dispatch to non-blocking worker queue
        let _ = self.sender.send(record);
    }

    /// Convenience helpers
    pub fn info(&self, target: &str, message: &str) {
        self.record(LogLevel::Info, target, message, None, None, None, None, None);
    }

    pub fn warn(&self, target: &str, message: &str) {
        self.record(LogLevel::Warn, target, message, None, None, None, None, None);
    }

    pub fn error(&self, target: &str, message: &str) {
        self.record(LogLevel::Error, target, message, None, None, None, None, None);
    }

    pub fn debug(&self, target: &str, message: &str) {
        self.record(LogLevel::Debug, target, message, None, None, None, None, None);
    }

    /// Queries SQLite database with flexible sorting, filtering, and lazy pagination
    pub fn query_db_logs(&self, query: LogDbQuery) -> Result<LogDbQueryResult, String> {
        let conn = self.db_conn.lock().map_err(|e| e.to_string())?;

        let mut where_clauses: Vec<String> = Vec::new();
        let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

        if let Some(ref lvl) = query.level {
            if !lvl.is_empty() && lvl.to_uppercase() != "ALL" {
                where_clauses.push("level = ?".to_string());
                params_vec.push(Box::new(lvl.to_uppercase()));
            }
        }

        if let Some(ref tgt) = query.target {
            if !tgt.is_empty() && tgt.to_uppercase() != "ALL" {
                where_clauses.push("target = ?".to_string());
                params_vec.push(Box::new(tgt.clone()));
            }
        }

        if let Some(ref bkt) = query.bucket {
            if !bkt.is_empty() && bkt != "ALL" {
                where_clauses.push("bucket = ?".to_string());
                params_vec.push(Box::new(bkt.clone()));
            }
        }

        if let Some(ref term) = query.search {
            if !term.trim().is_empty() {
                where_clauses.push("(message LIKE ? OR target LIKE ? OR bucket LIKE ?)".to_string());
                let wildcard = format!("%{}%", term.trim());
                params_vec.push(Box::new(wildcard.clone()));
                params_vec.push(Box::new(wildcard.clone()));
                params_vec.push(Box::new(wildcard));
            }
        }

        if let Some(st) = query.start_time {
            where_clauses.push("timestamp >= ?".to_string());
            params_vec.push(Box::new(st as i64));
        }

        if let Some(et) = query.end_time {
            where_clauses.push("timestamp <= ?".to_string());
            params_vec.push(Box::new(et as i64));
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        // Count total matching rows
        let count_sql = format!("SELECT COUNT(*) FROM audit_logs {}", where_sql);
        let params_slice: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();

        let total: usize = conn
            .query_row(&count_sql, rusqlite::params_from_iter(params_slice.iter().copied()), |row| {
                row.get(0)
            })
            .unwrap_or(0);

        // Sorting
        let sort_col = match query.sort_by.as_deref() {
            Some("level") => "level",
            Some("target") => "target",
            Some("status_code") => "status_code",
            Some("duration_ms") => "duration_ms",
            _ => "timestamp",
        };
        let sort_dir = match query.sort_order.as_deref() {
            Some("asc") | Some("ASC") => "ASC",
            _ => "DESC",
        };

        // Pagination
        let page = query.page.unwrap_or(1).max(1);
        let page_size = query.page_size.unwrap_or(50).clamp(1, 500);
        let offset = (page - 1) * page_size;

        let query_sql = format!(
            "SELECT id, timestamp, iso_time, level, target, message, bucket, client_ip, status_code, duration_ms, metadata_json
             FROM audit_logs {}
             ORDER BY {} {}, id DESC
             LIMIT {} OFFSET {}",
            where_sql, sort_col, sort_dir, page_size, offset
        );

        let mut stmt = conn.prepare(&query_sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(rusqlite::params_from_iter(params_slice.iter().copied()), |row| {
                let id: i64 = row.get(0)?;
                let timestamp: i64 = row.get(1)?;
                let iso_time: String = row.get(2)?;
                let level: String = row.get(3)?;
                let target: String = row.get(4)?;
                let message: String = row.get(5)?;
                let bucket: Option<String> = row.get(6)?;
                let client_ip: Option<String> = row.get(7)?;
                let status_code: Option<u16> = row.get(8)?;
                let duration_ms: Option<f64> = row.get(9)?;
                let meta_str: Option<String> = row.get(10)?;
                let metadata = meta_str
                    .and_then(|s| serde_json::from_str(&s).ok())
                    .unwrap_or_else(|| serde_json::json!({}));

                Ok(LogRecord {
                    id: Some(id),
                    timestamp: timestamp as u64,
                    iso_time,
                    level,
                    target,
                    message,
                    bucket,
                    client_ip,
                    status_code,
                    duration_ms,
                    metadata,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut logs = Vec::new();
        for r in rows {
            if let Ok(rec) = r {
                logs.push(rec);
            }
        }

        Ok(LogDbQueryResult {
            total,
            page,
            page_size,
            logs,
        })
    }

    /// Lists all fractured log files on disk under `<storage_root>/SM_logging/files`
    pub fn list_log_files(&self) -> Result<Vec<LogFileInfo>, String> {
        let mut results = Vec::new();
        if !self.files_dir.exists() {
            return Ok(results);
        }

        // Recursively walk date folders
        if let Ok(entries) = fs::read_dir(&self.files_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    let date_str = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
                    if let Ok(file_entries) = fs::read_dir(&path) {
                        for fe in file_entries.flatten() {
                            let f_path = fe.path();
                            if f_path.is_file() && f_path.extension().and_then(|e| e.to_str()) == Some("log") {
                                if let Ok(meta) = fe.metadata() {
                                    let rel = f_path
                                        .strip_prefix(&self.files_dir)
                                        .unwrap_or(&f_path)
                                        .to_string_lossy()
                                        .replace('\\', "/");

                                    let modified = meta
                                        .modified()
                                        .ok()
                                        .and_then(|m| m.duration_since(UNIX_EPOCH).ok())
                                        .map(|d| d.as_secs())
                                        .unwrap_or(0);

                                    results.push(LogFileInfo {
                                        relative_path: rel,
                                        file_name: f_path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string(),
                                        date: date_str.clone(),
                                        size_bytes: meta.len(),
                                        modified_at: modified,
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        results.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(results)
    }

    /// Reads tail lines from a fractured log file with optional substring search
    pub fn read_log_file_tail(
        &self,
        relative_path: &str,
        tail_lines: usize,
        search: Option<&str>,
    ) -> Result<Vec<String>, String> {
        let safe_rel = relative_path.trim_start_matches('/').trim_start_matches('\\');
        let full_path = self.files_dir.join(safe_rel);

        if !full_path.exists() {
            return Err(format!("Log file not found: {}", relative_path));
        }

        let file = File::open(&full_path).map_err(|e| e.to_string())?;
        let reader = BufReader::new(file);

        let mut lines = Vec::new();
        let term = search.map(|s| s.to_lowercase());

        for line_res in reader.lines() {
            if let Ok(line) = line_res {
                if let Some(ref t) = term {
                    if !line.to_lowercase().contains(t) {
                        continue;
                    }
                }
                lines.push(line);
            }
        }

        let count = lines.len();
        let start = count.saturating_sub(tail_lines.clamp(1, 5000));
        Ok(lines[start..].to_vec())
    }

    /// Returns absolute path to a fractured file for streaming downloads
    pub fn get_file_path(&self, relative_path: &str) -> Option<PathBuf> {
        let safe_rel = relative_path.trim_start_matches('/').trim_start_matches('\\');
        let full_path = self.files_dir.join(safe_rel);
        if full_path.exists() && full_path.starts_with(&self.files_dir) {
            Some(full_path)
        } else {
            None
        }
    }
}

/// Helper to format ISO 8601 UTC timestamp
pub fn format_iso_timestamp(time: SystemTime) -> String {
    let dur = time.duration_since(UNIX_EPOCH).unwrap_or_default();
    let total_secs = dur.as_secs();
    let millis = dur.subsec_millis();

    let days = total_secs / 86400;
    let rem_secs = total_secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;

    let (year, month, day) = days_to_ymd(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        year, month, day, hours, minutes, seconds, millis
    )
}

/// Helper to format date YYYY-MM-DD
pub fn format_date_utc(time: SystemTime) -> String {
    let dur = time.duration_since(UNIX_EPOCH).unwrap_or_default();
    let days = dur.as_secs() / 86400;
    let (year, month, day) = days_to_ymd(days);
    format!("{:04}-{:02}-{:02}", year, month, day)
}

/// Gregorian calendar conversion
fn days_to_ymd(days: u64) -> (u32, u32, u32) {
    let z = days as i64 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u32;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y_final = if m <= 2 { y + 1 } else { y };
    (y_final as u32, m, d)
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use uuid::Uuid;

    #[tokio::test]
    pub async fn test_logging_engine() {
        let temp_dir = std::env::temp_dir().join(format!("sharded_logging_test_{}", Uuid::new_v4()));
        let engine = LoggingEngine::init(&temp_dir);

        // Record a variety of logs
        engine.record(
            LogLevel::Info,
            "virtual_disk",
            "Drive S: mounted successfully",
            Some("production-assets"),
            Some("127.0.0.1"),
            Some(200),
            Some(12.5),
            Some(serde_json::json!({ "engine": "windows_webdav", "mount_point": "S:" })),
        );

        engine.record(
            LogLevel::Warn,
            "webdav",
            "WebClient service manual start required",
            Some("SM_logging"),
            Some("127.0.0.1"),
            Some(404),
            Some(1.2),
            None,
        );

        engine.record(
            LogLevel::Error,
            "virtual_disk",
            "System error 67: Network name not found",
            Some("test-bucket"),
            Some("127.0.0.1"),
            Some(500),
            Some(45.0),
            None,
        );

        // Wait brief tick for worker to flush
        tokio::time::sleep(Duration::from_millis(250)).await;

        // Query database logs
        let query_all = engine.query_db_logs(LogDbQuery::default()).expect("Query failed");
        assert_eq!(query_all.total, 3, "Total logs should be 3");

        // Filter by level
        let query_err = engine
            .query_db_logs(LogDbQuery {
                level: Some("ERROR".to_string()),
                ..Default::default()
            })
            .expect("Query failed");
        assert_eq!(query_err.total, 1, "Only 1 ERROR log should exist");
        assert_eq!(query_err.logs[0].level, "ERROR");

        // Filter by search keyword
        let query_search = engine
            .query_db_logs(LogDbQuery {
                search: Some("mounted".to_string()),
                ..Default::default()
            })
            .expect("Query failed");
        assert_eq!(query_search.total, 1);
        assert!(query_search.logs[0].message.contains("Drive S: mounted"));

        // Verify fractured file listing & tail
        let files = engine.list_log_files().expect("List log files failed");
        assert!(!files.is_empty(), "Fractured files should be present");

        let tail = engine
            .read_log_file_tail(&files[0].relative_path, 10, None)
            .expect("Read tail failed");
        assert_eq!(tail.len(), 3, "File should have 3 appended lines");

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
