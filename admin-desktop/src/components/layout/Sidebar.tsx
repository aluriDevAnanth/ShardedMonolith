import React from "react";
import {
  Activity,
  Archive,
  FolderTree,
  HardDrive,
  Sliders,
  Network,
  Snowflake,
  Radio,
  KeyRound,
  FileText,
  Database,
  PlusCircle,
  ExternalLink,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { TabId } from "../../types/admin";

interface NavItem {
  id: TabId;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  color?: string;
}

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, virtualDisks, setActiveModal, clusterStatus } = useAdmin();

  const navItems: NavItem[] = [
    { id: "overview", label: "Cluster Health", icon: <Activity className="w-4 h-4" /> },
    { id: "buckets", label: "Buckets & Quotas", icon: <Archive className="w-4 h-4" /> },
    { id: "objects", label: "Object Explorer", icon: <FolderTree className="w-4 h-4" /> },
    {
      id: "virtual_disks",
      label: "Virtual Disks",
      icon: <HardDrive className="w-4 h-4" />,
      badge: virtualDisks.length > 0 ? virtualDisks.length : undefined,
      color: "text-cyan-400",
    },
    { id: "bucket_config", label: "Bucket Governance", icon: <Sliders className="w-4 h-4" /> },
    { id: "mesh", label: "Active Mesh", icon: <Network className="w-4 h-4" /> },
    { id: "glacier", label: "Glacier Restore", icon: <Snowflake className="w-4 h-4" /> },
    { id: "corruption", label: "Bit-Rot Radar", icon: <Radio className="w-4 h-4" /> },
    { id: "iam", label: "IAM & Credentials", icon: <KeyRound className="w-4 h-4" /> },
    { id: "audit", label: "Audit & Stream", icon: <FileText className="w-4 h-4" /> },
    { id: "logs", label: "Logs & Observability", icon: <Database className="w-4 h-4" />, color: "text-amber-400" },
  ];

  return (
    <aside className="w-64 flex-shrink-0 flex flex-col h-screen border-r border-white/5 bg-slate-950/80 backdrop-blur-xl">
      {/* Brand Header */}
      <div className="p-5 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-indigo-400/30">
            <HardDrive className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-base tracking-tight text-white">ShardedMonolith</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="status-dot status-dot-online"></span>
              <span>S3 SIMD Engine</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation List */}
      <div className="flex-1 py-4 px-3 overflow-y-auto space-y-1">
        <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Management Console
        </div>
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 shadow-sm shadow-indigo-500/10"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={isActive ? "text-indigo-400" : item.color || "text-slate-400"}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Virtual Disk Quick Widget */}
      <div className="p-3.5 m-3 rounded-xl bg-slate-900/60 border border-white/5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-semibold text-slate-300">Virtual Disks</span>
          </div>
          <span className="text-[11px] font-mono text-cyan-400">
            {virtualDisks.length} Active
          </span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Mount buckets as local drive letters (<span className="text-slate-200 font-mono">S:\</span>) or volumes in File Explorer.
        </p>
        <button
          onClick={() => setActiveModal("mount_disk")}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/25 transition-all"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Mount New Drive</span>
        </button>
      </div>

      {/* Footer Info */}
      <div className="p-3.5 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-500">
        <span>v0.1.0 • All-In-One</span>
        <span className="font-mono text-slate-400">{clusterStatus?.online_disks || 16}/16 Disks</span>
      </div>
    </aside>
  );
};
