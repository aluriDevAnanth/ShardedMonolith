use std::collections::BTreeMap;

/// Handles SIMD-accelerated Reed-Solomon erasure coding and reconstruction across multiple storage topologies.
#[derive(Debug, Clone)]
pub struct ErasureCoder {
    pub data_shards: usize,
    pub parity_shards: usize,
}

impl ErasureCoder {
    /// Creates a new `ErasureCoder` with given data and parity shard counts.
    pub fn new(data_shards: usize, parity_shards: usize) -> Result<Self, String> {
        if data_shards == 0 {
            return Err("Data shard count must be greater than 0".to_string());
        }
        Ok(Self {
            data_shards,
            parity_shards,
        })
    }

    /// Hot NVMe Production Topology Preset: 4 Data + 2 Parity (Survives 2 disk drops, 50% overhead)
    pub fn hot_nvme() -> Self {
        Self::new(4, 2).unwrap()
    }

    /// Warm HDD DR / Regional Edge Topology Preset: 8 Data + 2 Parity (Survives 2 disk drops, only 25% overhead)
    pub fn warm_hdd() -> Self {
        Self::new(8, 2).unwrap()
    }

    /// Cold Direct Archive / JBOD Topology Preset: 1 Data + 0 Parity (Direct pass-through, 0% overhead)
    pub fn cold_direct() -> Self {
        Self::new(1, 0).unwrap()
    }

    /// Calculates shard size with ceiling division and 2-byte even alignment:
    /// `raw_shard_size = (len + data_shards - 1) / data_shards`
    /// `shard_size = if raw_shard_size % 2 != 0 { raw_shard_size + 1 } else { raw_shard_size }`
    pub fn calculate_shard_size(payload_len: usize, data_shards: usize) -> usize {
        if payload_len == 0 {
            0
        } else {
            let raw = (payload_len + data_shards - 1) / data_shards;
            if raw % 2 != 0 {
                raw + 1
            } else {
                raw
            }
        }
    }

    /// Encodes arbitrary byte payload into `data_shards + parity_shards` slices.
    /// Returns the vector of all shards and the original data length.
    pub fn encode(&self, data: &[u8]) -> Result<(Vec<Vec<u8>>, usize), String> {
        let original_len = data.len();
        if original_len == 0 {
            let empty_shards = vec![Vec::new(); self.data_shards + self.parity_shards];
            return Ok((empty_shards, 0));
        }

        // Fast-path for 1+0 Direct Pass-through (Cold Storage / Single Volume)
        if self.parity_shards == 0 && self.data_shards == 1 {
            return Ok((vec![data.to_vec()], original_len));
        }

        let shard_size = Self::calculate_shard_size(original_len, self.data_shards);
        let total_data_size = shard_size * self.data_shards;

        // Pad input data with zero bytes to match total_data_size
        let mut padded_data = Vec::with_capacity(total_data_size);
        padded_data.extend_from_slice(data);
        padded_data.resize(total_data_size, 0u8);

        // Split padded data into data shards
        let mut data_shards: Vec<Vec<u8>> = Vec::with_capacity(self.data_shards);
        for chunk in padded_data.chunks_exact(shard_size) {
            data_shards.push(chunk.to_vec());
        }

        // Generate parity (recovery) shards using reed-solomon-simd if parity > 0
        let mut all_shards = data_shards;
        if self.parity_shards > 0 {
            let data_refs: Vec<&[u8]> = all_shards.iter().map(|s| s.as_slice()).collect();
            let recovery_shards = reed_solomon_simd::encode(self.data_shards, self.parity_shards, &data_refs)
                .map_err(|e| format!("ReedSolomon encoding failed: {:?}", e))?;
            all_shards.extend(recovery_shards);
        }

        Ok((all_shards, original_len))
    }

    /// Reconstructs the original data from a collection of shards where some may be `None`.
    pub fn reconstruct(
        &self,
        shards: &[Option<Vec<u8>>],
        original_len: usize,
    ) -> Result<Vec<u8>, String> {
        let total_expected = self.data_shards + self.parity_shards;
        if shards.len() != total_expected {
            return Err(format!(
                "Expected {} total shards, got {}",
                total_expected,
                shards.len()
            ));
        }

        if original_len == 0 {
            return Ok(Vec::new());
        }

        // Direct 1+0 fast pass-through
        if self.parity_shards == 0 && self.data_shards == 1 {
            return match &shards[0] {
                Some(data) => Ok(data.clone()),
                None => Err("Cold direct shard is missing".to_string()),
            };
        }

        let present_count = shards.iter().filter(|s| s.is_some()).count();
        if present_count < self.data_shards {
            return Err(format!(
                "Cannot reconstruct: need at least {} shards, but only {} are present",
                self.data_shards, present_count
            ));
        }

        // Check if all data shards are already present (no recovery needed)
        let all_data_present = shards[..self.data_shards].iter().all(|s| s.is_some());
        if all_data_present {
            let mut payload = Vec::with_capacity(original_len);
            for s in &shards[..self.data_shards] {
                if let Some(shard_data) = s {
                    payload.extend_from_slice(shard_data);
                }
            }
            payload.truncate(original_len);
            return Ok(payload);
        }

        // Separate present data and parity shards with their original indexes
        let mut available_data: Vec<(usize, &[u8])> = Vec::new();
        for (i, shard_opt) in shards[..self.data_shards].iter().enumerate() {
            if let Some(ref shard) = shard_opt {
                available_data.push((i, shard.as_slice()));
            }
        }

        let mut available_parity: Vec<(usize, &[u8])> = Vec::new();
        for (i, shard_opt) in shards[self.data_shards..].iter().enumerate() {
            if let Some(ref shard) = shard_opt {
                available_parity.push((i, shard.as_slice()));
            }
        }

        // Reconstruct missing data shards
        let restored_map: BTreeMap<usize, Vec<u8>> = reed_solomon_simd::decode(
            self.data_shards,
            self.parity_shards,
            available_data,
            available_parity,
        )
        .map_err(|e| format!("ReedSolomon decoding failed: {:?}", e))?;

        // Assemble all data shards 0..data_shards
        let mut reconstructed_payload = Vec::new();
        for i in 0..self.data_shards {
            if let Some(ref shard) = shards[i] {
                reconstructed_payload.extend_from_slice(shard);
            } else if let Some(restored_shard) = restored_map.get(&i) {
                reconstructed_payload.extend_from_slice(restored_shard);
            } else {
                return Err(format!("Data shard {} was not recovered", i));
            }
        }

        reconstructed_payload.truncate(original_len);
        Ok(reconstructed_payload)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    #[test]
    pub fn test_erasure_reconstruction() {
        let coder = ErasureCoder::hot_nvme();
        let payload = b"High-Performance Rust S3-Compatible Object Storage with SIMD Reed-Solomon!";

        // 1. Encode payload into 4 data + 2 parity shards = 6 shards
        let (encoded_shards, original_len) = coder.encode(payload).expect("Encoding failed");
        assert_eq!(encoded_shards.len(), 6);

        // 2. Simulate loss of 1 data shard (index 1) and 1 parity shard (index 4)
        let mut corrupted_shards: Vec<Option<Vec<u8>>> = encoded_shards
            .into_iter()
            .map(Some)
            .collect();
        corrupted_shards[1] = None; // Drop data shard #2
        corrupted_shards[4] = None; // Drop parity shard #1

        // 3. Reconstruct payload
        let reconstructed = coder
            .reconstruct(&corrupted_shards, original_len)
            .expect("Reconstruction failed");

        assert_eq!(
            reconstructed, payload,
            "Reconstructed payload must match original data byte-for-byte"
        );
    }

    #[test]
    pub fn test_warm_and_cold_topologies() {
        // Test Warm HDD 8+2
        let warm_coder = ErasureCoder::warm_hdd();
        let payload = b"Warm Regional Edge DR Payload with 8 data shards and 2 recovery parity shards!";
        let (shards, len) = warm_coder.encode(payload).unwrap();
        assert_eq!(shards.len(), 10);

        let mut corrupted: Vec<Option<Vec<u8>>> = shards.into_iter().map(Some).collect();
        corrupted[0] = None; // drop data 0
        corrupted[7] = None; // drop data 7
        let restored = warm_coder.reconstruct(&corrupted, len).unwrap();
        assert_eq!(restored, payload);

        // Test Cold Direct 1+0
        let cold_coder = ErasureCoder::cold_direct();
        let (cold_shards, cold_len) = cold_coder.encode(payload).unwrap();
        assert_eq!(cold_shards.len(), 1);
        let cold_restored = cold_coder.reconstruct(&[Some(cold_shards[0].clone())], cold_len).unwrap();
        assert_eq!(cold_restored, payload);
    }
}

