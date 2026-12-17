use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Arc;
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;
use tokio::time::sleep;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EngineConfig {
    pub port: u16,
    pub bind_addr: String,
    pub storage_root: String,
    pub skip_auth: bool,
    pub log_level: String,
    pub auto_start: bool,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            port: 9000,
            bind_addr: "0.0.0.0".to_string(),
            storage_root: "./data".to_string(),
            skip_auth: false,
            log_level: "info".to_string(),
            auto_start: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EngineStatus {
    pub state: String, // "stopped" | "starting" | "running" | "error"
    pub pid: Option<u32>,
    pub port: u16,
    pub storage_root: String,
    pub error_message: Option<String>,
    pub uptime_seconds: u64,
}

pub struct SupervisorState {
    pub child: Option<Child>,
    pub config: EngineConfig,
    pub state: String,
    pub pid: Option<u32>,
    pub error_message: Option<String>,
    pub start_time: Option<Instant>,
    pub logs: Vec<String>,
}

pub struct ClusterSupervisor {
    inner: Arc<Mutex<SupervisorState>>,
}

use std::sync::OnceLock;

static GLOBAL_SUPERVISOR: OnceLock<Arc<ClusterSupervisor>> = OnceLock::new();

impl ClusterSupervisor {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(SupervisorState {
                child: None,
                config: EngineConfig::default(),
                state: "stopped".to_string(),
                pid: None,
                error_message: None,
                start_time: None,
                logs: Vec::new(),
            })),
        }
    }

    pub fn global() -> Arc<ClusterSupervisor> {
        GLOBAL_SUPERVISOR.get_or_init(|| Arc::new(ClusterSupervisor::new())).clone()
    }

    /// Background health monitoring loop
    pub fn start_monitor(&self) {
        let inner = self.inner.clone();
        tauri::async_runtime::spawn(async move {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(2))
                .build()
                .unwrap_or_default();

            loop {
                let (is_running, port) = {
                    let state = inner.lock().await;
                    (state.state == "running", state.config.port)
                };

                if is_running {
                    let url = format!("http://127.0.0.1:{}/admin/api/status", port);
                    let res = client.get(&url).send().await;
                    if res.is_err() {
                        // Mark error if unresponsive
                        let mut state = inner.lock().await;
                        if state.state == "running" {
                            // Check if child actually exited
                            if let Some(ref mut child) = state.child {
                                if let Ok(Some(status)) = child.try_wait() {
                                    state.state = "stopped".to_string();
                                    state.error_message = Some(format!("Process exited with status: {}", status));
                                    state.child = None;
                                    state.pid = None;
                                }
                            }
                        }
                    }
                }
                sleep(Duration::from_secs(3)).await;
            }
        });
    }

    /// Starts the S3 backend engine process
    pub async fn start_engine(&self, config: EngineConfig) -> Result<EngineStatus, String> {
        let mut state = self.inner.lock().await;

        if state.state == "running" || state.state == "starting" {
            return Ok(EngineStatus {
                state: state.state.clone(),
                pid: state.pid,
                port: state.config.port,
                storage_root: state.config.storage_root.clone(),
                error_message: state.error_message.clone(),
                uptime_seconds: state.start_time.map(|t| t.elapsed().as_secs()).unwrap_or(0),
            });
        }

        state.state = "starting".to_string();
        state.config = config.clone();
        state.error_message = None;

        // Determine workspace root (parent of admin-desktop)
        let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let workspace_root = manifest_dir
            .parent()
            .and_then(|p| p.parent())
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| {
                std::env::current_dir().unwrap_or_else(|_| manifest_dir.clone())
            });

        // Check if pre-compiled binary exists in target/debug or target/release or current dir
        let debug_bin = workspace_root.join("target").join("debug").join("ShardedMonolith.exe");
        let release_bin = workspace_root.join("target").join("release").join("ShardedMonolith.exe");
        let unix_debug_bin = workspace_root.join("target").join("debug").join("ShardedMonolith");
        let unix_release_bin = workspace_root.join("target").join("release").join("ShardedMonolith");

        let current_exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(|p| p.to_path_buf()));
        let exe_dir_bin = current_exe_dir.as_ref().map(|d| d.join("ShardedMonolith.exe"));
        let exe_dir_unix = current_exe_dir.as_ref().map(|d| d.join("ShardedMonolith"));

        let mut cmd = if let Some(ref p) = exe_dir_bin.filter(|p| p.exists()) {
            Command::new(p)
        } else if let Some(ref p) = exe_dir_unix.filter(|p| p.exists()) {
            Command::new(p)
        } else if release_bin.exists() {
            Command::new(release_bin)
        } else if debug_bin.exists() {
            Command::new(debug_bin)
        } else if unix_release_bin.exists() {
            Command::new(unix_release_bin)
        } else if unix_debug_bin.exists() {
            Command::new(unix_debug_bin)
        } else {
            let mut c = Command::new("cargo");
            c.arg("run").arg("--bin").arg("ShardedMonolith");
            c
        };

        cmd.current_dir(&workspace_root);
        cmd.env("PORT", config.port.to_string());
        cmd.env("STORAGE_ROOT", &config.storage_root);
        if config.skip_auth {
            cmd.env("SKIP_AUTH", "1");
        } else {
            cmd.env("SKIP_AUTH", "0");
        }
        cmd.env("RUST_LOG", &config.log_level);

        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());

        match cmd.spawn() {
            Ok(mut child) => {
                let pid = child.id();
                state.pid = pid;
                state.start_time = Some(Instant::now());

                // Capture stdout
                let logs_ref = self.inner.clone();
                if let Some(stdout) = child.stdout.take() {
                    let mut reader = BufReader::new(stdout).lines();
                    tauri::async_runtime::spawn(async move {
                        while let Ok(Some(line)) = reader.next_line().await {
                            let mut st = logs_ref.lock().await;
                            st.logs.push(format!("[OUT] {}", line));
                            if st.logs.len() > 2000 {
                                st.logs.remove(0);
                            }
                        }
                    });
                }

                // Capture stderr
                let logs_ref_err = self.inner.clone();
                if let Some(stderr) = child.stderr.take() {
                    let mut reader = BufReader::new(stderr).lines();
                    tauri::async_runtime::spawn(async move {
                        while let Ok(Some(line)) = reader.next_line().await {
                            let mut st = logs_ref_err.lock().await;
                            st.logs.push(format!("[ERR] {}", line));
                            if st.logs.len() > 2000 {
                                st.logs.remove(0);
                            }
                        }
                    });
                }

                state.child = Some(child);

                // Wait up to 10 seconds for the server port to be ready
                let port = config.port;
                let client = reqwest::Client::builder()
                    .timeout(Duration::from_millis(500))
                    .build()
                    .unwrap_or_default();

                let inner_clone = self.inner.clone();
                tauri::async_runtime::spawn(async move {
                    let url = format!("http://127.0.0.1:{}/admin/api/status", port);
                    let mut is_up = false;
                    for _ in 0..30 {
                        sleep(Duration::from_millis(300)).await;
                        if client.get(&url).send().await.is_ok() {
                            is_up = true;
                            break;
                        }
                    }
                    let mut st = inner_clone.lock().await;
                    if is_up {
                        st.state = "running".to_string();
                    } else if st.state == "starting" {
                        st.state = "error".to_string();
                        st.error_message = Some("Timeout waiting for S3 gateway to respond".to_string());
                    }
                });

                Ok(EngineStatus {
                    state: "starting".to_string(),
                    pid,
                    port: config.port,
                    storage_root: config.storage_root,
                    error_message: None,
                    uptime_seconds: 0,
                })
            }
            Err(e) => {
                state.state = "error".to_string();
                let err = format!("Failed to spawn S3 Engine: {}", e);
                state.error_message = Some(err.clone());
                Err(err)
            }
        }
    }

    /// Stops the S3 backend engine process
    pub async fn stop_engine(&self) -> Result<(), String> {
        let mut state = self.inner.lock().await;
        if let Some(mut child) = state.child.take() {
            let _ = child.kill().await;
        }
        state.state = "stopped".to_string();
        state.pid = None;
        state.start_time = None;
        state.logs.push("[SYSTEM] S3 Storage Engine stopped.".to_string());
        Ok(())
    }

    /// Fetches current status
    pub async fn get_status(&self) -> EngineStatus {
        let state = self.inner.lock().await;
        EngineStatus {
            state: state.state.clone(),
            pid: state.pid,
            port: state.config.port,
            storage_root: state.config.storage_root.clone(),
            error_message: state.error_message.clone(),
            uptime_seconds: state.start_time.map(|t| t.elapsed().as_secs()).unwrap_or(0),
        }
    }

    /// Fetches captured logs since a specific line index
    pub async fn get_logs(&self, since: usize) -> Vec<String> {
        let state = self.inner.lock().await;
        if since >= state.logs.len() {
            Vec::new()
        } else {
            state.logs[since..].to_vec()
        }
    }

    /// Cleanup on desktop window close
    pub async fn shutdown(&self) {
        let mut state = self.inner.lock().await;
        if let Some(mut child) = state.child.take() {
            let _ = child.kill().await;
        }
        state.state = "stopped".to_string();
    }
}
