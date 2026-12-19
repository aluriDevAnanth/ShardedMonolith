use crate::storage::metadata::ObjectMeta;
use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Persistence sync policy for volume writes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum SyncPolicy {
    /// Calls physical disk sync on every file write (standard enterprise strict durability).
    Strict,
    /// Relies on OS page cache write-back (maximum throughput for cloud object storage & single NVMe).
    Async,
}

impl Default for SyncPolicy {
    fn default() -> Self {
        match std::env::var("S3_SYNC_POLICY").as_deref() {
            Ok("strict") | Ok("STRICT") => SyncPolicy::Strict,
            _ => SyncPolicy::Async,
        }
    }
}

/// Manages direct local disk operations with atomic write guarantees, cached directory resolution, and configurable sync durability.
#[derive(Debug, Clone)]
pub struct Volume {
    pub root: PathBuf,
    pub sync_policy: SyncPolicy,
    dir_cache: Arc<RwLock<HashSet<PathBuf>>>,
}

impl Volume {
    /// Creates a new `Volume` rooted at the specified filesystem path with the default sync policy.
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self::with_policy(root, SyncPolicy::default())
    }

    /// Creates a new `Volume` with an explicit sync policy.
    pub fn with_policy(root: impl Into<PathBuf>, sync_policy: SyncPolicy) -> Self {
        Self {
            root: root.into(),
            sync_policy,
            dir_cache: Arc::new(RwLock::new(HashSet::new())),
        }
    }

    /// Fast-path directory existence verification avoiding redundant kernel MFT/directory lock contention.
    fn ensure_dir_cached(&self, dir: &Path) -> io::Result<()> {
        {
            let cache = self.dir_cache.read().unwrap();
            if cache.contains(dir) {
                return Ok(());
            }
        }
        fs::create_dir_all(dir)?;
        let mut cache = self.dir_cache.write().unwrap();
        cache.insert(dir.to_path_buf());
        Ok(())
    }

    /// Atomically writes data to a relative path within the volume root.
    ///
    /// Pipeline:
    /// 1. Ensures parent directory exists using cached directory resolver.
    /// 2. Writes payload to a unique temporary file (`.tmp.<target>.<uuid>`).
    /// 3. Flushes and conditionally invokes `sync_all()` if `SyncPolicy::Strict`.
    /// 4. Drops file handle to release Windows file lock.
    /// 5. Atomically renames temporary file to destination path.
    pub fn write_atomic(&self, relative_path: &Path, data: &[u8]) -> io::Result<()> {
        let target_path = self.root.join(relative_path);

        let parent_dir = target_path
            .parent()
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "Invalid target path"))?;

        self.ensure_dir_cached(parent_dir)?;

        let file_name = target_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file");

        let temp_file_name = format!(".tmp.{}.{}", file_name, Uuid::new_v4());
        let temp_path = parent_dir.join(temp_file_name);

        {
            let mut file = OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&temp_path)?;

            file.write_all(data)?;
            if self.sync_policy == SyncPolicy::Strict {
                file.sync_all()?;
            }
        }

        // Atomic rename on Windows/POSIX
        if let Err(e) = fs::rename(&temp_path, &target_path) {
            // Cleanup temp file on rename failure
            let _ = fs::remove_file(&temp_path);
            return Err(e);
        }

        Ok(())
    }

    /// High-performance direct write without intermediate temp file rename overhead.
    /// Ideal for chunked streaming erasure parts where chunk paths are already unique.
    pub fn write_direct(&self, relative_path: &Path, data: &[u8]) -> io::Result<()> {
        let target_path = self.root.join(relative_path);
        if let Some(parent_dir) = target_path.parent() {
            self.ensure_dir_cached(parent_dir)?;
        }
        let mut file = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .open(&target_path)?;
        file.write_all(data)?;
        if self.sync_policy == SyncPolicy::Strict {
            file.sync_all()?;
        }
        Ok(())
    }

    /// Reads file contents from a relative path within the volume root.
    pub fn read_file(&self, relative_path: &Path) -> io::Result<Vec<u8>> {
        let target_path = self.root.join(relative_path);
        let mut file = File::open(target_path)?;
        let mut buffer = Vec::new();
        file.read_to_end(&mut buffer)?;
        Ok(buffer)
    }

    /// Removes a file at the specified relative path if present.
    pub fn delete_file(&self, relative_path: &Path) -> io::Result<()> {
        let target_path = self.root.join(relative_path);
        if target_path.exists() {
            fs::remove_file(target_path)?;
        }
        Ok(())
    }

    /// Serializes and atomically writes `xl.meta` to the specified directory within the volume.
    pub fn write_meta(&self, relative_dir: &Path, meta: &ObjectMeta) -> io::Result<()> {
        let serialized = meta.to_bytes().map_err(|e| {
            io::Error::new(io::ErrorKind::InvalidData, format!("MessagePack serialization failed: {}", e))
        })?;
        self.write_atomic(&relative_dir.join("xl.meta"), &serialized)
    }

    /// Reads and deserializes `xl.meta` from the specified directory within the volume.
    pub fn read_meta(&self, relative_dir: &Path) -> io::Result<ObjectMeta> {
        let bytes = self.read_file(&relative_dir.join("xl.meta"))?;
        ObjectMeta::from_bytes(&bytes).map_err(|e| {
            io::Error::new(io::ErrorKind::InvalidData, format!("MessagePack deserialization failed: {}", e))
        })
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::storage::metadata::ErasureInfo;
    use std::collections::HashMap;

    #[test]
    pub fn test_atomic_write_and_read() {
        let test_dir = std::env::temp_dir().join(format!("sharded_monolith_vol_test_{}", Uuid::new_v4()));
        let volume = Volume::new(&test_dir);

        let shard_rel_path = Path::new("my-bucket/prefix/part.1");
        let payload = b"Hello, Sharded Monolith Object Storage!";

        // 1. Test atomic data write
        volume.write_atomic(shard_rel_path, payload).expect("Atomic write failed");

        // 2. Test reading written payload
        let read_back = volume.read_file(shard_rel_path).expect("Read file failed");
        assert_eq!(read_back, payload, "Read payload must match written data");

        // 3. Test writing and reading xl.meta
        let meta = ObjectMeta {
            format: "xl-v2".to_string(),
            version_id: Uuid::new_v4().to_string(),
            created_at: 1726748500,
            size: payload.len() as u64,
            etag: "d41d8cd98f00b204e9800998ecf8427e".to_string(),
            is_latest: true,
            is_delete_marker: false,
            tags: HashMap::from([("tier".to_string(), "hot".to_string())]),
            custom_headers: HashMap::from([("content-type".to_string(), "text/plain".to_string())]),
            erasure: ErasureInfo {
                algorithm: "reed-solomon-simd".to_string(),
                data_shards: 4,
                parity_shards: 2,
                shard_size: 1024,
            },
        };

        let meta_dir = Path::new("my-bucket/prefix");
        volume.write_meta(meta_dir, &meta).expect("Write meta failed");

        let read_meta = volume.read_meta(meta_dir).expect("Read meta failed");
        assert_eq!(read_meta, meta, "Deserialized metadata must match written metadata");

        // 4. Verify no lingering temporary files (.tmp.*) exist in the target folder
        let parent_dir = test_dir.join("my-bucket/prefix");
        let temp_files_count = fs::read_dir(&parent_dir)
            .expect("Read dir failed")
            .filter_map(|entry| entry.ok())
            .filter(|entry| {
                entry
                    .file_name()
                    .to_str()
                    .map(|name| name.starts_with(".tmp."))
                    .unwrap_or(false)
            })
            .count();

        assert_eq!(temp_files_count, 0, "No temporary files should remain after atomic write");

        // Clean up test dir
        let _ = fs::remove_dir_all(&test_dir);
    }
}
