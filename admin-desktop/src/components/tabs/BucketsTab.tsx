import React, { useState } from "react";
import {
  Archive,
  Plus,
  Search,
  HardDrive,
  FolderOpen,
  Sliders,
  Trash2,
  Shield,
  Layers,
  Lock,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const BucketsTab: React.FC = () => {
  const {
    buckets,
    setActiveBucket,
    setActiveTab,
    setActiveModal,
    setModalData,
    addToast,
    refreshBuckets,
  } = useAdmin();
  const [searchTerm, setSearchTerm] = useState("");

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const formatDate = (timestamp: number) => {
    if (!timestamp) return "Just now";
    return new Date(timestamp * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleDeleteBucket = async (bucketName: string) => {
    if (!confirm(`Are you sure you want to delete bucket '${bucketName}' and all its contents?`)) {
      return;
    }
    try {
      const res = await fetch(`/admin/api/buckets/${encodeURIComponent(bucketName)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        addToast("success", "Bucket Deleted", `Bucket '${bucketName}' removed.`);
        await refreshBuckets();
      } else {
        const err = await res.text();
        addToast("error", "Delete Failed", err);
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  const filtered = buckets.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Search & Create Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search buckets by name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-9 text-xs"
          />
        </div>

        <button
          onClick={() => setActiveModal("create_bucket")}
          className="btn btn-primary text-xs flex items-center gap-2 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create Bucket</span>
        </button>
      </div>

      {/* Buckets Grid */}
      {filtered.length === 0 ? (
        <div className="glass-panel p-12 text-center space-y-3">
          <Archive className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-base font-semibold text-slate-300">No buckets found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {searchTerm
              ? "No buckets match your search filter."
              : "Create your first S3 bucket to start storing and streaming objects."}
          </p>
          {!searchTerm && (
            <button
              onClick={() => setActiveModal("create_bucket")}
              className="btn btn-primary text-xs mx-auto mt-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Bucket</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((bucket) => {
            const quota = bucket.quota_bytes || 0;
            const used = bucket.used_bytes || 0;
            const quotaPct = quota > 0 ? ((used / quota) * 100).toFixed(1) : "Unlimited";

            return (
              <div key={bucket.name} className="glass-card p-5 flex flex-col justify-between">
                <div className="space-y-3">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                        <Archive className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm text-white font-mono break-all">
                          {bucket.name}
                        </h3>
                        <span className="text-[11px] text-slate-400">
                          {bucket.region || "us-east-1"} • {formatDate(bucket.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Pills */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="badge badge-indigo text-[10px] flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      <span>{bucket.versioning || "Suspended"}</span>
                    </span>
                    <span className="badge badge-emerald text-[10px] flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>{bucket.encryption || "AES256"}</span>
                    </span>
                  </div>

                  {/* Usage & Quota Bar */}
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Used: <strong className="font-mono text-white">{formatBytes(used)}</strong></span>
                      <span className="text-slate-400 text-[11px]">
                        {quota > 0 ? `Quota: ${formatBytes(quota)} (${quotaPct}%)` : "No Quota limit"}
                      </span>
                    </div>
                    {quota > 0 && (
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                          style={{ width: `${Math.min(Number(quotaPct), 100)}%` }}
                        ></div>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Total Objects: <strong className="text-slate-200 font-mono">{bucket.object_count || 0}</strong>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-4 mt-4 border-t border-white/5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setActiveBucket(bucket.name);
                        setActiveTab("objects");
                      }}
                      className="btn btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1"
                      title="Explore Objects in this bucket"
                    >
                      <FolderOpen className="w-3 h-3 text-cyan-400" />
                      <span>Explore</span>
                    </button>
                    <button
                      onClick={() => {
                        setModalData({ bucket: bucket.name });
                        setActiveModal("mount_disk");
                      }}
                      className="btn btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1"
                      title="Mount as Virtual Disk in OS File Manager"
                    >
                      <HardDrive className="w-3 h-3 text-indigo-400" />
                      <span>Mount</span>
                    </button>
                    <button
                      onClick={() => {
                        setActiveBucket(bucket.name);
                        setActiveTab("bucket_config");
                      }}
                      className="btn btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1"
                      title="Configure ILM, CORS, and policies"
                    >
                      <Sliders className="w-3 h-3 text-slate-300" />
                      <span>Config</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handleDeleteBucket(bucket.name)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                    title="Delete bucket"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
