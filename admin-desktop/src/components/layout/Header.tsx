import React from "react";
import {
  RefreshCw,
  Download,
  FolderOpen,
  Server,
  Play,
  Square,
  Settings,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const Header: React.FC = () => {
  const {
    activeTab,
    clusterStatus,
    refreshAll,
    isLoading,
    downloadDiagnosticBundle,
    openInFileManager,
    activeBucket,
    engineStatus,
    startEngine,
    stopEngine,
    restartEngine,
    setIsEngineSettingsOpen,
  } = useAdmin();

  const getTabTitle = () => {
    switch (activeTab) {
      case "overview":
        return "Cluster Overview & Physical 16-Disk Array";
      case "buckets":
        return "Buckets & Storage Quotas";
      case "objects":
        return `Object Explorer ${activeBucket ? `• ${activeBucket}` : ""}`;
      case "virtual_disks":
        return "Cross-Platform Virtual Disk Console";
      case "bucket_config":
        return "Bucket Governance, ILM & Security Policies";
      case "mesh":
        return "Active-Active Multi-Master Mesh Topology";
      case "glacier":
        return "S3 Glacier Rehydration Engine";
      case "corruption":
        return "Regional Bit-Rot Health Radar";
      case "iam":
        return "IAM Credentials & Role Access";
      case "audit":
        return "Live Audit Stream & Event Logs";
      default:
        return "Admin Console";
    }
  };

  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
  };

  return (
    <header className="h-16 px-6 border-b border-white/5 bg-slate-950/60 backdrop-blur-xl flex items-center justify-between z-10">
      {/* Title & Path */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-base font-semibold text-white font-display">
            {getTabTitle()}
          </h1>
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span>Cluster: <strong className="text-slate-300 font-normal">{clusterStatus?.cluster_name || "Primary"}</strong></span>
            <span>•</span>
            <span>Uptime: <strong className="text-slate-300 font-mono font-normal">{formatUptime(clusterStatus?.uptime_seconds || engineStatus.uptime_seconds || 0)}</strong></span>
          </div>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-2.5">
        {/* Engine Lifecycle Controls */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900/80 border border-white/10">
          {engineStatus.state === "running" ? (
            <>
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 font-mono font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Port {engineStatus.port}</span>
              </div>
              <button
                onClick={() => restartEngine()}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Restart S3 Storage Engine"
              >
                <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              </button>
              <button
                onClick={() => stopEngine()}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                title="Stop S3 Storage Engine"
              >
                <Square className="w-3.5 h-3.5 text-rose-400" />
              </button>
            </>
          ) : engineStatus.state === "starting" ? (
            <div className="flex items-center gap-2 px-3 py-1 text-xs text-amber-400 font-medium">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Starting S3 Engine...</span>
            </div>
          ) : (
            <button
              onClick={() => startEngine()}
              className="btn btn-primary text-xs py-1 px-3 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              title="Start ShardedMonolith S3 Storage Engine"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start S3 Engine</span>
            </button>
          )}

          {/* Settings Modal Toggle */}
          <button
            onClick={() => setIsEngineSettingsOpen(true)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors border-l border-white/5 ml-0.5"
            title="Configure S3 Engine & System Settings"
          >
            <Settings className="w-4 h-4 text-indigo-400" />
          </button>
        </div>

        {/* Open WebDAV Root in File Explorer */}
        <button
          onClick={() => openInFileManager(undefined, activeBucket || undefined)}
          className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 border-white/10"
          title="Open S3 WebDAV Mount in native Windows File Explorer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
          <span>Explorer</span>
        </button>

        {/* 1-Click Diagnostic Bundle Export */}
        <button
          onClick={downloadDiagnosticBundle}
          className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 border-white/10"
          title="Download complete diagnostic telemetry bundle"
        >
          <Download className="w-3.5 h-3.5 text-indigo-400" />
          <span>Diagnostics</span>
        </button>

        {/* Manual Refresh */}
        <button
          onClick={refreshAll}
          disabled={isLoading}
          className="btn btn-secondary text-xs py-1.5 px-2.5 border-white/10"
          title="Refresh cluster telemetry"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-slate-300 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>
    </header>
  );
};
