export interface DiskStatus {
  id: number;
  path: string;
  status: string;
  used_percent: number;
  erasure_set: number;
}

export interface ClusterStatusResponse {
  cluster_name: string;
  status: string;
  uptime_seconds: number;
  total_disks: number;
  online_disks: number;
  erasure_sets: number;
  total_capacity_bytes: number;
  used_capacity_bytes: number;
  total_objects: number;
  total_buckets: number;
  iops_read: number;
  iops_write: number;
  network_in_mbps: number;
  network_out_mbps: number;
  disks: DiskStatus[];
}

export interface BucketModel {
  name: string;
  region: string;
  created_at: number;
  versioning: string;
  encryption: string;
  quota_bytes: number;
  used_bytes: number;
  object_count: number;
  tags: Record<string, string>;
}

export interface ErasureInfo {
  algorithm: string;
  data_shards: number;
  parity_shards: number;
  shard_size: number;
}

export interface ObjectModel {
  key: string;
  size: number;
  last_modified: number;
  etag: string;
  version_id: string;
  content_type: string;
  is_latest: boolean;
  is_delete_marker: boolean;
  tags: Record<string, string>;
  erasure: ErasureInfo;
}

export interface ObjectListResponse {
  bucket: string;
  prefix: string;
  objects: ObjectModel[];
  folders: string[];
}

export interface LifecycleRule {
  id: string;
  prefix: string;
  enabled: boolean;
  expiration_days: number;
  noncurrent_expiration_days: number;
  abort_incomplete_multipart_days: number;
}

export interface ObjectLockConfig {
  enabled: boolean;
  mode: string;
  retention_days: number;
  legal_hold: boolean;
}

export interface CorsRule {
  allowed_origins: string[];
  allowed_methods: string[];
  allowed_headers: string[];
  expose_headers: string[];
  max_age_seconds: number;
}

export interface WebsiteConfig {
  enabled: boolean;
  index_document: string;
  error_document: string;
  redirect_all_to?: string;
}

export interface NotificationRule {
  id: string;
  events: string[];
  endpoint_url: string;
}

export interface BucketConfig {
  lifecycle_rules: LifecycleRule[];
  object_lock?: ObjectLockConfig;
  policy?: string;
  cors_rules: CorsRule[];
  website?: WebsiteConfig;
  notifications: NotificationRule[];
}

export interface MultipartUploadInfo {
  upload_id: string;
  bucket: string;
  key: string;
  initiated_at: number;
  parts_count: number;
  total_size_bytes: number;
}

export interface VirtualDiskInfo {
  mount_id: string;
  bucket: string;
  mount_point: string;
  status: string;
  engine: string;
  mounted_at: number;
  read_mbps: number;
  write_mbps: number;
  active_handles: number;
}

export interface MountDiskRequest {
  bucket: string;
  mount_point: string;
  engine?: string;
}

export interface IamKeyRecord {
  access_key: string;
  secret_key: string;
  role: string;
  created_at: number;
}

export interface MeshNode {
  node_id: string;
  endpoint: string;
  region: string;
  role: {
    ActiveEdge?: { topology: string };
    DeepStorage?: { topology: string };
  } | string;
  is_active: boolean;
  last_heartbeat_secs: number;
}

export interface RestoreJob {
  job_id: string;
  bucket: string;
  key: string;
  tier: string;
  status: string;
  requested_at: number;
  expires_at?: number;
}

export interface RegionCorruptionMetric {
  region: string;
  total_objects: number;
  total_shards: number;
  healthy_shards: number;
  corrupted_shards: number;
  corruption_pct: number;
}

export interface CorruptionSummaryResponse {
  global_corruption_pct: number;
  total_scanned_shards: number;
  total_repaired_shards: number;
  regions: RegionCorruptionMetric[];
}

export interface AuditEvent {
  id: string;
  timestamp: number;
  method: string;
  path: string;
  status: number;
  client_ip: string;
  latency_ms: number;
}

export interface InitialNodeConfig {
  node_id: string;
  endpoint: string;
  region: string;
  role: string;
  is_active?: boolean;
}

export interface SetupConfig {
  is_completed: boolean;
  cluster_name: string;
  region: string;
  server_role: string;
  total_disks: number;
  data_shards: number;
  parity_shards: number;
  secondary_nodes_count: number;
  secondary_nodes: InitialNodeConfig[];
  root_access_key: string;
  admin_email?: string;
  peer_mesh_enabled: boolean;
  deep_archive_enabled: boolean;
  initialized_at: number;
}

export interface SetupStatusResponse {
  is_initialized: boolean;
  config?: SetupConfig;
}

export interface PresignedUrlResponse {
  url: string;
  expires_at: number;
  method: string;
}

export type TabId =
  | "overview"
  | "buckets"
  | "objects"
  | "virtual_disks"
  | "bucket_config"
  | "mesh"
  | "glacier"
  | "corruption"
  | "iam"
  | "audit"
  | "logs";

export interface DbLogRecord {
  id: number;
  timestamp: number;
  iso_time: string;
  level: string;
  target: string;
  message: string;
  bucket?: string;
  client_ip?: string;
  status_code?: number;
  duration_ms?: number;
  metadata: any;
}

export interface DbLogQueryResult {
  total: number;
  page: number;
  page_size: number;
  logs: DbLogRecord[];
}

export interface LogFileInfo {
  relative_path: string;
  file_name: string;
  date: string;
  size_bytes: number;
  modified_at: number;
}

export interface LogQueryParams {
  level?: string;
  target?: string;
  bucket?: string;
  search?: string;
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_order?: string;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
}

export interface EngineConfig {
  port: number;
  bind_addr: string;
  storage_root: string;
  skip_auth: boolean;
  log_level: string;
  auto_start: boolean;
}

export interface EngineStatusInfo {
  state: "stopped" | "starting" | "running" | "error";
  pid: number | null;
  port: number;
  storage_root: string;
  error_message: string | null;
  uptime_seconds: number;
}

