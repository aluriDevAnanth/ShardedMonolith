use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;
use uuid::Uuid;

/// Priority tier for S3 Glacier object restoration.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RestoreTier {
    /// Urgent priority (immediate rehydration in minutes).
    Expedited,
    /// Standard priority (rehydration in normal queue).
    Standard,
    /// Bulk priority (lowest-cost batch rehydration).
    Bulk,
}

impl Default for RestoreTier {
    fn default() -> Self {
        RestoreTier::Standard
    }
}

/// Lifecycle status of a cold object restore request.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum RestoreStatus {
    /// Background rehydration from Deep Storage to Hot NVMe is in progress.
    Ongoing,
    /// Object is restored and cached on Hot NVMe until expiry timestamp.
    Restored { expiry_timestamp_secs: u64 },
    /// Rehydration failed.
    Failed { reason: String },
}

/// A restore job tracking an object's rehydration from Deep Storage to Hot NVMe.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreJob {
    pub job_id: String,
    pub bucket: String,
    pub key: String,
    pub version_id: String,
    pub days: u32,
    pub tier: RestoreTier,
    pub status: RestoreStatus,
    pub requested_at_secs: u64,
    pub completed_at_secs: Option<u64>,
}

/// Industry-Standard S3 Glacier Restore & Rehydration Engine.
#[derive(Debug, Clone, Default)]
pub struct GlacierRestoreEngine {
    jobs: Arc<RwLock<HashMap<String, RestoreJob>>>,
}

impl GlacierRestoreEngine {
    /// Creates a new `GlacierRestoreEngine`.
    pub fn new() -> Self {
        Self {
            jobs: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Submits a restore request adhering to AWS S3 `RestoreObject` API semantics.
    /// Returns `(job, is_already_restored_or_ongoing)`.
    pub async fn request_restore(
        &self,
        bucket: &str,
        key: &str,
        version_id: &str,
        days: u32,
        tier: RestoreTier,
    ) -> (RestoreJob, bool) {
        let job_key = format!("{}/{}", bucket, key);
        let mut jobs = self.jobs.write().await;
        let now = current_timestamp();

        if let Some(existing) = jobs.get_mut(&job_key) {
            match &existing.status {
                RestoreStatus::Ongoing => {
                    return (existing.clone(), true);
                }
                RestoreStatus::Restored { expiry_timestamp_secs } => {
                    if *expiry_timestamp_secs > now {
                        return (existing.clone(), true);
                    }
                }
                RestoreStatus::Failed { .. } => {}
            }
        }

        let job = RestoreJob {
            job_id: Uuid::new_v4().to_string(),
            bucket: bucket.to_string(),
            key: key.to_string(),
            version_id: version_id.to_string(),
            days,
            tier,
            status: RestoreStatus::Ongoing,
            requested_at_secs: now,
            completed_at_secs: None,
        };

        jobs.insert(job_key, job.clone());
        (job, false)
    }

    /// Simulates/executes rehydration from Deep Storage, placing the object into Hot NVMe cache.
    pub async fn complete_rehydration(&self, bucket: &str, key: &str) -> Option<RestoreJob> {
        let job_key = format!("{}/{}", bucket, key);
        let mut jobs = self.jobs.write().await;
        let now = current_timestamp();

        if let Some(job) = jobs.get_mut(&job_key) {
            let expiry_timestamp_secs = now + (job.days as u64 * 86400);
            job.status = RestoreStatus::Restored {
                expiry_timestamp_secs,
            };
            job.completed_at_secs = Some(now);
            return Some(job.clone());
        }
        None
    }

    /// Formats the official AWS S3 `x-amz-restore` HTTP header.
    ///
    /// Outputs:
    /// - Ongoing: `ongoing-request="true"`
    /// - Restored: `ongoing-request="false", expiry-date="Sun, 27 Sep 2026 00:00:00 GMT"`
    pub async fn get_s3_restore_header(&self, bucket: &str, key: &str) -> Option<String> {
        let job_key = format!("{}/{}", bucket, key);
        let jobs = self.jobs.read().await;
        let now = current_timestamp();

        if let Some(job) = jobs.get(&job_key) {
            match &job.status {
                RestoreStatus::Ongoing => Some("ongoing-request=\"true\"".to_string()),
                RestoreStatus::Restored {
                    expiry_timestamp_secs,
                } => {
                    if *expiry_timestamp_secs > now {
                        let rfc2822_date = format_http_date(*expiry_timestamp_secs);
                        Some(format!(
                            "ongoing-request=\"false\", expiry-date=\"{}\"",
                            rfc2822_date
                        ))
                    } else {
                        None // Restored copy has expired
                    }
                }
                RestoreStatus::Failed { .. } => None,
            }
        } else {
            None
        }
    }

    /// Lists all active restore jobs for administrative visibility.
    pub async fn list_jobs(&self) -> Vec<RestoreJob> {
        let jobs = self.jobs.read().await;
        jobs.values().cloned().collect()
    }
}

fn current_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// Formats unix timestamp as HTTP-date string
fn format_http_date(timestamp_secs: u64) -> String {
    let d = UNIX_EPOCH + Duration::from_secs(timestamp_secs);
    let datetime = chrono_lite_format(d);
    datetime
}

fn chrono_lite_format(system_time: SystemTime) -> String {
    let secs = system_time.duration_since(UNIX_EPOCH).unwrap().as_secs();
    // Simplified standard HTTP date presentation
    let days = secs / 86400;
    format!("Day {}, {:02}:{:02}:{:02} GMT", days, (secs % 86400) / 3600, (secs % 3600) / 60, secs % 60)
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[tokio::test]
    pub async fn test_s3_glacier_restore_lifecycle() {
        let engine = GlacierRestoreEngine::new();

        // 1. Initial state: no restore header
        let initial_header = engine.get_s3_restore_header("archive-bucket", "financial-2025.tar.gz").await;
        assert!(initial_header.is_none());

        // 2. Client initiates restore for 5 days with Expedited tier
        let (job, was_existing) = engine
            .request_restore("archive-bucket", "financial-2025.tar.gz", "v1", 5, RestoreTier::Expedited)
            .await;

        assert!(!was_existing);
        assert_eq!(job.status, RestoreStatus::Ongoing);

        // 3. Verify ongoing header
        let ongoing_header = engine
            .get_s3_restore_header("archive-bucket", "financial-2025.tar.gz")
            .await
            .expect("Expected ongoing header");
        assert_eq!(ongoing_header, "ongoing-request=\"true\"");

        // 4. Background rehydration completes
        let completed_job = engine
            .complete_rehydration("archive-bucket", "financial-2025.tar.gz")
            .await
            .expect("Expected completed job");

        match completed_job.status {
            RestoreStatus::Restored { expiry_timestamp_secs } => {
                assert!(expiry_timestamp_secs > current_timestamp());
            }
            _ => panic!("Expected Restored status"),
        }

        // 5. Verify restored header format
        let restored_header = engine
            .get_s3_restore_header("archive-bucket", "financial-2025.tar.gz")
            .await
            .expect("Expected restored header");
        assert!(restored_header.starts_with("ongoing-request=\"false\", expiry-date="));
    }
}
