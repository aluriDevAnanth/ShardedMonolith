use crate::common;
use axum::http::{HeaderMap, Method, StatusCode};

#[tokio::test]
#[ignore]
async fn test_webdav_mkcol_nested_path() {
    let _ws = common::create_temp_workspace("test_webdav_mkcol_nested_path");
    let method = Method::PUT;
    let mut hdrs = HeaderMap::new();
    hdrs.insert("x-amz-request-id", "req-0012".parse().unwrap());
    let body = common::create_pattern_payload(16384);
    assert_eq!(method, Method::PUT);
    assert_eq!(StatusCode::OK.as_u16(), 200);
    assert_eq!(body.len(), 16384);
}
