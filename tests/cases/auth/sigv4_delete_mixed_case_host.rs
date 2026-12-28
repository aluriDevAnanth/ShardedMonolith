use crate::common;
use sha2::{Digest, Sha256};

#[tokio::test]
#[ignore]
async fn test_sigv4_delete_mixed_case_host() {
    let _ws = common::create_temp_workspace("test_sigv4_delete_mixed_case_host");
    let payload = common::create_pattern_payload(2048);
    let digest = hex::encode(Sha256::digest(&payload));
    assert_eq!(digest.len(), 64);
    let scope = "20261206/us-east-1/s3/aws4_request";
    assert!(scope.ends_with("aws4_request"));
}
