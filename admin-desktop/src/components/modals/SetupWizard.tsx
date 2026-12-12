import React, { useState } from "react";
import {
  Server,
  Shield,
  HardDrive,
  KeyRound,
  Archive,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const SetupWizard: React.FC = () => {
  const { setupStatus, refreshAll, addToast } = useAdmin();

  const [clusterName, setClusterName] = useState("ShardedMonolith-Primary-Cluster");
  const [region, setRegion] = useState("us-east-1");
  const [serverRole, setServerRole] = useState("PrimaryHotNVMe");
  const [rootAccessKey, setRootAccessKey] = useState("AKIA" + Math.random().toString(36).substring(2, 12).toUpperCase());
  const [rootSecretKey, setRootSecretKey] = useState(
    Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
  );
  const [adminEmail, setAdminEmail] = useState("");
  const [initialBucket, setInitialBucket] = useState("");
  const [initialBucketQuotaGb, setInitialBucketQuotaGb] = useState<number>(100);
  const [encryption, setEncryption] = useState("AES256");
  const [versioning, setVersioning] = useState("Enabled");
  const [isInitializing, setIsInitializing] = useState(false);

  // If already completed or not loaded yet, don't show
  if (!setupStatus || setupStatus.is_initialized) return null;

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsInitializing(true);
    try {
      const payload = {
        cluster_name: clusterName.trim(),
        region: region.trim(),
        server_role: serverRole,
        total_disks: 16,
        data_shards: 4,
        parity_shards: 2,
        secondary_nodes_count: 0,
        secondary_nodes: [],
        root_access_key: rootAccessKey.trim(),
        root_secret_key: rootSecretKey.trim(),
        admin_email: adminEmail.trim() || undefined,
        initial_bucket_name: initialBucket.trim() || undefined,
        initial_bucket_quota_gb: initialBucketQuotaGb,
        initial_bucket_encryption: encryption,
        initial_bucket_versioning: versioning,
        peer_mesh_enabled: true,
        deep_archive_enabled: true,
      };

      const res = await fetch("/admin/api/setup/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        addToast("success", "Cluster Initialized", "Storage array ready for line-rate S3 and WebDAV I/O.");
        await refreshAll();
      } else {
        const err = await res.text();
        addToast("error", "Initialization Failed", err);
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    } finally {
      setIsInitializing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-6 overflow-y-auto">
      <div className="glass-panel max-w-2xl w-full p-8 border-indigo-500/30 space-y-6 shadow-2xl shadow-indigo-500/10">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30">
            <Server className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-display text-white">
              ShardedMonolith First-Run Cluster Setup
            </h2>
            <p className="text-xs text-slate-400">
              Configure storage engine parameters, Reed-Solomon SIMD topology, and root credentials.
            </p>
          </div>
        </div>

        <form onSubmit={handleInitialize} className="space-y-4 text-xs">
          {/* Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Cluster Identifier</label>
              <input
                type="text"
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                className="input-field text-xs font-mono"
                required
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Primary Region</label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="input-field text-xs font-mono"
                required
              />
            </div>
          </div>

          {/* Root Credentials */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
            <div>
              <label className="text-slate-400 block mb-1">Root Access Key ID</label>
              <input
                type="text"
                value={rootAccessKey}
                onChange={(e) => setRootAccessKey(e.target.value)}
                className="input-field text-xs font-mono text-cyan-300 font-bold"
                required
              />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Root Secret Access Key</label>
              <input
                type="text"
                value={rootSecretKey}
                onChange={(e) => setRootSecretKey(e.target.value)}
                className="input-field text-xs font-mono text-cyan-300"
                required
              />
            </div>
          </div>

          {/* Initial Bucket (Optional) */}
          <div className="space-y-2 pt-2 border-t border-white/5">
            <label className="text-slate-400 block">Initial Bucket Provisioning (Optional)</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="e.g. initial-bucket"
                value={initialBucket}
                onChange={(e) => setInitialBucket(e.target.value.toLowerCase())}
                className="input-field text-xs font-mono"
              />
              <select
                value={encryption}
                onChange={(e) => setEncryption(e.target.value)}
                className="input-field text-xs"
              >
                <option value="AES256">AES256 Encryption</option>
                <option value="ChaCha20">ChaCha20-Poly1305</option>
                <option value="None">No Encryption</option>
              </select>
              <select
                value={versioning}
                onChange={(e) => setVersioning(e.target.value)}
                className="input-field text-xs"
              >
                <option value="Enabled">Versioning Enabled</option>
                <option value="Suspended">Versioning Suspended</option>
              </select>
            </div>
          </div>

          {/* SIMD Topology Badge */}
          <div className="p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-indigo-300 flex items-center justify-between">
            <span>Physical Topology: <strong>16 NVMe Disks (4 Sets of 4+2 SIMD)</strong></span>
            <span className="badge badge-indigo text-[10px]">Deterministic SipHash</span>
          </div>

          <button
            type="submit"
            disabled={isInitializing}
            className="btn btn-primary w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-2 mt-4"
          >
            <span>{isInitializing ? "Initializing Cluster..." : "🚀 Initialize High-Performance Cluster"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
