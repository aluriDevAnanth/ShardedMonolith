use serde::{Deserialize, Serialize};

pub const S3_XMLNS: &str = "http://s3.amazonaws.com/doc/2006-03-01/";

/// Helper to serialize any S3 XML struct into standard XML with XML header.
pub fn to_s3_xml<T: Serialize>(val: &T) -> Result<String, quick_xml::DeError> {
    let xml_body = quick_xml::se::to_string(val)?;
    Ok(format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n{}", xml_body))
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "ServerSideEncryptionConfiguration")]
pub struct ServerSideEncryptionConfiguration {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
    #[serde(rename = "Rule")]
    pub rule: ServerSideEncryptionRule,
}

impl Default for ServerSideEncryptionConfiguration {
    fn default() -> Self {
        Self {
            xmlns: S3_XMLNS.to_string(),
            rule: ServerSideEncryptionRule {
                apply_server_side_encryption_by_default: ApplyServerSideEncryptionByDefault {
                    sse_algorithm: "AES256".to_string(),
                },
                bucket_key_enabled: true,
            },
        }
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
pub struct ServerSideEncryptionRule {
    #[serde(rename = "ApplyServerSideEncryptionByDefault")]
    pub apply_server_side_encryption_by_default: ApplyServerSideEncryptionByDefault,
    #[serde(rename = "BucketKeyEnabled")]
    pub bucket_key_enabled: bool,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
pub struct ApplyServerSideEncryptionByDefault {
    #[serde(rename = "SSEAlgorithm")]
    pub sse_algorithm: String,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "BucketLoggingStatus")]
pub struct BucketLoggingStatus {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
}

impl Default for BucketLoggingStatus {
    fn default() -> Self {
        Self {
            xmlns: S3_XMLNS.to_string(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "RequestPaymentConfiguration")]
pub struct RequestPaymentConfiguration {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
    #[serde(rename = "Payer")]
    pub payer: String,
}

impl Default for RequestPaymentConfiguration {
    fn default() -> Self {
        Self {
            xmlns: S3_XMLNS.to_string(),
            payer: "BucketOwner".to_string(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "AccelerateConfiguration")]
pub struct AccelerateConfiguration {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
}

impl Default for AccelerateConfiguration {
    fn default() -> Self {
        Self {
            xmlns: S3_XMLNS.to_string(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "VersioningConfiguration")]
pub struct VersioningConfiguration {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
    #[serde(rename = "Status")]
    pub status: String,
}

impl VersioningConfiguration {
    pub fn new(status: &str) -> Self {
        Self {
            xmlns: S3_XMLNS.to_string(),
            status: status.to_string(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "GetObjectAttributesResponse")]
pub struct GetObjectAttributesResponse {
    #[serde(rename = "@xmlns")]
    pub xmlns: String,
    #[serde(rename = "ETag")]
    pub etag: String,
    #[serde(rename = "Checksum", skip_serializing_if = "Option::is_none")]
    pub checksum: Option<ChecksumInfo>,
    #[serde(rename = "ObjectSize")]
    pub object_size: u64,
    #[serde(rename = "StorageClass")]
    pub storage_class: String,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
pub struct ChecksumInfo {
    #[serde(rename = "ChecksumSHA256", skip_serializing_if = "Option::is_none")]
    pub checksum_sha256: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Clone)]
#[serde(rename = "Error")]
pub struct ErrorResponse {
    #[serde(rename = "Code")]
    pub code: String,
    #[serde(rename = "Message")]
    pub message: String,
    #[serde(rename = "Resource")]
    pub resource: String,
    #[serde(rename = "RequestId")]
    pub request_id: String,
}
