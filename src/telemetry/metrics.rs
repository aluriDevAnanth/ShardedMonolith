use metrics::{counter, histogram};
use metrics_exporter_prometheus::{PrometheusBuilder, PrometheusHandle};

/// Telemetry and Prometheus metrics engine for S3 API observability.
pub struct TelemetryEngine;

impl TelemetryEngine {
    /// Initializes and installs the global Prometheus metrics recorder.
    pub fn init_metrics() -> Result<PrometheusHandle, String> {
        PrometheusBuilder::new()
            .install_recorder()
            .map_err(|e| format!("Failed to install Prometheus recorder: {:?}", e))
    }

    /// Records an S3 HTTP request event with method, bucket, and status labels, alongside latency.
    pub fn record_s3_request(method: &str, bucket: &str, status: u16, duration_secs: f64) {
        counter!(
            "s3_requests_total",
            "method" => method.to_string(),
            "bucket" => bucket.to_string(),
            "status" => status.to_string()
        )
        .increment(1);

        histogram!(
            "s3_request_duration_seconds",
            "method" => method.to_string(),
            "bucket" => bucket.to_string()
        )
        .record(duration_secs);
    }

    /// Increments the total bytes received for a bucket.
    pub fn record_s3_bytes_in(bucket: &str, bytes: u64) {
        counter!(
            "s3_bytes_in_total",
            "bucket" => bucket.to_string()
        )
        .increment(bytes);
    }

    /// Increments the total bytes transmitted for a bucket.
    pub fn record_s3_bytes_out(bucket: &str, bytes: u64) {
        counter!(
            "s3_bytes_out_total",
            "bucket" => bucket.to_string()
        )
        .increment(bytes);
    }

    /// Renders all currently registered metrics into standard Prometheus text format.
    pub fn render(handle: &PrometheusHandle) -> String {
        handle.render()
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_metrics() {
        // 1. Initialize Prometheus recorder handle (or reuse existing)
        let handle = match TelemetryEngine::init_metrics() {
            Ok(h) => h,
            Err(_) => PrometheusBuilder::new().build_recorder().handle(),
        };

        // 2. Emit test metrics
        TelemetryEngine::record_s3_request("GET", "my-bucket", 200, 0.012);
        TelemetryEngine::record_s3_request("PUT", "my-bucket", 200, 0.045);
        TelemetryEngine::record_s3_bytes_in("my-bucket", 4096);
        TelemetryEngine::record_s3_bytes_out("my-bucket", 1024);

        // 3. Render and assert metrics output
        let rendered = TelemetryEngine::render(&handle);

        assert!(
            rendered.contains("s3_requests_total"),
            "Prometheus output must contain s3_requests_total"
        );
        assert!(
            rendered.contains("s3_bytes_in_total"),
            "Prometheus output must contain s3_bytes_in_total"
        );
        assert!(
            rendered.contains("s3_bytes_out_total"),
            "Prometheus output must contain s3_bytes_out_total"
        );
        assert!(
            rendered.contains("my-bucket"),
            "Prometheus output must contain bucket label"
        );
    }
}
