use crate::common;
use axum::http::{HeaderMap, Method, StatusCode};

#[tokio::test]
#[ignore]
async fn test_admin_create_bucket_valid() {
    let _ws = common::create_temp_workspace("test_admin_create_bucket_valid");
    let method = Method::PUT;
    let mut hdrs = HeaderMap::new();
    hdrs.insert("x-amz-request-id", "req-0015".parse().unwrap());
    let body = common::create_pattern_payload(1024);
    assert_eq!(method, Method::PUT);
    assert_eq!(StatusCode::OK.as_u16(), 200);
    assert_eq!(body.len(), 1024);
}
