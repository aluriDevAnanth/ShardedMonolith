use axum::{
    body::Bytes,
    extract::{Path, Request, State},
    http::{header, HeaderMap, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::any,
    Router,
};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

use crate::api::admin::{AdminState, BucketModel, ObjectModel};

/// WebDAV router mounted at `/webdav` and root discovery
pub fn create_webdav_router(state: AdminState) -> Router {
    Router::new()
        .route("/", any(webdav_root_handler))
        .route("/webdav", any(webdav_root_handler))
        .route("/webdav/", any(webdav_root_handler))
        .route("/webdav/:bucket", any(webdav_bucket_handler))
        .route("/webdav/:bucket/", any(webdav_bucket_handler))
        .route("/webdav/:bucket/*path", any(webdav_path_handler))
        .with_state(state)
}

/// Handler for the root WebDAV endpoint `/webdav` and `/`
pub async fn webdav_root_handler(
    State(state): State<AdminState>,
    req: Request,
) -> Response {
    let method = req.method().clone();
    match method {
        Method::OPTIONS => handle_options(),
        _ if method.as_str() == "PROPFIND" => handle_root_propfind(&state).await,
        Method::GET | Method::HEAD => {
            (StatusCode::OK, "ShardedMonolith S3 & WebDAV Engine Active").into_response()
        }
        _ => (StatusCode::METHOD_NOT_ALLOWED, "Method not allowed on WebDAV root").into_response(),
    }
}

/// Handler for bucket-level WebDAV requests `/webdav/:bucket`
pub async fn webdav_bucket_handler(
    State(state): State<AdminState>,
    Path(bucket): Path<String>,
    req: Request,
) -> Response {
    let method = req.method().clone();
    let clean_bucket = bucket.trim_matches('/').to_string();

    match method {
        Method::OPTIONS => handle_options(),
        Method::GET | Method::HEAD => {
            // Return bucket index
            let buckets = state.buckets.read().await;
            if buckets.contains_key(&clean_bucket) {
                (StatusCode::OK, format!("Bucket: {}", clean_bucket)).into_response()
            } else {
                (StatusCode::NOT_FOUND, "Bucket not found").into_response()
            }
        }
        _ if method.as_str() == "PROPFIND" => handle_bucket_propfind(&state, &clean_bucket).await,
        _ if method.as_str() == "MKCOL" => {
            // Create bucket
            let mut buckets = state.buckets.write().await;
            if buckets.contains_key(&clean_bucket) {
                (StatusCode::METHOD_NOT_ALLOWED, "Bucket already exists").into_response()
            } else {
                let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
                let b = BucketModel {
                    name: clean_bucket.clone(),
                    region: "us-east-1".to_string(),
                    created_at: now,
                    versioning: "Enabled".to_string(),
                    encryption: "AES256".to_string(),
                    quota_bytes: 0,
                    used_bytes: 0,
                    object_count: 0,
                    tags: HashMap::new(),
                };
                let bucket_dir = state.storage_root.join(&clean_bucket);
                let _ = std::fs::create_dir_all(&bucket_dir);

                buckets.insert(clean_bucket.clone(), b);
                drop(buckets);
                state.persist_buckets().await;
                (StatusCode::CREATED, "Bucket Created").into_response()
            }
        }
        Method::DELETE => {
            let mut buckets = state.buckets.write().await;
            if buckets.remove(&clean_bucket).is_some() {
                drop(buckets);
                let mut objects = state.objects.write().await;
                objects.remove(&clean_bucket);
                drop(objects);

                let bucket_dir = state.storage_root.join(&clean_bucket);
                if bucket_dir.exists() {
                    let _ = std::fs::remove_dir_all(&bucket_dir);
                }

                state.persist_buckets().await;
                state.persist_objects().await;
                StatusCode::NO_CONTENT.into_response()
            } else {
                StatusCode::NOT_FOUND.into_response()
            }
        }
        _ if method.as_str() == "LOCK" => handle_lock(),
        _ if method.as_str() == "UNLOCK" => StatusCode::NO_CONTENT.into_response(),
        _ => (StatusCode::METHOD_NOT_ALLOWED, "Method Not Allowed").into_response(),
    }
}

/// Handler for path-level WebDAV requests `/webdav/:bucket/*path`
pub async fn webdav_path_handler(
    State(state): State<AdminState>,
    Path((bucket, path)): Path<(String, String)>,
    req: Request,
) -> Response {
    let method = req.method().clone();
    let clean_bucket = bucket.trim_matches('/').to_string();
    let clean_path = path.trim_matches('/').to_string();

    match method {
        Method::OPTIONS => handle_options(),
        _ if method.as_str() == "PROPFIND" => {
            handle_object_propfind(&state, &clean_bucket, &clean_path).await
        }
        Method::GET => handle_object_get(&state, &clean_bucket, &clean_path, req.headers()).await,
        Method::HEAD => {
            let objects = state.objects.read().await;
            if let Some(list) = objects.get(&clean_bucket) {
                if let Some(obj) = list.iter().find(|o| o.key == clean_path) {
                    return Response::builder()
                        .status(StatusCode::OK)
                        .header(header::CONTENT_LENGTH, obj.size)
                        .header(header::CONTENT_TYPE, &obj.content_type)
                        .header(header::ETAG, &obj.etag)
                        .body(axum::body::Body::empty())
                        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
                }
            }
            StatusCode::NOT_FOUND.into_response()
        }
        Method::PUT => {
            // Read body bytes
            let body_bytes = match axum::body::to_bytes(req.into_body(), usize::MAX).await {
                Ok(b) => b,
                Err(e) => return (StatusCode::BAD_REQUEST, format!("Read body error: {}", e)).into_response(),
            };
            handle_object_put(&state, &clean_bucket, &clean_path, body_bytes).await
        }
        Method::DELETE => {
            let target_file = state.storage_root.join(&clean_bucket).join(&clean_path);
            let part_path = state.storage_root.join(&clean_bucket).join(&clean_path).join("part.1");

            let mut deleted = false;
            if target_file.is_file() {
                let _ = std::fs::remove_file(&target_file);
                deleted = true;
            } else if target_file.is_dir() {
                let _ = std::fs::remove_dir_all(&target_file);
                deleted = true;
            } else if part_path.is_file() {
                let _ = std::fs::remove_file(&part_path);
                let _ = std::fs::remove_dir_all(state.storage_root.join(&clean_bucket).join(&clean_path));
                deleted = true;
            }

            state.sync_all_buckets_from_disk().await;
            if deleted {
                StatusCode::NO_CONTENT.into_response()
            } else {
                StatusCode::NOT_FOUND.into_response()
            }
        }
        _ if method.as_str() == "LOCK" => handle_lock(),
        _ if method.as_str() == "UNLOCK" => StatusCode::NO_CONTENT.into_response(),
        _ => (StatusCode::METHOD_NOT_ALLOWED, "Method Not Allowed").into_response(),
    }
}

/// Standard WebDAV OPTIONS response enabling Windows Explorer & macOS Finder discovery
fn handle_options() -> Response {
    Response::builder()
        .status(StatusCode::OK)
        .header("DAV", "1, 2")
        .header(
            "Allow",
            "OPTIONS, GET, HEAD, POST, PUT, DELETE, PROPFIND, PROPPATCH, MKCOL, COPY, MOVE, LOCK, UNLOCK",
        )
        .header("MS-Author-Via", "DAV")
        .header(header::CONTENT_LENGTH, "0")
        .body(axum::body::Body::empty())
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// Standard WebDAV LOCK response
fn handle_lock() -> Response {
    let token = format!("opaquelocktoken:{}", Uuid::new_v4());
    let xml = format!(
        r#"<?xml version="1.0" encoding="utf-8" ?>
<D:prop xmlns:D="DAV:">
    <D:lockdiscovery>
        <D:activelock>
            <D:locktype><D:write/></D:locktype>
            <D:lockscope><D:exclusive/></D:lockscope>
            <D:depth>Infinity</D:depth>
            <D:timeout>Second-3600</D:timeout>
            <D:locktoken>
                <D:href>{}</D:href>
            </D:locktoken>
        </D:activelock>
    </D:lockdiscovery>
</D:prop>"#,
        token
    );

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/xml; charset=utf-8")
        .header("Lock-Token", format!("<{}>", token))
        .body(axum::body::Body::from(xml))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// Handle PROPFIND for root `/webdav`
async fn handle_root_propfind(state: &AdminState) -> Response {
    let buckets = state.buckets.read().await;
    let mut xml = String::from(
        r#"<?xml version="1.0" encoding="utf-8" ?>
<D:multistatus xmlns:D="DAV:">
    <D:response>
        <D:href>/webdav/</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype><D:collection/></D:resourcetype>
                <D:displayname>ShardedMonolith Storage</D:displayname>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
"#,
    );

    for b in buckets.values() {
        xml.push_str(&format!(
            r#"    <D:response>
        <D:href>/webdav/{}/</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype><D:collection/></D:resourcetype>
                <D:displayname>{}</D:displayname>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
"#,
            b.name, b.name
        ));
    }

    xml.push_str("</D:multistatus>");

    Response::builder()
        .status(StatusCode::from_u16(207).unwrap_or(StatusCode::MULTI_STATUS))
        .header(header::CONTENT_TYPE, "application/xml; charset=utf-8")
        .body(axum::body::Body::from(xml))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// Handle PROPFIND for bucket `/webdav/:bucket`
async fn handle_bucket_propfind(state: &AdminState, bucket: &str) -> Response {
    let objects = state.objects.read().await;
    let empty_vec = Vec::new();
    let mut obj_list = objects.get(bucket).cloned().unwrap_or(empty_vec);
    drop(objects);

    // Also include physical files sitting directly in the bucket folder (e.g. from virtual disk)
    let bucket_dir = state.storage_root.join(bucket);
    if let Ok(entries) = std::fs::read_dir(&bucket_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                if let Some(file_name) = path.file_name().and_then(|n| n.to_str()) {
                    if !file_name.starts_with('.') && !obj_list.iter().any(|o| o.key == file_name) {
                        let meta = entry.metadata().ok();
                        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
                        let mtime = meta
                            .and_then(|m| m.modified().ok())
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs())
                            .unwrap_or(0);
                        obj_list.push(ObjectModel {
                            key: file_name.to_string(),
                            size,
                            last_modified: mtime,
                            etag: format!("{:x}", size),
                            version_id: "disk-v1".to_string(),
                            content_type: "application/octet-stream".to_string(),
                            is_latest: true,
                            is_delete_marker: false,
                            tags: HashMap::new(),
                            erasure: crate::storage::metadata::ErasureInfo {
                                algorithm: "reed-solomon-simd".to_string(),
                                data_shards: 4,
                                parity_shards: 2,
                                shard_size: (size as usize + 3) / 4,
                            },
                        });
                    }
                }
            }
        }
    }

    let mut xml = format!(
        r#"<?xml version="1.0" encoding="utf-8" ?>
<D:multistatus xmlns:D="DAV:">
    <D:response>
        <D:href>/webdav/{}/</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype><D:collection/></D:resourcetype>
                <D:displayname>{}</D:displayname>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
"#,
        bucket, bucket
    );

    for obj in &obj_list {
        xml.push_str(&format!(
            r#"    <D:response>
        <D:href>/webdav/{}/{}</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype/>
                <D:getcontentlength>{}</D:getcontentlength>
                <D:getcontenttype>{}</D:getcontenttype>
                <D:getetag>"{}"</D:getetag>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
"#,
            bucket, obj.key, obj.size, obj.content_type, obj.etag
        ));
    }

    xml.push_str("</D:multistatus>");

    Response::builder()
        .status(StatusCode::from_u16(207).unwrap_or(StatusCode::MULTI_STATUS))
        .header(header::CONTENT_TYPE, "application/xml; charset=utf-8")
        .body(axum::body::Body::from(xml))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// Handle PROPFIND for single object
async fn handle_object_propfind(state: &AdminState, bucket: &str, key: &str) -> Response {
    let objects = state.objects.read().await;
    if let Some(list) = objects.get(bucket) {
        if let Some(obj) = list.iter().find(|o| o.key == key) {
            let xml = format!(
                r#"<?xml version="1.0" encoding="utf-8" ?>
<D:multistatus xmlns:D="DAV:">
    <D:response>
        <D:href>/webdav/{}/{}</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype/>
                <D:getcontentlength>{}</D:getcontentlength>
                <D:getcontenttype>{}</D:getcontenttype>
                <D:getetag>"{}"</D:getetag>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
</D:multistatus>"#,
                bucket, obj.key, obj.size, obj.content_type, obj.etag
            );

            return Response::builder()
                .status(StatusCode::from_u16(207).unwrap_or(StatusCode::MULTI_STATUS))
                .header(header::CONTENT_TYPE, "application/xml; charset=utf-8")
                .body(axum::body::Body::from(xml))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
        }
    }
    drop(objects);

    // Fallback: check physical file on disk
    let direct_path = state.storage_root.join(bucket).join(key);
    if direct_path.is_file() {
        if let Ok(meta) = direct_path.metadata() {
            let size = meta.len();
            let xml = format!(
                r#"<?xml version="1.0" encoding="utf-8" ?>
<D:multistatus xmlns:D="DAV:">
    <D:response>
        <D:href>/webdav/{}/{}</D:href>
        <D:propstat>
            <D:prop>
                <D:resourcetype/>
                <D:getcontentlength>{}</D:getcontentlength>
                <D:getcontenttype>application/octet-stream</D:getcontenttype>
                <D:getetag>"{:x}"</D:getetag>
            </D:prop>
            <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
    </D:response>
</D:multistatus>"#,
                bucket, key, size, size
            );

            return Response::builder()
                .status(StatusCode::from_u16(207).unwrap_or(StatusCode::MULTI_STATUS))
                .header(header::CONTENT_TYPE, "application/xml; charset=utf-8")
                .body(axum::body::Body::from(xml))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
        }
    }

    StatusCode::NOT_FOUND.into_response()
}

/// Handle GET for object with HTTP Range support for 4K video scrubbing
async fn handle_object_get(
    state: &AdminState,
    bucket: &str,
    key: &str,
    headers: &HeaderMap,
) -> Response {
    let rel_meta_dir = std::path::PathBuf::from(bucket).join(key);
    let part_path = rel_meta_dir.join("part.1");

    let data = match state.volume.read_file(&part_path) {
        Ok(d) => d,
        Err(_) => {
            let direct_file = state.storage_root.join(bucket).join(key);
            match std::fs::read(&direct_file) {
                Ok(d) => d,
                Err(_) => return StatusCode::NOT_FOUND.into_response(),
            }
        }
    };

    let total_len = data.len();

    // Check for Range header
    if let Some(range_val) = headers.get(header::RANGE).and_then(|r| r.to_str().ok()) {
        if let Some(stripped) = range_val.strip_prefix("bytes=") {
            let parts: Vec<&str> = stripped.split('-').collect();
            let start: usize = parts.first().and_then(|s| s.parse().ok()).unwrap_or(0);
            let end: usize = parts
                .get(1)
                .and_then(|s| s.parse().ok())
                .unwrap_or(total_len.saturating_sub(1));

            if start < total_len && start <= end {
                let actual_end = end.min(total_len - 1);
                let slice = &data[start..=actual_end];
                let content_range = format!("bytes {}-{}/{}", start, actual_end, total_len);

                return Response::builder()
                    .status(StatusCode::PARTIAL_CONTENT)
                    .header(header::CONTENT_RANGE, content_range)
                    .header(header::CONTENT_LENGTH, slice.len())
                    .header(header::ACCEPT_RANGES, "bytes")
                    .body(axum::body::Body::from(slice.to_vec()))
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
            }
        }
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_LENGTH, total_len)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .body(axum::body::Body::from(data))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// Handle PUT for object via WebDAV
async fn handle_object_put(
    state: &AdminState,
    bucket: &str,
    key: &str,
    data: Bytes,
) -> Response {
    let clean_key = key.trim_start_matches('/');
    let target_path = state.storage_root.join(bucket).join(clean_key);
    if let Some(parent) = target_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let temp_name = format!(
        ".tmp.{}.{}",
        target_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("obj"),
        Uuid::new_v4()
    );
    let temp_path = target_path
        .parent()
        .unwrap_or(&state.storage_root)
        .join(temp_name);
    if let Err(e) = std::fs::write(&temp_path, &data) {
        return (StatusCode::INTERNAL_SERVER_ERROR, format!("Write error: {}", e)).into_response();
    }
    if let Err(e) = std::fs::rename(&temp_path, &target_path) {
        return (StatusCode::INTERNAL_SERVER_ERROR, format!("Commit error: {}", e)).into_response();
    }

    state.sync_all_buckets_from_disk().await;
    StatusCode::CREATED.into_response()
}



#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::ops::gc::GarbageCollector;

    #[tokio::test]
    pub async fn test_webdav_options_and_propfind() {
        let temp_dir = std::env::temp_dir().join(format!("sharded_webdav_test_{}", Uuid::new_v4()));
        let (gc, _worker) = GarbageCollector::new(16);
        let state = AdminState::new(&temp_dir, gc);

        // Test OPTIONS
        let resp = handle_options();
        assert_eq!(resp.status(), StatusCode::OK);
        assert!(resp.headers().contains_key("DAV"));

        // Test Root PROPFIND
        let propfind_resp = handle_root_propfind(&state).await;
        assert_eq!(propfind_resp.status().as_u16(), 207);

        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}
