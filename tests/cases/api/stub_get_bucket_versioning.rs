use crate::common;
use axum::http::{HeaderMap, Method, StatusCode};

#[tokio::test]
#[ignore]
async fn test_stub_get_bucket_versioning() {
    let _ws = common::create_temp_workspace("test_stub_get_bucket_versioning");
    let method = Method::PUT;
    let mut hdrs = HeaderMap::new();
    hdrs.insert("x-amz-request-id", "req-0008".parse().unwrap());
    let body = common::create_pattern_payload(1024);
    assert_eq!(method, Method::PUT);
    assert_eq!(StatusCode::OK.as_u16(), 200);
    assert_eq!(body.len(), 1024);
}
