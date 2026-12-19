use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Protocol Buffer message for writing an erasure shard to a remote cluster node.
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct WriteShardRequest {
    #[prost(string, tag = "1")]
    pub bucket: String,
    #[prost(string, tag = "2")]
    pub key: String,
    #[prost(uint32, tag = "3")]
    pub shard_index: u32,
    #[prost(string, tag = "4")]
    pub version_id: String,
    #[prost(bytes = "vec", tag = "5")]
    pub payload: Vec<u8>,
}

/// Protocol Buffer message for write confirmation response.
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct WriteShardResponse {
    #[prost(bool, tag = "1")]
    pub success: bool,
    #[prost(string, tag = "2")]
    pub etag: String,
    #[prost(string, tag = "3")]
    pub error_message: String,
}

/// Protocol Buffer message for reading an erasure shard from a remote cluster node.
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ReadShardRequest {
    #[prost(string, tag = "1")]
    pub bucket: String,
    #[prost(string, tag = "2")]
    pub key: String,
    #[prost(uint32, tag = "3")]
    pub shard_index: u32,
    #[prost(string, tag = "4")]
    pub version_id: String,
}

/// Protocol Buffer message containing the retrieved shard payload.
#[derive(Clone, PartialEq, ::prost::Message)]
pub struct ReadShardResponse {
    #[prost(bool, tag = "1")]
    pub success: bool,
    #[prost(bytes = "vec", tag = "2")]
    pub payload: Vec<u8>,
    #[prost(string, tag = "3")]
    pub error_message: String,
}

/// Distributed Node Transport Service managing inter-node storage communication.
#[derive(Debug, Clone, Default)]
pub struct NodeTransportService {
    // In-memory backing store representing node-local disk storage for testing & routing
    storage: Arc<RwLock<HashMap<String, Vec<u8>>>>,
}

impl NodeTransportService {
    /// Creates a new `NodeTransportService`.
    pub fn new() -> Self {
        Self {
            storage: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    fn make_key(bucket: &str, key: &str, shard_index: u32, version_id: &str) -> String {
        format!("{}/{}/{}/{}", bucket, key, version_id, shard_index)
    }

    /// Handles an incoming `WriteShard` request.
    pub async fn handle_write_shard(
        &self,
        req: WriteShardRequest,
    ) -> Result<WriteShardResponse, tonic::Status> {
        if req.bucket.is_empty() || req.key.is_empty() {
            return Ok(WriteShardResponse {
                success: false,
                etag: String::new(),
                error_message: "Bucket and key must not be empty".to_string(),
            });
        }

        let store_key = Self::make_key(&req.bucket, &req.key, req.shard_index, &req.version_id);
        let mut store = self.storage.write().await;
        store.insert(store_key, req.payload);

        Ok(WriteShardResponse {
            success: true,
            etag: "d41d8cd98f00b204e9800998ecf8427e".to_string(),
            error_message: String::new(),
        })
    }

    /// Handles an incoming `ReadShard` request.
    pub async fn handle_read_shard(
        &self,
        req: ReadShardRequest,
    ) -> Result<ReadShardResponse, tonic::Status> {
        let store_key = Self::make_key(&req.bucket, &req.key, req.shard_index, &req.version_id);
        let store = self.storage.read().await;

        if let Some(data) = store.get(&store_key) {
            Ok(ReadShardResponse {
                success: true,
                payload: data.clone(),
                error_message: String::new(),
            })
        } else {
            Ok(ReadShardResponse {
                success: false,
                payload: Vec::new(),
                error_message: "Shard not found".to_string(),
            })
        }
    }
}

/// Client handle for dispatching RPC calls to cluster storage nodes.
#[derive(Debug, Clone)]
pub struct NodeTransportClient {
    service: NodeTransportService,
}

impl NodeTransportClient {
    /// Creates a client communicating with the target service.
    pub fn new(service: NodeTransportService) -> Self {
        Self { service }
    }

    /// Dispatches a write shard command to the target node.
    pub async fn write_shard(
        &self,
        bucket: &str,
        key: &str,
        shard_index: u32,
        version_id: &str,
        payload: Vec<u8>,
    ) -> Result<WriteShardResponse, tonic::Status> {
        let req = WriteShardRequest {
            bucket: bucket.to_string(),
            key: key.to_string(),
            shard_index,
            version_id: version_id.to_string(),
            payload,
        };
        self.service.handle_write_shard(req).await
    }

    /// Dispatches a read shard command to the target node.
    pub async fn read_shard(
        &self,
        bucket: &str,
        key: &str,
        shard_index: u32,
        version_id: &str,
    ) -> Result<ReadShardResponse, tonic::Status> {
        let req = ReadShardRequest {
            bucket: bucket.to_string(),
            key: key.to_string(),
            shard_index,
            version_id: version_id.to_string(),
        };
        self.service.handle_read_shard(req).await
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[tokio::test]
    pub async fn test_transport() {
        let service = NodeTransportService::new();
        let client = NodeTransportClient::new(service);

        let bucket = "data-bucket";
        let key = "archive/backup.tar";
        let version_id = "v-1.0";
        let shard_index = 2;
        let shard_data = b"Erasure Shard Payload Block #2".to_vec();

        // 1. Dispatch WriteShard RPC
        let write_resp = client
            .write_shard(bucket, key, shard_index, version_id, shard_data.clone())
            .await
            .expect("Write shard RPC failed");

        assert!(write_resp.success, "Write shard must succeed");

        // 2. Dispatch ReadShard RPC
        let read_resp = client
            .read_shard(bucket, key, shard_index, version_id)
            .await
            .expect("Read shard RPC failed");

        assert!(read_resp.success, "Read shard must succeed");
        assert_eq!(
            read_resp.payload, shard_data,
            "Retrieved shard payload must match written data"
        );

        // 3. Dispatch ReadShard RPC for non-existent shard
        let missing_resp = client
            .read_shard(bucket, key, 99, version_id)
            .await
            .expect("Read missing shard RPC failed");

        assert!(!missing_resp.success, "Missing shard should return success = false");
        assert_eq!(missing_resp.error_message, "Shard not found");
    }
}
