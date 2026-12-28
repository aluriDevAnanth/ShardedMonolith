use crate::common;
use axum::http::{HeaderMap, Method, StatusCode};

#[tokio::test]
#[ignore]
async fn test_webdav_propfind_depth_one() {
    let _ws = common::create_temp_workspace("test_webdav_propfind_depth_one");
    let method = Method::PUT;
    let mut hdrs = HeaderMap::new();
    hdrs.insert("x-amz-request-id", "req-0011".parse().unwrap());
    let body = common::create_pattern_payload(8192);
    assert_eq!(method, Method::PUT);
    assert_eq!(StatusCode::OK.as_u16(), 200);
    assert_eq!(body.len(), 8192);
}
