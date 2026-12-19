use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Erasure coding configuration and shard sizing parameters.
#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
pub struct ErasureInfo {
    pub algorithm: String,
    pub data_shards: usize,
    pub parity_shards: usize,
    pub shard_size: usize,
}

/// Object metadata stored in `xl.meta` format using MessagePack binary serialization.
#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
pub struct ObjectMeta {
    pub format: String,
    pub version_id: String,
    pub created_at: u64,
    pub size: u64,
    pub etag: String,
    pub is_latest: bool,
    pub is_delete_marker: bool,
    pub tags: HashMap<String, String>,
    pub custom_headers: HashMap<String, String>,
    pub erasure: ErasureInfo,
}

impl ObjectMeta {
    /// Serializes the `ObjectMeta` struct into a MessagePack binary payload.
    pub fn to_bytes(&self) -> Result<Vec<u8>, rmp_serde::encode::Error> {
        rmp_serde::to_vec(self)
    }

    /// Deserializes an `ObjectMeta` struct from a MessagePack binary slice.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, rmp_serde::decode::Error> {
        rmp_serde::from_slice(bytes)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_msgpack_serialization() {
        let mut tags = HashMap::new();
        tags.insert("environment".to_string(), "production".to_string());
        tags.insert("project".to_string(), "sharded-monolith".to_string());

        let mut custom_headers = HashMap::new();
        custom_headers.insert("x-amz-storage-class".to_string(), "STANDARD".to_string());
        custom_headers.insert("content-type".to_string(), "application/octet-stream".to_string());

        let erasure = ErasureInfo {
            algorithm: "reed-solomon-simd".to_string(),
            data_shards: 4,
            parity_shards: 2,
            shard_size: 1024 * 1024,
        };

        let meta = ObjectMeta {
            format: "xl-v2".to_string(),
            version_id: "a3b8e7c1-8d2a-4c22-b2fa-298e3b3e64f1".to_string(),
            created_at: 1726748400,
            size: 4194304,
            etag: "9b10ea73830e7eddaf3436542b407057".to_string(),
            is_latest: true,
            is_delete_marker: false,
            tags,
            custom_headers,
            erasure,
        };

        let serialized_bytes = meta.to_bytes().expect("Serialization to MessagePack failed");
        assert!(!serialized_bytes.is_empty(), "Serialized byte array must not be empty");

        let deserialized_meta = ObjectMeta::from_bytes(&serialized_bytes)
            .expect("Deserialization from MessagePack failed");

        assert_eq!(meta, deserialized_meta, "Deserialized metadata must match original");
    }
}
