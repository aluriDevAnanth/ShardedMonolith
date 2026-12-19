use siphasher::sip::SipHasher13;
use std::hash::Hasher;
use std::path::{Path, PathBuf};

/// Deterministic hash-routing and physical path resolution engine for multi-disk erasure sets.
#[derive(Debug, Clone)]
pub struct StorageRouter {
    pub num_disks: usize,
    pub erasure_set_size: usize,
    pub k0: u64,
    pub k1: u64,
}

impl StorageRouter {
    /// Creates a new `StorageRouter` with disk topology and default SipHash seed keys.
    pub fn new(num_disks: usize, erasure_set_size: usize) -> Self {
        Self {
            num_disks: num_disks.max(1),
            erasure_set_size: erasure_set_size.max(1),
            k0: 0x0123456789ABCDEF,
            k1: 0xFEDCBA9876543210,
        }
    }

    /// Computes the raw 64-bit SipHash of the canonical `<bucket>/<key>` identifier.
    pub fn compute_raw_hash(&self, bucket: &str, key: &str) -> u64 {
        let mut hasher = SipHasher13::new_with_keys(self.k0, self.k1);
        hasher.write(bucket.as_bytes());
        hasher.write(b"/");
        hasher.write(key.as_bytes());
        hasher.finish()
    }

    /// Computes an 8-character hex hash prefix to prevent filesystem hot-spotting.
    pub fn compute_prefix_hash(&self, bucket: &str, key: &str) -> String {
        let hash = self.compute_raw_hash(bucket, key);
        format!("{:08x}", (hash >> 32) & 0xFFFFFFFF)
    }

    /// Computes the deterministic erasure set index: `SipHash(bucket/key) % total_erasure_sets`.
    pub fn get_erasure_set(&self, bucket: &str, key: &str) -> usize {
        let total_sets = (self.num_disks / self.erasure_set_size).max(1);
        let hash = self.compute_raw_hash(bucket, key);
        (hash as usize) % total_sets
    }

    /// Returns the ordered list of disk IDs allocated to store this object's erasure shards.
    pub fn get_disk_indices(&self, bucket: &str, key: &str) -> Vec<usize> {
        let set_idx = self.get_erasure_set(bucket, key);
        let start_disk = set_idx * self.erasure_set_size;
        (start_disk..start_disk + self.erasure_set_size).collect()
    }

    /// Resolves the physical directory path: `<disk_root>/<bucket>/<hash_prefix>/<key>`
    pub fn resolve_object_dir(&self, disk_root: &Path, bucket: &str, key: &str) -> PathBuf {
        let prefix = self.compute_prefix_hash(bucket, key);
        disk_root.join(bucket).join(prefix).join(key)
    }

    /// Resolves the full physical path to `xl.meta`: `<disk_root>/<bucket>/<hash_prefix>/<key>/xl.meta`
    pub fn resolve_meta_path(&self, disk_root: &Path, bucket: &str, key: &str) -> PathBuf {
        self.resolve_object_dir(disk_root, bucket, key).join("xl.meta")
    }

    /// Resolves the full physical path to a data part: `<disk_root>/<bucket>/<hash_prefix>/<key>/part.<part_num>`
    pub fn resolve_part_path(
        &self,
        disk_root: &Path,
        bucket: &str,
        key: &str,
        part_num: usize,
    ) -> PathBuf {
        self.resolve_object_dir(disk_root, bucket, key)
            .join(format!("part.{}", part_num))
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_prefix_routing() {
        // 16 total disks configured into 4 erasure sets of 4 disks each
        let router = StorageRouter::new(16, 4);
        let bucket = "photos";
        let key = "2026/vacation/lake.jpg";

        // 1. Verify deterministic prefix hash generation
        let prefix1 = router.compute_prefix_hash(bucket, key);
        let prefix2 = router.compute_prefix_hash(bucket, key);
        assert_eq!(prefix1, prefix2, "Hash prefix must be strictly deterministic");
        assert_eq!(prefix1.len(), 8, "Prefix must be 8 hex characters");

        // 2. Verify erasure set bounds
        let erasure_set = router.get_erasure_set(bucket, key);
        assert!(erasure_set < 4, "Erasure set must be within 0..4");

        // 3. Verify disk allocations
        let disk_ids = router.get_disk_indices(bucket, key);
        assert_eq!(disk_ids.len(), 4, "Erasure set size must be 4");
        assert_eq!(disk_ids[0], erasure_set * 4);
        assert_eq!(disk_ids[3], erasure_set * 4 + 3);

        // 4. Verify physical path layout
        let disk_root = Path::new("/data/disk_0");
        let meta_path = router.resolve_meta_path(disk_root, bucket, key);
        let expected_meta = disk_root.join(bucket).join(&prefix1).join(key).join("xl.meta");
        assert_eq!(meta_path, expected_meta, "Metadata path must match architectural spec");

        let part_path = router.resolve_part_path(disk_root, bucket, key, 1);
        let expected_part = disk_root.join(bucket).join(&prefix1).join(key).join("part.1");
        assert_eq!(part_path, expected_part, "Part path must match architectural spec");
    }
}
