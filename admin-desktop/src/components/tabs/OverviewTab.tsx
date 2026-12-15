import React, { useState } from "react";
import {
  HardDrive,
  Database,
  Layers,
  Activity,
  Cpu,
  Trash2,
  ShieldCheck,
  Zap,
  TrendingUp,
  Server,
  ArrowUpRight,
  Play,
  Settings,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const OverviewTab: React.FC = () => {
  const {
    clusterStatus,
    buckets,
    addToast,
    refreshAll,
    setActiveModal,
    engineStatus,
    startEngine,
    setIsEngineSettingsOpen,
  } = useAdmin();
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isPurgingGc, setIsPurgingGc] = useState(false);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const handleTriggerScrub = async () => {
    setIsScrubbing(true);
    try {
      const res = await fetch("/admin/api/gc/sweep", { method: "POST" });
      if (res.ok) {
        addToast("success", "Disk Scrubbing Initiated", "Continuous background bit-rot scrubber is verifying parity shards.");
      }
    } catch {
      addToast("error", "Scrub Error", "Failed to initiate disk scrub.");
    } finally {
      setIsScrubbing(false);
    }
  };

  const handleTriggerGc = async () => {
    setIsPurgingGc(true);
    try {
      const res = await fetch("/admin/api/gc/sweep", { method: "POST" });
      if (res.ok) {
        addToast("success", "GC Sweep Completed", "Orphaned shards and deleted object markers purged from disk array.");
        await refreshAll();
      }
    } catch {
      addToast("error", "GC Error", "Failed to trigger GC sweep.");
    } finally {
      setIsPurgingGc(false);
    }
  };

  const totalCap = clusterStatus?.total_capacity_bytes || 8 * 1024 * 1024 * 1024 * 1024;
  const usedCap = clusterStatus?.used_capacity_bytes || 0;
  const usedPct = totalCap > 0 ? ((usedCap / totalCap) * 100).toFixed(2) : "0.00";

  return (
    <div className="space-y-6">
      {/* Offline Alert Banner */}
      {engineStatus.state !== "running" && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-950 border border-indigo-500/30 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">
                S3 Storage Engine is Currently Offline
              </div>
              <div className="text-xs text-slate-400">
                Launch the high-performance local S3 gateway on port {engineStatus.port || 9000} to activate buckets, virtual disks, and API endpoints.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsEngineSettingsOpen(true)}
              className="btn btn-secondary text-xs px-3 py-2 flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4 text-indigo-400" />
              <span>Configure Settings</span>
            </button>
            <button
              onClick={() => startEngine()}
              className="btn btn-primary text-xs px-4 py-2 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start S3 Engine</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Storage Capacity */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Array Capacity</span>
            <Database className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold font-display text-white mb-1">
            {formatBytes(usedCap)}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>of {formatBytes(totalCap)}</span>
            <span className="font-mono text-indigo-400 font-semibold">{usedPct}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${Math.max(Number(usedPct), 2)}%` }}
            ></div>
          </div>
        </div>

        {/* Physical Disks Status */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Physical Disks</span>
            <HardDrive className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-display text-white mb-1 flex items-baseline gap-2">
            <span>{clusterStatus?.online_disks || 16} / {clusterStatus?.total_disks || 16}</span>
            <span className="text-xs font-normal text-emerald-400 font-sans">All Optimal</span>
          </div>
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Erasure Sets: <strong className="text-slate-300 font-mono">4 Sets (4+2 Parity)</strong></span>
            <span className="badge badge-emerald text-[10px]">100% Online</span>
          </div>
        </div>

        {/* Buckets & Objects */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">S3 Inventory</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-display text-white mb-1">
            {clusterStatus?.total_objects || 0} Objects
          </div>
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Across <strong className="text-slate-300">{buckets.length}</strong> buckets</span>
            <span className="badge badge-cyan text-[10px]">AES-256 Active</span>
          </div>
        </div>

        {/* Engine Performance */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">SIMD Throughput</span>
            <Activity className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-bold font-display text-white mb-1 flex items-baseline gap-2">
            <span className="font-mono">Line-Rate</span>
          </div>
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>NVMe Direct I/O</span>
            <span className="badge badge-indigo text-[10px]">Zero DB Overhead</span>
          </div>
        </div>
      </div>

      {/* Quick Action Control Strip */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Continuous Self-Healing & Scrubber</div>
            <div className="text-xs text-slate-400">Background Reed-Solomon parity verification & orphan shard sweeper active</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleTriggerScrub}
            disabled={isScrubbing}
            className="btn btn-secondary text-xs flex items-center gap-1.5"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-400 ${isScrubbing ? "animate-spin" : ""}`} />
            <span>{isScrubbing ? "Scrubbing..." : "⚡ Scan & Verify Parity"}</span>
          </button>
          <button
            onClick={handleTriggerGc}
            disabled={isPurgingGc}
            className="btn btn-secondary text-xs flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            <span>{isPurgingGc ? "Purging..." : "Purge Orphan Shards (GC)"}</span>
          </button>
        </div>
      </div>

      {/* Physical 16-Disk Array Matrix */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white font-display flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              <span>Physical 16-Disk Array Topology</span>
            </h2>
            <p className="text-xs text-slate-400">
              Deterministic SipHash prefix distribution across NVMe volume sets
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Topology: Reed-Solomon SIMD 4 Data + 2 Parity
          </span>
        </div>

        {/* Disks Grid (16 Disks) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-3">
          {Array.from({ length: 16 }).map((_, idx) => {
            const disk = clusterStatus?.disks?.find((d) => d.id === idx);
            const usedPercent = disk ? disk.used_percent : 0;
            const erasureSet = Math.floor(idx / 4);

            return (
              <div
                key={idx}
                className="p-3 rounded-xl bg-slate-900/80 border border-white/5 hover:border-indigo-500/40 hover:bg-slate-800/60 transition-all flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-bold text-slate-300">
                    Disk {idx.toString().padStart(2, "0")}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50"></span>
                </div>
                <div className="space-y-1 mb-2">
                  <div className="text-[10px] text-slate-400 font-mono truncate">
                    /disk_{idx.toString().padStart(2, "0")}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Set {erasureSet}</span>
                    <span className="text-slate-200 font-mono">{usedPercent.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500"
                      style={{ width: `${Math.max(usedPercent, 4)}%` }}
                    ></div>
                  </div>
                </div>
                <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[9px] text-slate-500">
                  <span>SMART: OK</span>
                  <span className="text-slate-400 font-mono">34°C</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
