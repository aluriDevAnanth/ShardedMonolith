import React from "react";
import {
  HardDrive,
  FolderOpen,
  PlusCircle,
  ExternalLink,
  Activity,
  CheckCircle2,
  Trash2,
  Disc,
  Play,
  Monitor,
  Apple,
  Terminal,
  HelpCircle,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const VirtualDisksTab: React.FC = () => {
  const {
    virtualDisks,
    setActiveModal,
    unmountDisk,
    openInFileManager,
    buckets,
  } = useAdmin();

  const isWindows = navigator.userAgent.includes("Windows");
  const isMac = navigator.userAgent.includes("Mac");

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="glass-panel p-6 bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-cyan-950/30 border-cyan-500/20">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="badge badge-cyan text-xs font-mono font-semibold">
                Cross-Platform Virtual Disk Engine
              </span>
              <span className="text-xs text-slate-400">Zero-Driver & High Performance FUSE</span>
            </div>
            <h2 className="text-xl font-bold font-display text-white">
              Native Operating System Drive Mounts
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Mount any S3 storage bucket directly into your operating system. Seamlessly drag-and-drop gigabyte files, stream 4K MKV videos in VLC via HTTP Byte-Range, and open project files in VS Code directly from Windows Explorer, Finder, or Nautilus.
            </p>
          </div>

          <button
            onClick={() => setActiveModal("mount_disk")}
            className="btn btn-cyan text-xs py-2.5 px-4 flex items-center gap-2 flex-shrink-0 shadow-lg shadow-cyan-500/20"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Mount Bucket as Drive</span>
          </button>
        </div>

        {/* OS Platform Matrix Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-4 border-t border-white/5 text-xs">
          <div className={`p-2.5 rounded-lg border ${isWindows ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300" : "bg-slate-900/40 border-white/5 text-slate-400"}`}>
            <div className="font-semibold flex items-center gap-1.5 text-white mb-0.5">
              <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              <span>Windows Explorer</span>
            </div>
            <span className="text-[11px] leading-tight">Drive Letters: <strong className="font-mono text-cyan-300">S:\</strong>, <strong className="font-mono text-cyan-300">Z:\</strong> in "This PC"</span>
          </div>

          <div className={`p-2.5 rounded-lg border ${isMac ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300" : "bg-slate-900/40 border-white/5 text-slate-400"}`}>
            <div className="font-semibold flex items-center gap-1.5 text-white mb-0.5">
              <Apple className="w-3.5 h-3.5 text-slate-200" />
              <span>macOS Finder</span>
            </div>
            <span className="text-[11px] leading-tight">Native Volume: <strong className="font-mono text-slate-300">/Volumes/&lt;bucket&gt;</strong> on Desktop</span>
          </div>

          <div className="p-2.5 rounded-lg border bg-slate-900/40 border-white/5 text-slate-400">
            <div className="font-semibold flex items-center gap-1.5 text-white mb-0.5">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Linux FUSE</span>
            </div>
            <span className="text-[11px] leading-tight">Mount Point: <strong className="font-mono text-emerald-300">/mnt/&lt;bucket&gt;</strong> in Nautilus/Dolphin</span>
          </div>
        </div>
      </div>

      {/* Active Drives Table */}
      <div className="glass-panel overflow-hidden">
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Active Mounted Virtual Disks</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {virtualDisks.length} Drives Online
          </span>
        </div>

        {virtualDisks.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Disc className="w-10 h-10 text-slate-600 mx-auto animate-pulse" />
            <h4 className="text-sm font-semibold text-slate-300">No Virtual Drives Mounted</h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Mount an S3 bucket to appear as a physical drive letter (e.g. <span className="font-mono text-slate-200">S:\</span>) in Windows File Explorer or native macOS/Linux volume.
            </p>
            <button
              onClick={() => setActiveModal("mount_disk")}
              className="btn btn-cyan text-xs mx-auto mt-2"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Mount Drive Now</span>
            </button>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-slate-900/60 text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Drive / Mount Point</th>
                <th className="py-2.5 px-3 font-semibold">Target Bucket</th>
                <th className="py-2.5 px-3 font-semibold">Engine Tier</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Active Handles</th>
                <th className="py-2.5 px-3 font-semibold">Throughput</th>
                <th className="py-2.5 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {virtualDisks.map((disk) => (
                <tr key={disk.mount_id} className="hover:bg-white/5 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-cyan-300 text-sm flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-cyan-400" />
                    <span>{disk.mount_point}</span>
                  </td>
                  <td className="py-3 px-3 font-medium text-white font-mono">
                    {disk.bucket}
                  </td>
                  <td className="py-3 px-3 text-slate-400">
                    <span className="badge badge-indigo text-[10px]">
                      {disk.engine}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="badge badge-emerald text-[10px] flex items-center gap-1.5">
                      <span className="status-dot status-dot-online"></span>
                      <span>Mounted</span>
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300">
                    {disk.active_handles || 1} file handles
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-400 text-[11px]">
                    <span className="text-emerald-400">R: {disk.read_mbps.toFixed(1)} MB/s</span> •{" "}
                    <span className="text-indigo-400">W: {disk.write_mbps.toFixed(1)} MB/s</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openInFileManager(disk.mount_point, disk.bucket)}
                        className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                        title="Open in Windows File Explorer / macOS Finder"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Open</span>
                      </button>

                      <button
                        onClick={() => unmountDisk(disk.mount_point)}
                        className="btn btn-danger text-xs py-1 px-2.5 flex items-center gap-1"
                        title="Unmount virtual drive"
                      >
                        <span>⏏️ Unmount</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Direct Capabilities Showcase Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400">
            <Play className="w-4 h-4" />
            <h4 className="text-xs font-semibold text-white">Line-Rate 4K Video Streaming</h4>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Double-click 40GB MKV or MP4 files directly from the mounted drive in VLC without downloading the whole file. Supported by HTTP Byte-Range pipelining in the storage engine.
          </p>
        </div>

        <div className="glass-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-indigo-400">
            <FolderOpen className="w-4 h-4" />
            <h4 className="text-xs font-semibold text-white">Transparent Drag-and-Drop</h4>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Drag multi-gigabyte folders from your desktop directly into <span className="font-mono text-slate-200">S:\</span>. The engine splits files into SIMD Reed-Solomon shards on the fly.
          </p>
        </div>

        <div className="glass-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400">
            <Activity className="w-4 h-4" />
            <h4 className="text-xs font-semibold text-white">Direct App Integration</h4>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Open documents and databases directly into Microsoft Word, Adobe Photoshop, or VS Code from the mounted volume with standard OS file locking.
          </p>
        </div>
      </div>
    </div>
  );
};
