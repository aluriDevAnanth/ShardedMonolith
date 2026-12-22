use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::{Mutex, RwLock};

/// Thread-safe Token Bucket for IOPS and request throttling.
#[derive(Debug, Clone)]
pub struct TokenBucket {
    pub capacity: f64,
    pub tokens: f64,
    pub refill_rate_per_sec: f64,
    pub last_refill: Instant,
}

impl TokenBucket {
    /// Creates a new `TokenBucket` with maximum capacity and continuous refill rate.
    pub fn new(capacity: f64, refill_rate_per_sec: f64) -> Self {
        Self {
            capacity,
            tokens: capacity,
            refill_rate_per_sec,
            last_refill: Instant::now(),
        }
    }

    /// Refills tokens proportional to elapsed time.
    pub fn refill(&mut self) {
        let now = Instant::now();
        let elapsed = now.duration_since(self.last_refill).as_secs_f64();
        self.tokens = (self.tokens + elapsed * self.refill_rate_per_sec).min(self.capacity);
        self.last_refill = now;
    }

    /// Attempts to acquire `cost` tokens. Returns `true` if permitted.
    pub fn try_acquire(&mut self, cost: f64) -> bool {
        self.refill();
        if self.tokens >= cost {
            self.tokens -= cost;
            true
        } else {
            false
        }
    }
}

/// Multi-tenant rate limiter managing isolated token buckets per client/bucket.
#[derive(Debug, Clone)]
pub struct RateLimiter {
    buckets: Arc<Mutex<HashMap<String, TokenBucket>>>,
    default_capacity: f64,
    default_refill_rate: f64,
}

impl RateLimiter {
    /// Initializes rate limiter with default burst capacity and refill rate per second.
    pub fn new(default_capacity: f64, default_refill_rate: f64) -> Self {
        Self {
            buckets: Arc::new(Mutex::new(HashMap::new())),
            default_capacity,
            default_refill_rate,
        }
    }

    /// Checks if a request for `key` can proceed with the given token cost.
    pub async fn check_rate_limit(&self, key: &str, cost: f64) -> bool {
        let mut buckets = self.buckets.lock().await;
        let bucket = buckets
            .entry(key.to_string())
            .or_insert_with(|| TokenBucket::new(self.default_capacity, self.default_refill_rate));

        bucket.try_acquire(cost)
    }
}

/// Error returned when a storage operation exceeds the bucket quota.
#[derive(Debug, PartialEq, Eq, Clone)]
pub struct QuotaExceededError {
    pub bucket: String,
    pub requested_bytes: u64,
    pub current_bytes: u64,
    pub max_bytes: u64,
}

impl std::fmt::Display for QuotaExceededError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "Bucket '{}' quota exceeded: requesting {} bytes, current: {} bytes, limit: {} bytes",
            self.bucket, self.requested_bytes, self.current_bytes, self.max_bytes
        )
    }
}

impl std::error::Error for QuotaExceededError {}

/// Manages bucket size limits and storage pre-check reservations.
#[derive(Debug, Clone, Default)]
pub struct QuotaManager {
    quotas: Arc<RwLock<HashMap<String, u64>>>,
    usage: Arc<RwLock<HashMap<String, u64>>>,
}

impl QuotaManager {
    /// Creates a new `QuotaManager`.
    pub fn new() -> Self {
        Self {
            quotas: Arc::new(RwLock::new(HashMap::new())),
            usage: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Sets the maximum capacity quota in bytes for a bucket (0 = unlimited).
    pub async fn set_quota(&self, bucket: &str, max_bytes: u64) {
        let mut quotas = self.quotas.write().await;
        quotas.insert(bucket.to_string(), max_bytes);
    }

    /// Atomically checks if the write fits within the quota and reserves the space.
    pub async fn check_and_reserve(
        &self,
        bucket: &str,
        incoming_bytes: u64,
    ) -> Result<(), QuotaExceededError> {
        let quotas = self.quotas.read().await;
        let limit = quotas.get(bucket).copied().unwrap_or(0);

        let mut usage = self.usage.write().await;
        let current = usage.get(bucket).copied().unwrap_or(0);

        if limit > 0 && current + incoming_bytes > limit {
            return Err(QuotaExceededError {
                bucket: bucket.to_string(),
                requested_bytes: incoming_bytes,
                current_bytes: current,
                max_bytes: limit,
            });
        }

        usage.insert(bucket.to_string(), current + incoming_bytes);
        Ok(())
    }

    /// Releases storage capacity when objects are deleted.
    pub async fn release_usage(&self, bucket: &str, freed_bytes: u64) {
        let mut usage = self.usage.write().await;
        let current = usage.get(bucket).copied().unwrap_or(0);
        let new_usage = current.saturating_sub(freed_bytes);
        usage.insert(bucket.to_string(), new_usage);
    }

    /// Returns the current total used bytes for a bucket.
    pub async fn current_usage(&self, bucket: &str) -> u64 {
        let usage = self.usage.read().await;
        usage.get(bucket).copied().unwrap_or(0)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    pub async fn test_limits() {
        // 1. Test Token Bucket Rate Limiting
        let limiter = RateLimiter::new(3.0, 10.0); // 3 capacity, 10 tokens/sec refill

        let tenant = "tenant-prod-1";
        assert!(limiter.check_rate_limit(tenant, 1.0).await);
        assert!(limiter.check_rate_limit(tenant, 1.0).await);
        assert!(limiter.check_rate_limit(tenant, 1.0).await);
        // 4th request within burst exceeds capacity
        assert!(!limiter.check_rate_limit(tenant, 1.0).await);

        // Wait for refill (100ms * 10 tokens/sec = 1 token replenished)
        tokio::time::sleep(Duration::from_millis(150)).await;
        assert!(limiter.check_rate_limit(tenant, 1.0).await);

        // 2. Test Bucket Storage Quota Enforcement
        let quota_mgr = QuotaManager::new();
        let bucket = "media-bucket";
        let max_quota = 10 * 1024 * 1024; // 10 MB

        quota_mgr.set_quota(bucket, max_quota).await;

        // Reserve 8 MB -> OK
        let res1 = quota_mgr.check_and_reserve(bucket, 8 * 1024 * 1024).await;
        assert!(res1.is_ok());
        assert_eq!(quota_mgr.current_usage(bucket).await, 8 * 1024 * 1024);

        // Attempt additional 3 MB (total 11 MB > 10 MB) -> Error
        let res2 = quota_mgr.check_and_reserve(bucket, 3 * 1024 * 1024).await;
        assert!(res2.is_err());
        assert_eq!(quota_mgr.current_usage(bucket).await, 8 * 1024 * 1024);

        // Free 4 MB -> usage becomes 4 MB
        quota_mgr.release_usage(bucket, 4 * 1024 * 1024).await;
        assert_eq!(quota_mgr.current_usage(bucket).await, 4 * 1024 * 1024);

        // Now reserve 3 MB -> OK (total 7 MB <= 10 MB)
        let res3 = quota_mgr.check_and_reserve(bucket, 3 * 1024 * 1024).await;
        assert!(res3.is_ok());
        assert_eq!(quota_mgr.current_usage(bucket).await, 7 * 1024 * 1024);
    }
}
