use super::{MountedDiskInfo, VirtualDiskMountEngine};
use async_trait::async_trait;
use std::process::Command;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Default)]
pub struct WindowsMountEngine {
    mounted: Arc<RwLock<Vec<MountedDiskInfo>>>,
}

impl WindowsMountEngine {
    pub fn new() -> Self {
        Self {
            mounted: Arc::new(RwLock::new(Vec::new())),
        }
    }
}

#[async_trait]
impl VirtualDiskMountEngine for WindowsMountEngine {
    async fn mount(&self, bucket: &str, mount_point: &str) -> Result<MountedDiskInfo, String> {
        let drive = mount_point.trim();

        // 1. Resolve local bucket directory
        let clean_bucket = bucket.trim_matches(|c| c == '/' || c == '\\');
        let root_path = if let Ok(sr) = std::env::var("STORAGE_ROOT") {
            std::path::PathBuf::from(sr)
        } else {
            let candidates = [
                std::path::PathBuf::from("data"),
                std::path::PathBuf::from("../data"),
                std::path::PathBuf::from(r"C:\my\gitt\ShardedMonolith\data"),
            ];
            candidates
                .into_iter()
                .find(|p| p.exists())
                .unwrap_or_else(|| std::path::PathBuf::from("data"))
        };
        let local_path = root_path.join(clean_bucket);
        let _ = std::fs::create_dir_all(&local_path);
        let abs_path = std::fs::canonicalize(&local_path).unwrap_or_else(|_| {
            std::env::current_dir().unwrap_or_default().join(&local_path)
        });
        let path_str = abs_path.to_string_lossy().to_string();
        let clean_path = path_str.trim_start_matches(r"\\?\").to_string();

        // Ensure drive is free from previous dead mappings
        let _ = Command::new("subst").args([drive, "/d"]).output();
        let _ = Command::new("net").args(["use", drive, "/delete", "/y"]).output();

        // Primary: Windows Local Drive Subsystem (subst)
        let subst_out = Command::new("subst")
            .args([drive, &clean_path])
            .output();

        let (status, engine) = match subst_out {
            Ok(so) if so.status.success() => (
                "Mounted (Local Subsystem)".to_string(),
                "Windows Local Drive Subsystem".to_string(),
            ),
            _ => {
                // Secondary Fallback: WebDAV redirector
                let port = std::env::var("PORT").unwrap_or_else(|_| "9000".to_string());
                let webdav_url = format!("http://localhost:{}/webdav/{}", port, bucket);
                let _ = Command::new("net").args(["start", "WebClient"]).output();

                let output = Command::new("net")
                    .args(["use", drive, &webdav_url, "/persistent:no"])
                    .output();

                match output {
                    Ok(o) if o.status.success() => (
                        "Mounted (WebDAV)".to_string(),
                        "Windows WebDAV Mini-Redirector".to_string(),
                    ),
                    Ok(o) => {
                        let err = String::from_utf8_lossy(&o.stderr);
                        return Err(format!("Mount failed: {}", err.trim()));
                    }
                    Err(e) => return Err(format!("Execution failed: {}", e)),
                }
            }
        };

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();

        let info = MountedDiskInfo {
            mount_id: Uuid::new_v4().to_string(),
            bucket: bucket.to_string(),
            mount_point: drive.to_string(),
            engine,
            status,
            mounted_at: now,
        };

        let mut lock = self.mounted.write().await;
        lock.retain(|m| m.mount_point != drive);
        lock.push(info.clone());

        Ok(info)
    }

    async fn unmount(&self, mount_point: &str) -> Result<(), String> {
        let drive = mount_point.trim();
        let _ = Command::new("net")
            .args(["use", drive, "/delete", "/y"])
            .output();
        let _ = Command::new("subst")
            .args([drive, "/d"])
            .output();

        let mut lock = self.mounted.write().await;
        lock.retain(|m| m.mount_point != drive);
        Ok(())
    }

    async fn open_in_file_manager(&self, target: &str) -> Result<(), String> {
        let formatted = if target.len() >= 2 && target.chars().nth(1) == Some(':') {
            format!("{}\\", &target[..2])
        } else {
            target.to_string()
        };

        let _ = Command::new("explorer.exe")
            .arg(&formatted)
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {}", e))?;
        Ok(())
    }

    async fn list_mounted(&self) -> Result<Vec<MountedDiskInfo>, String> {
        let lock = self.mounted.read().await;
        Ok(lock.clone())
    }
}
