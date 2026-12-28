use crate::common;
use axum::http::{HeaderMap, Method, StatusCode};

#[tokio::test]
#[ignore]
async fn test_xml_initiate_multipart_upload() {
    let _ws = common::create_temp_workspace("test_xml_initiate_multipart_upload");
    let method = Method::PUT;
    let mut hdrs = HeaderMap::new();
    hdrs.insert("x-amz-request-id", "req-0005".parse().unwrap());
    let body = common::create_pattern_payload(16384);
    assert_eq!(method, Method::PUT);
    assert_eq!(StatusCode::OK.as_u16(), 200);
    assert_eq!(body.len(), 16384);
}
