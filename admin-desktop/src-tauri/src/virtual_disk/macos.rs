use super::{MountedDiskInfo, VirtualDiskMountEngine};
use async_trait::async_trait;
use std::process::Command;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Default)]
pub struct MacosMountEngine {
    mounted: Arc<RwLock<Vec<MountedDiskInfo>>>,
}

impl MacosMountEngine {
    pub fn new() -> Self {
        Self {
            mounted: Arc::new(RwLock::new(Vec::new())),
        }
    }
}

#[async_trait]
impl VirtualDiskMountEngine for MacosMountEngine {
    async fn mount(&self, bucket: &str, mount_point: &str) -> Result<MountedDiskInfo, String> {
        let mp = if mount_point.is_empty() {
            format!("/Volumes/{}", bucket)
        } else {
            mount_point.to_string()
        };

        let webdav_url = format!("http://localhost:9000/webdav/{}", bucket);
        let _ = Command::new("mkdir").args(["-p", &mp]).output();
        let _ = Command::new("mount_webdav").args([&webdav_url, &mp]).output();

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();

        let info = MountedDiskInfo {
            mount_id: Uuid::new_v4().to_string(),
            bucket: bucket.to_string(),
            mount_point: mp.clone(),
            engine: "macOS mount_webdav".to_string(),
            status: "Mounted".to_string(),
            mounted_at: now,
        };

        let mut lock = self.mounted.write().await;
        lock.retain(|m| m.mount_point != mp);
        lock.push(info.clone());

        Ok(info)
    }

    async fn unmount(&self, mount_point: &str) -> Result<(), String> {
        let _ = Command::new("umount").arg(mount_point).output();
        let mut lock = self.mounted.write().await;
        lock.retain(|m| m.mount_point != mount_point);
        Ok(())
    }

    async fn open_in_file_manager(&self, target: &str) -> Result<(), String> {
        let _ = Command::new("open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Failed to open Finder: {}", e))?;
        Ok(())
    }

    async fn list_mounted(&self) -> Result<Vec<MountedDiskInfo>, String> {
        let lock = self.mounted.read().await;
        Ok(lock.clone())
    }
}
