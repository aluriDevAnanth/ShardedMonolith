use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, RwLock};
use uuid::Uuid;

/// Role and storage topology of a node in the global mesh.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum NodeRole {
    /// Active-Active Edge Node accepting end-user PUT/GET traffic (e.g. 4+2 Hot NVMe).
    ActiveEdge { topology: String },
    /// Deep Storage Cold Archival Node (e.g. 8+2 Dense HDD or 1:1 JBOD).
    DeepStorage { topology: String },
}

/// A node within the global cluster mesh.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshNode {
    pub node_id: String,
    pub endpoint: String,
    pub region: String,
    pub role: NodeRole,
    pub is_active: bool,
    pub last_heartbeat_secs: u64,
}

/// A synchronization event broadcast across the multi-master mesh.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshEvent {
    pub event_id: String,
    pub origin_node_id: String,
    pub bucket: String,
    pub key: String,
    pub version_id: String,
    pub size: u64,
    pub etag: String,
    pub timestamp_secs: u64,
    pub is_delete: bool,
}

/// Read-repair record when a missing or bit-rotted shard is reconstructed on access.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReadRepairRecord {
    pub bucket: String,
    pub key: String,
    pub repaired_shard: u32,
    pub timestamp_secs: u64,
    pub target_node_id: String,
}

/// Manages the active-active multi-master mesh, peer discovery, broadcast routing, and self-healing.
#[derive(Debug, Clone)]
pub struct MeshTopologyManager {
    pub local_node_id: String,
    pub local_region: String,
    nodes: Arc<RwLock<HashMap<String, MeshNode>>>,
    seen_events: Arc<RwLock<HashSet<String>>>,
    backfill_queues: Arc<RwLock<HashMap<String, Vec<MeshEvent>>>>,
    read_repairs: Arc<RwLock<Vec<ReadRepairRecord>>>,
    broadcast_tx: mpsc::Sender<MeshEvent>,
}

impl MeshTopologyManager {
    /// Creates a new `MeshTopologyManager` with the local node identity.
    pub fn new(local_node_id: impl Into<String>, local_region: impl Into<String>) -> (Self, mpsc::Receiver<MeshEvent>) {
        let (tx, rx) = mpsc::channel(10_000);
        let local_id = local_node_id.into();
        let region = local_region.into();

        let mut initial_nodes = HashMap::new();
        initial_nodes.insert(
            local_id.clone(),
            MeshNode {
                node_id: local_id.clone(),
                endpoint: "http://127.0.0.1:9000".to_string(),
                region: region.clone(),
                role: NodeRole::ActiveEdge {
                    topology: "4+2 Hot NVMe".to_string(),
                },
                is_active: true,
                last_heartbeat_secs: current_timestamp(),
            },
        );

        let manager = Self {
            local_node_id: local_id,
            local_region: region,
            nodes: Arc::new(RwLock::new(initial_nodes)),
            seen_events: Arc::new(RwLock::new(HashSet::new())),
            backfill_queues: Arc::new(RwLock::new(HashMap::new())),
            read_repairs: Arc::new(RwLock::new(Vec::new())),
            broadcast_tx: tx,
        };

        (manager, rx)
    }

    /// Registers or updates a node in the mesh (Active Edge or Deep Storage).
    pub async fn register_node(&self, node: MeshNode) {
        let mut nodes = self.nodes.write().await;
        nodes.insert(node.node_id.clone(), node);
    }

    /// Synchronously registers a node during initial state loading.
    pub fn register_node_sync(&self, node: MeshNode) {
        if let Ok(mut nodes) = self.nodes.try_write() {
            nodes.insert(node.node_id.clone(), node);
        }
    }

    /// Removes a node from the mesh.
    pub async fn remove_node(&self, node_id: &str) -> Option<MeshNode> {
        let mut nodes = self.nodes.write().await;
        nodes.remove(node_id)
    }

    /// Lists all active-active edge nodes that serve end-user traffic.
    pub async fn list_active_edge_nodes(&self) -> Vec<MeshNode> {
        let nodes = self.nodes.read().await;
        nodes
            .values()
            .filter(|n| matches!(n.role, NodeRole::ActiveEdge { .. }))
            .cloned()
            .collect()
    }

    /// Lists all deep storage / cold archival nodes.
    pub async fn list_deep_storage_nodes(&self) -> Vec<MeshNode> {
        let nodes = self.nodes.read().await;
        nodes
            .values()
            .filter(|n| matches!(n.role, NodeRole::DeepStorage { .. }))
            .cloned()
            .collect()
    }

    /// Broadcasts a local object mutation to all peer active nodes in the mesh.
    /// Dedupes events to prevent infinite reflection loops.
    pub async fn broadcast_mutation(
        &self,
        bucket: &str,
        key: &str,
        version_id: &str,
        size: u64,
        etag: &str,
        is_delete: bool,
    ) -> Result<MeshEvent, String> {
        let event = MeshEvent {
            event_id: Uuid::new_v4().to_string(),
            origin_node_id: self.local_node_id.clone(),
            bucket: bucket.to_string(),
            key: key.to_string(),
            version_id: version_id.to_string(),
            size,
            etag: etag.to_string(),
            timestamp_secs: current_timestamp(),
            is_delete,
        };

        // Mark as seen locally
        {
            let mut seen = self.seen_events.write().await;
            seen.insert(event.event_id.clone());
        }

        // Fan out to active peer nodes and queue for offline nodes
        let nodes = self.nodes.read().await;
        let mut backfills = self.backfill_queues.write().await;

        for (id, node) in nodes.iter() {
            if id == &self.local_node_id {
                continue; // Do not broadcast to self
            }
            if node.is_active {
                let _ = self.broadcast_tx.send(event.clone()).await;
            } else {
                // Node is temporarily offline: queue for backfill upon reconnect
                backfills
                    .entry(id.clone())
                    .or_default()
                    .push(event.clone());
            }
        }

        Ok(event)
    }

    /// Records an active read-repair action when a missing or corrupt shard is reconstructed on access.
    pub async fn record_read_repair(&self, bucket: &str, key: &str, shard_idx: u32, target_node_id: &str) {
        let record = ReadRepairRecord {
            bucket: bucket.to_string(),
            key: key.to_string(),
            repaired_shard: shard_idx,
            timestamp_secs: current_timestamp(),
            target_node_id: target_node_id.to_string(),
        };
        let mut repairs = self.read_repairs.write().await;
        repairs.push(record);
    }

    /// Retrieves and clears pending backfill events when an offline node reconnects.
    pub async fn drain_backfill(&self, node_id: &str) -> Vec<MeshEvent> {
        let mut backfills = self.backfill_queues.write().await;
        backfills.remove(node_id).unwrap_or_default()
    }

    /// Marks heartbeat from a remote peer, setting it to active.
    pub async fn mark_heartbeat(&self, node_id: &str) -> bool {
        let mut nodes = self.nodes.write().await;
        if let Some(node) = nodes.get_mut(node_id) {
            node.is_active = true;
            node.last_heartbeat_secs = current_timestamp();
            true
        } else {
            false
        }
    }
}

fn current_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[tokio::test]
    pub async fn test_multi_master_mesh_topology() {
        let (manager, mut rx) = MeshTopologyManager::new("node-us-east", "us-east-1");

        // 1. Add peer active-active edge node (EU) and deep storage node (Asia Cold)
        manager
            .register_node(MeshNode {
                node_id: "node-eu-central".to_string(),
                endpoint: "http://eu.monolith.internal:9000".to_string(),
                region: "eu-central-1".to_string(),
                role: NodeRole::ActiveEdge {
                    topology: "4+2 Hot NVMe".to_string(),
                },
                is_active: true,
                last_heartbeat_secs: current_timestamp(),
            })
            .await;

        manager
            .register_node(MeshNode {
                node_id: "node-ap-deep".to_string(),
                endpoint: "http://ap.monolith.internal:9000".to_string(),
                region: "ap-southeast-1".to_string(),
                role: NodeRole::DeepStorage {
                    topology: "8+2 Dense HDD".to_string(),
                },
                is_active: true,
                last_heartbeat_secs: current_timestamp(),
            })
            .await;

        // Verify active edge vs deep storage node queries
        let edge_nodes = manager.list_active_edge_nodes().await;
        assert_eq!(edge_nodes.len(), 2, "Expected 2 active edge nodes (local + EU)");

        let deep_nodes = manager.list_deep_storage_nodes().await;
        assert_eq!(deep_nodes.len(), 1, "Expected 1 deep storage node");

        // 2. Broadcast write mutation from US node
        let event = manager
            .broadcast_mutation("global-bucket", "videos/demo.mp4", "v1", 1048576, "etag-123", false)
            .await
            .expect("Broadcast failed");

        assert_eq!(event.origin_node_id, "node-us-east");
        assert_eq!(event.bucket, "global-bucket");

        // Receiver must have received the fan-out event
        let received = rx.recv().await.expect("Expected broadcast message");
        assert_eq!(received.event_id, event.event_id);

        // 3. Test Read-Repair recording
        manager
            .record_read_repair("global-bucket", "videos/demo.mp4", 2, "node-eu-central")
            .await;
        let repairs = manager.read_repairs.read().await;
        assert_eq!(repairs.len(), 1);
        assert_eq!(repairs[0].repaired_shard, 2);
    }

    #[tokio::test]
    pub async fn test_offline_node_backfill_queue() {
        let (manager, _rx) = MeshTopologyManager::new("node-primary", "us-west-2");

        // Register an offline peer node
        manager
            .register_node(MeshNode {
                node_id: "node-rebooting".to_string(),
                endpoint: "http://rebooting.internal:9000".to_string(),
                region: "us-west-2".to_string(),
                role: NodeRole::ActiveEdge {
                    topology: "4+2 NVMe".to_string(),
                },
                is_active: false, // Currently down
                last_heartbeat_secs: 0,
            })
            .await;

        // Broadcast a write while node is down
        let _ = manager
            .broadcast_mutation("assets", "logo.png", "v1", 2048, "etag-abc", false)
            .await
            .unwrap();

        // When node recovers, drain backfill queue
        let backfill = manager.drain_backfill("node-rebooting").await;
        assert_eq!(backfill.len(), 1, "Expected 1 queued backfill mutation for recovered node");
        assert_eq!(backfill[0].key, "logo.png");
    }
}
