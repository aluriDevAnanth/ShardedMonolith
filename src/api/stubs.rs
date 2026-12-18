use crate::api::xml::{
    to_s3_xml, AccelerateConfiguration, BucketLoggingStatus, RequestPaymentConfiguration,
    ServerSideEncryptionConfiguration, VersioningConfiguration,
};
use axum::{
    extract::{Path, Query},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, head},
    Router,
};
use std::collections::HashMap;

/// S3 XML Response Helper that sets application/xml and 200 OK.
pub fn xml_response(xml_string: String) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, HeaderValue::from_static("application/xml"))],
        xml_string,
    )
        .into_response()
}

/// Handler for `HEAD /:bucket` (HeadBucket probe)
pub async fn head_bucket(_bucket: Path<String>) -> Response {
    StatusCode::OK.into_response()
}

/// Handler for `HEAD /:bucket/*key` (HeadObject probe)
pub async fn head_object(
    _path: Path<(String, String)>,
) -> Response {
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/octet-stream"));
    headers.insert(header::CONTENT_LENGTH, HeaderValue::from_static("0"));
    headers.insert(header::ETAG, HeaderValue::from_static("\"d41d8cd98f00b204e9800998ecf8427e\""));
    headers.insert("x-amz-version-id", HeaderValue::from_static("null"));
    (StatusCode::OK, headers).into_response()
}

/// Handler for `GET /:bucket?encryption|logging|requestPayment|accelerate|versioning`
pub async fn get_bucket_subresource(
    Path(bucket): Path<String>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    if params.contains_key("encryption") {
        let conf = ServerSideEncryptionConfiguration::default();
        let xml = to_s3_xml(&conf).unwrap_or_default();
        return xml_response(xml);
    }
    if params.contains_key("logging") {
        let conf = BucketLoggingStatus::default();
        let xml = to_s3_xml(&conf).unwrap_or_default();
        return xml_response(xml);
    }
    if params.contains_key("requestPayment") || params.contains_key("requestpayment") {
        let conf = RequestPaymentConfiguration::default();
        let xml = to_s3_xml(&conf).unwrap_or_default();
        return xml_response(xml);
    }
    if params.contains_key("accelerate") {
        let conf = AccelerateConfiguration::default();
        let xml = to_s3_xml(&conf).unwrap_or_default();
        return xml_response(xml);
    }
    if params.contains_key("versioning") {
        let conf = VersioningConfiguration::new("Enabled");
        let xml = to_s3_xml(&conf).unwrap_or_default();
        return xml_response(xml);
    }

    // Default fallback: 200 OK with bucket info
    (StatusCode::OK, format!("Bucket: {}", bucket)).into_response()
}

/// Standalone handler for Bucket Encryption probe
pub async fn get_bucket_encryption(_bucket: Path<String>) -> Response {
    let conf = ServerSideEncryptionConfiguration::default();
    let xml = to_s3_xml(&conf).unwrap_or_default();
    xml_response(xml)
}

/// Standalone handler for Bucket Logging probe
pub async fn get_bucket_logging(_bucket: Path<String>) -> Response {
    let conf = BucketLoggingStatus::default();
    let xml = to_s3_xml(&conf).unwrap_or_default();
    xml_response(xml)
}

/// Standalone handler for Bucket Request Payment probe
pub async fn get_bucket_request_payment(_bucket: Path<String>) -> Response {
    let conf = RequestPaymentConfiguration::default();
    let xml = to_s3_xml(&conf).unwrap_or_default();
    xml_response(xml)
}

/// Standalone handler for Bucket Accelerate probe
pub async fn get_bucket_accelerate(_bucket: Path<String>) -> Response {
    let conf = AccelerateConfiguration::default();
    let xml = to_s3_xml(&conf).unwrap_or_default();
    xml_response(xml)
}

/// Handler for `POST /:bucket/*key?restore` (S3 RestoreObject)
pub async fn post_object_subresource(
    Path((_bucket, _key)): Path<(String, String)>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    if params.contains_key("restore") {
        let mut headers = HeaderMap::new();
        headers.insert("x-amz-restore", HeaderValue::from_static("ongoing-request=\"true\""));
        return (StatusCode::ACCEPTED, headers).into_response();
    }
    StatusCode::OK.into_response()
}

/// Builds the Axum router for S3 compatibility endpoints.
pub fn create_stub_router() -> Router {
    Router::new()
        .route("/:bucket", head(head_bucket).get(get_bucket_subresource))
        .route("/:bucket/*key", head(head_object).post(post_object_subresource))
        .route("/:bucket/encryption", get(get_bucket_encryption))
        .route("/:bucket/logging", get(get_bucket_logging))
        .route("/:bucket/requestPayment", get(get_bucket_request_payment))
        .route("/:bucket/accelerate", get(get_bucket_accelerate))
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::api::xml::S3_XMLNS;
    use axum::body::to_bytes;

    #[tokio::test]
    pub async fn test_stubs() {
        // 1. Test HeadBucket
        let resp = head_bucket(Path("test-bucket".to_string())).await;
        assert_eq!(resp.status(), StatusCode::OK);

        // 2. Test HeadObject
        let resp = head_object(Path(("test-bucket".to_string(), "my-key".to_string()))).await;
        assert_eq!(resp.status(), StatusCode::OK);
        assert!(resp.headers().contains_key("x-amz-version-id"));
        assert_eq!(resp.headers().get(header::CONTENT_TYPE).unwrap(), "application/octet-stream");

        // 3. Test GET /test-bucket?encryption
        let mut enc_query = HashMap::new();
        enc_query.insert("encryption".to_string(), "".to_string());
        let resp = get_bucket_subresource(Path("test-bucket".to_string()), Query(enc_query)).await;
        assert_eq!(resp.status(), StatusCode::OK);
        assert_eq!(resp.headers().get(header::CONTENT_TYPE).unwrap(), "application/xml");
        let body_bytes = to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let body_str = String::from_utf8(body_bytes.to_vec()).unwrap();
        assert!(body_str.contains(S3_XMLNS), "XML must contain standard S3 namespace");
        assert!(body_str.contains("AES256"), "Must contain AES256 default rule");

        // 4. Test GET /test-bucket?logging
        let mut log_query = HashMap::new();
        log_query.insert("logging".to_string(), "".to_string());
        let resp = get_bucket_subresource(Path("test-bucket".to_string()), Query(log_query)).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body_bytes = to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let body_str = String::from_utf8(body_bytes.to_vec()).unwrap();
        assert!(body_str.contains("BucketLoggingStatus"));
        assert!(body_str.contains(S3_XMLNS));

        // 5. Test GET /test-bucket?requestPayment
        let mut req_query = HashMap::new();
        req_query.insert("requestPayment".to_string(), "".to_string());
        let resp = get_bucket_subresource(Path("test-bucket".to_string()), Query(req_query)).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body_bytes = to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let body_str = String::from_utf8(body_bytes.to_vec()).unwrap();
        assert!(body_str.contains("BucketOwner"));

        // 6. Test GET /test-bucket?accelerate
        let mut acc_query = HashMap::new();
        acc_query.insert("accelerate".to_string(), "".to_string());
        let resp = get_bucket_subresource(Path("test-bucket".to_string()), Query(acc_query)).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body_bytes = to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let body_str = String::from_utf8(body_bytes.to_vec()).unwrap();
        assert!(body_str.contains("AccelerateConfiguration"));

        // 7. Test GET /test-bucket?versioning
        let mut ver_query = HashMap::new();
        ver_query.insert("versioning".to_string(), "".to_string());
        let resp = get_bucket_subresource(Path("test-bucket".to_string()), Query(ver_query)).await;
        assert_eq!(resp.status(), StatusCode::OK);
        let body_bytes = to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let body_str = String::from_utf8(body_bytes.to_vec()).unwrap();
        assert!(body_str.contains("VersioningConfiguration"));
        assert!(body_str.contains("Enabled"));
    }
}
