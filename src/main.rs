use axum::{
    extract::{DefaultBodyLimit, State},
    response::IntoResponse,
    routing::get,
    Router,
};
use metrics_exporter_prometheus::PrometheusHandle;
use ShardedMonolith::api::admin::{create_admin_api_router, AdminState};
use ShardedMonolith::api::stubs::create_stub_router;
use ShardedMonolith::api::webdav::create_webdav_router;
use ShardedMonolith::ops::gc::GarbageCollector;
use ShardedMonolith::telemetry::metrics::TelemetryEngine;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::oneshot;

async fn metrics_handler(State(handle): State<Arc<PrometheusHandle>>) -> impl IntoResponse {
    TelemetryEngine::record_s3_request("GET", "metrics", 200, 0.001);
    let rendered = TelemetryEngine::render(&handle);
    (
        axum::http::StatusCode::OK,
        [("content-type", "text/plain; version=0.0.4")],
        rendered,
    )
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();

    tracing::info!("🚀 Initializing High-Performance Database-Free S3 Storage System (ShardedMonolith)...");

    let metrics_handle = Arc::new(
        TelemetryEngine::init_metrics().unwrap_or_else(|_| {
            metrics_exporter_prometheus::PrometheusBuilder::new()
                .build_recorder()
                .handle()
        }),
    );

    // Baseline startup metric events
    TelemetryEngine::record_s3_request("SYSTEM", "cluster", 200, 0.0);
    TelemetryEngine::record_s3_bytes_in("cluster", 0);
    TelemetryEngine::record_s3_bytes_out("cluster", 0);

    // Initialize background Garbage Collector & worker
    let (gc, worker) = GarbageCollector::new(64);
    let (_shutdown_tx, shutdown_rx) = oneshot::channel();
    tokio::spawn(worker.run(shutdown_rx));

    // Initialize Admin Management Engine state
    let storage_root = std::env::var("STORAGE_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("./data"));
    let admin_state = AdminState::new(&storage_root, gc);

    let app = Router::new()
        .merge(create_admin_api_router(admin_state.clone()))
        .merge(create_webdav_router(admin_state))
        .merge(create_stub_router())
        .route(
            "/metrics",
            get(metrics_handler).with_state(metrics_handle.clone()),
        )
        .route(
            "/minio/v2/metrics/cluster",
            get(metrics_handler).with_state(metrics_handle),
        )
        .layer(DefaultBodyLimit::disable());

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(9000);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("📡 S3 REST Gateway active on http://{}", addr);
    tracing::info!("📁 Virtual Disk WebDAV Mount active on http://{}/webdav", addr);
    tracing::info!("📊 Prometheus telemetry active on http://{}/minio/v2/metrics/cluster", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
