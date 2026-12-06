# ShardedMonolith ⚡
### High-Performance, Database-Free S3-Compatible Object Storage System in Rust

ShardedMonolith is an ultra-fast, zero-database, S3-compatible distributed object storage engine featuring deterministic SipHash prefix sharding, Reed-Solomon SIMD erasure coding, an atomic volume engine, crash-safe `xl.meta` binary MessagePack metadata, AWS SigV4 authentication, and a native desktop management console (React 19 + Tauri v2 Desktop).

---

## 🚀 1-Click Launch (All Operating Systems)

ShardedMonolith launches directly into the Native Desktop Application with zero CLI prompts or interactive menus. The S3 storage engine, network ports, storage directories, and cluster topology are managed and controlled directly from the UI.

### 1. Windows (PowerShell or Double-Click)
- **Double-Click**: Double-click [`start.bat`](start.bat) in File Explorer.
- **PowerShell**:
  ```powershell
  .\start.ps1
  ```

---

### 2. Linux, macOS, Unix & WSL
Make the script executable and run:
```bash
chmod +x start.sh
./start.sh
```

---

### 3. Universal Python Runner (Cross-Platform)
If you have Python 3 installed:
```bash
python start.py
```

---

## 🎛️ In-App Engine Controls & Granular Settings

Every aspect of the S3 storage engine and desktop console is controllable in real time from the UI:

- **1-Click Engine Lifecycle**:
  - `▶ Start S3 Engine` / `⏹ Stop Engine` / `🔄 Restart Engine` directly from the top header bar.
  - Live status indicator badge (`Online`, `Starting`, `Stopped`, `Error`) with process PID and uptime counter.
- **Network & Ports**:
  - Custom S3 REST Gateway Port (default: `9000`).
  - Network Bind Address (`0.0.0.0` for full LAN/mesh access vs `127.0.0.1` for local isolation).
- **Storage & Disks**:
  - Storage Root folder selector with native OS folder browser dialog (`open`).
  - 16-disk physical array topography with Reed-Solomon SIMD $4+2$ parity.
- **Security & SigV4 Authentication**:
  - 1-click toggle to bypass AWS SigV4 signature verification (`SKIP_AUTH=1`) for simple curl/local testing.
  - Master IAM Root Access Key & Secret Key display with quick copy to clipboard.
- **Diagnostics & Live Logs**:
  - Real-time terminal log console streaming engine stdout/stderr.
  - Search filter, auto-scroll lock, copy logs, and export diagnostic telemetry bundles.
- **Configuration Management**:
  - Unsaved changes indicator and "Apply & Restart" banner.
  - Import / Export configuration as JSON, and "Reset to Factory Defaults" with confirmation safeguard.

---

## 🌐 Endpoints & Services

When the S3 engine is started (default port `9000`):

| Service | URL | Description |
|---|---|---|
| **S3 REST Gateway** | `http://localhost:9000` | S3-compatible API (`PUT`, `GET`, `DELETE`, `HEAD`, multipart) |
| **Virtual Disk (WebDAV)** | `http://localhost:9000/webdav` | Mount your buckets as a local disk drive (`S:\`, `/Volumes`, `/mnt`) |
| **Admin API** | `http://localhost:9000/admin/api` | Cluster management, bucket governance, bit-rot radar, IAM API |
| **Prometheus Metrics** | `http://localhost:9000/metrics` | Prometheus metrics scrape endpoint |
| **Cluster Telemetry** | `http://localhost:9000/minio/v2/metrics/cluster` | MinIO-compatible telemetry endpoint |

---

## 🔑 Default Credentials & Configuration

### Default IAM Admin Credentials
- **Access Key**: `AKIAC3TRZVVGI3D`
- **Secret Key**: `s3_master_k2b2n74r6jnfkixi32`
- **Role**: `FullAdmin`

### Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `9000` | Port for the S3 Gateway |
| `STORAGE_ROOT` | `./data` | Directory where storage disks and metadata are persisted |
| `SKIP_AUTH` | `0` | Set to `1` to bypass AWS SigV4 verification |
| `RUST_LOG` | `info` | Rust tracing filter level (`error`, `warn`, `info`, `debug`, `trace`) |
