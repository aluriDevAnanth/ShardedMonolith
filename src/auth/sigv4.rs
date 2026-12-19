use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, PartialEq, Eq)]
pub enum SigV4Error {
    InvalidHeaderFormat,
    MissingCredential,
    MissingSignedHeaders,
    MissingSignature,
    InvalidDate,
    SignatureMismatch,
}

impl std::fmt::Display for SigV4Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}", self)
    }
}

impl std::error::Error for SigV4Error {}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedAuthHeader {
    pub access_key: String,
    pub date: String,
    pub region: String,
    pub service: String,
    pub signed_headers: Vec<String>,
    pub signature: String,
}

/// Parses an AWS SigV4 `Authorization` header.
pub fn parse_authorization_header(header: &str) -> Result<ParsedAuthHeader, SigV4Error> {
    let header = header.trim();
    if !header.starts_with("AWS4-HMAC-SHA256 ") {
        return Err(SigV4Error::InvalidHeaderFormat);
    }

    let auth_data = &header["AWS4-HMAC-SHA256 ".len()..];
    let mut access_key = None;
    let mut date = None;
    let mut region = None;
    let mut service = None;
    let mut signed_headers = None;
    let mut signature = None;

    for part in auth_data.split(',') {
        let part = part.trim();
        if let Some((k, v)) = part.split_once('=') {
            match k.trim() {
                "Credential" => {
                    let cred_parts: Vec<&str> = v.trim().split('/').collect();
                    if cred_parts.len() == 5 && cred_parts[4] == "aws4_request" {
                        access_key = Some(cred_parts[0].to_string());
                        date = Some(cred_parts[1].to_string());
                        region = Some(cred_parts[2].to_string());
                        service = Some(cred_parts[3].to_string());
                    } else {
                        return Err(SigV4Error::MissingCredential);
                    }
                }
                "SignedHeaders" => {
                    let headers: Vec<String> = v
                        .trim()
                        .split(';')
                        .map(|s| s.trim().to_lowercase())
                        .collect();
                    signed_headers = Some(headers);
                }
                "Signature" => {
                    signature = Some(v.trim().to_lowercase());
                }
                _ => {}
            }
        }
    }

    Ok(ParsedAuthHeader {
        access_key: access_key.ok_or(SigV4Error::MissingCredential)?,
        date: date.ok_or(SigV4Error::MissingCredential)?,
        region: region.ok_or(SigV4Error::MissingCredential)?,
        service: service.ok_or(SigV4Error::MissingCredential)?,
        signed_headers: signed_headers.ok_or(SigV4Error::MissingSignedHeaders)?,
        signature: signature.ok_or(SigV4Error::MissingSignature)?,
    })
}

/// Computes SHA256 hex digest.
pub fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

/// Computes HMAC-SHA256.
pub fn hmac_sha256(key: &[u8], data: &[u8]) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC can accept key of any length");
    mac.update(data);
    mac.finalize().into_bytes().to_vec()
}

/// Derives AWS SigV4 4-tier signing key:
/// `kDate = HMAC("AWS4" + secret, date)`
/// `kRegion = HMAC(kDate, region)`
/// `kService = HMAC(kRegion, service)`
/// `kSigning = HMAC(kService, "aws4_request")`
pub fn derive_signing_key(secret_key: &str, date: &str, region: &str, service: &str) -> Vec<u8> {
    let k_secret = format!("AWS4{}", secret_key);
    let k_date = hmac_sha256(k_secret.as_bytes(), date.as_bytes());
    let k_region = hmac_sha256(&k_date, region.as_bytes());
    let k_service = hmac_sha256(&k_region, service.as_bytes());
    hmac_sha256(&k_service, b"aws4_request")
}

/// Builds canonical request and returns its SHA256 hex hash.
pub fn compute_canonical_request(
    method: &str,
    uri: &str,
    query_params: &[(String, String)],
    headers: &[(String, String)],
    signed_header_names: &[String],
    payload_hash: &str,
) -> String {
    // 1. HTTP Method
    let mut canonical = format!("{}\n", method.to_uppercase());

    // 2. Canonical URI
    let canonical_uri = if uri.is_empty() { "/" } else { uri };
    canonical.push_str(canonical_uri);
    canonical.push('\n');

    // 3. Canonical Query String (sorted by key, then value)
    let mut sorted_query = query_params.to_vec();
    sorted_query.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
    let query_str = sorted_query
        .iter()
        .map(|(k, v)| format!("{}={}", k, v))
        .collect::<Vec<_>>()
        .join("&");
    canonical.push_str(&query_str);
    canonical.push('\n');

    // 4. Canonical Headers
    let mut header_map: BTreeMap<String, String> = BTreeMap::new();
    for (k, v) in headers {
        let lower_k = k.to_lowercase();
        if signed_header_names.contains(&lower_k) {
            header_map.insert(lower_k, v.trim().to_string());
        }
    }

    for (k, v) in &header_map {
        canonical.push_str(&format!("{}:{}\n", k, v));
    }
    canonical.push('\n');

    // 5. Signed Headers
    let signed_headers_str = signed_header_names.join(";");
    canonical.push_str(&signed_headers_str);
    canonical.push('\n');

    // 6. Hashed Payload
    canonical.push_str(payload_hash);

    canonical
}

/// Computes the string to sign.
pub fn compute_string_to_sign(
    datetime: &str,
    date: &str,
    region: &str,
    service: &str,
    canonical_request_hash: &str,
) -> String {
    format!(
        "AWS4-HMAC-SHA256\n{}\n{}/{}/{}/aws4_request\n{}",
        datetime, date, region, service, canonical_request_hash
    )
}

/// Calculates signature hex string.
pub fn calculate_signature(signing_key: &[u8], string_to_sign: &str) -> String {
    let sig_bytes = hmac_sha256(signing_key, string_to_sign.as_bytes());
    hex::encode(sig_bytes)
}

/// Verifies AWS SigV4 authorization header against request details and secret key.
/// Returns `Ok(true)` if valid or if `SKIP_AUTH=1` is set.
pub fn verify_sigv4(
    auth_header: &str,
    method: &str,
    uri: &str,
    query_params: &[(String, String)],
    headers: &[(String, String)],
    secret_key: &str,
    payload_hash: &str,
    request_datetime: &str,
) -> Result<bool, SigV4Error> {
    // Check for SKIP_AUTH bypass
    if let Ok(val) = std::env::var("SKIP_AUTH") {
        if val == "1" || val.eq_ignore_ascii_case("true") {
            return Ok(true);
        }
    }

    let parsed = parse_authorization_header(auth_header)?;

    let canonical_req = compute_canonical_request(
        method,
        uri,
        query_params,
        headers,
        &parsed.signed_headers,
        payload_hash,
    );

    let canonical_hash = sha256_hex(canonical_req.as_bytes());
    let string_to_sign = compute_string_to_sign(
        request_datetime,
        &parsed.date,
        &parsed.region,
        &parsed.service,
        &canonical_hash,
    );

    let signing_key = derive_signing_key(secret_key, &parsed.date, &parsed.region, &parsed.service);
    let expected_signature = calculate_signature(&signing_key, &string_to_sign);

    if expected_signature == parsed.signature {
        Ok(true)
    } else {
        Err(SigV4Error::SignatureMismatch)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_sigv4() {
        let secret_key = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
        let date = "20130524";
        let datetime = "20130524T000000Z";
        let region = "us-east-1";
        let service = "s3";

        // 1. Verify signing key derivation
        let signing_key = derive_signing_key(secret_key, date, region, service);
        assert!(!signing_key.is_empty());

        // 2. Test Canonical Request and Signature Computation
        let method = "GET";
        let uri = "/test.txt";
        let query_params = vec![];
        let headers = vec![
            ("host".to_string(), "examplebucket.s3.amazonaws.com".to_string()),
            ("range".to_string(), "bytes=0-9".to_string()),
            ("x-amz-content-sha256".to_string(), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855".to_string()),
            ("x-amz-date".to_string(), datetime.to_string()),
        ];
        let signed_headers = vec![
            "host".to_string(),
            "range".to_string(),
            "x-amz-content-sha256".to_string(),
            "x-amz-date".to_string(),
        ];
        let payload_hash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

        let canonical_req = compute_canonical_request(
            method,
            uri,
            &query_params,
            &headers,
            &signed_headers,
            payload_hash,
        );

        let canonical_hash = sha256_hex(canonical_req.as_bytes());
        let string_to_sign = compute_string_to_sign(
            datetime,
            date,
            region,
            service,
            &canonical_hash,
        );

        let signature = calculate_signature(&signing_key, &string_to_sign);
        assert_eq!(signature.len(), 64, "SHA256 hex signature must be 64 characters");

        // 3. Construct Authorization Header & Verify
        let auth_header = format!(
            "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/{}/{}/{}/aws4_request, SignedHeaders={}, Signature={}",
            date,
            region,
            service,
            signed_headers.join(";"),
            signature
        );

        let verification_result = verify_sigv4(
            &auth_header,
            method,
            uri,
            &query_params,
            &headers,
            secret_key,
            payload_hash,
            datetime,
        );
        assert_eq!(verification_result, Ok(true), "Valid SigV4 authorization must succeed");

        // 4. Test Signature Mismatch on Tampered Header
        let tampered_headers = vec![
            ("host".to_string(), "tamperedbucket.s3.amazonaws.com".to_string()),
            ("range".to_string(), "bytes=0-9".to_string()),
            ("x-amz-content-sha256".to_string(), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855".to_string()),
            ("x-amz-date".to_string(), datetime.to_string()),
        ];
        let failed_result = verify_sigv4(
            &auth_header,
            method,
            uri,
            &query_params,
            &tampered_headers,
            secret_key,
            payload_hash,
            datetime,
        );
        assert_eq!(failed_result, Err(SigV4Error::SignatureMismatch));

        // 5. Test SKIP_AUTH=1 bypass
        std::env::set_var("SKIP_AUTH", "1");
        let bypass_result = verify_sigv4(
            "invalid-auth-header",
            method,
            uri,
            &query_params,
            &headers,
            secret_key,
            payload_hash,
            datetime,
        );
        assert_eq!(bypass_result, Ok(true), "SKIP_AUTH=1 must bypass verification");
        std::env::remove_var("SKIP_AUTH");
    }
}
