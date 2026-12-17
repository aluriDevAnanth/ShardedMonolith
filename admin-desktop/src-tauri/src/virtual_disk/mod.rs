use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MountedDiskInfo {
    pub mount_id: String,
    pub bucket: String,
    pub mount_point: String,
    pub engine: String,
    pub status: String,
    pub mounted_at: u64,
}

#[async_trait]
pub trait VirtualDiskMountEngine: Send + Sync {
    async fn mount(&self, bucket: &str, mount_point: &str) -> Result<MountedDiskInfo, String>;
    async fn unmount(&self, mount_point: &str) -> Result<(), String>;
    async fn open_in_file_manager(&self, target: &str) -> Result<(), String>;
    async fn list_mounted(&self) -> Result<Vec<MountedDiskInfo>, String>;
}

pub mod windows;
pub mod macos;
pub mod linux;

pub fn get_platform_mount_engine() -> Box<dyn VirtualDiskMountEngine> {
    #[cfg(target_os = "windows")]
    {
        Box::new(windows::WindowsMountEngine::new())
    }
    #[cfg(target_os = "macos")]
    {
        Box::new(macos::MacosMountEngine::new())
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        Box::new(linux::LinuxMountEngine::new())
    }
}
