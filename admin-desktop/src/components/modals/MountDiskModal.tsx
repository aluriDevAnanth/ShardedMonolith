import React, { useState, useEffect } from "react";
import { X, HardDrive, PlusCircle, Monitor, Apple, Terminal } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const MountDiskModal: React.FC = () => {
  const { activeModal, setActiveModal, modalData, buckets, mountDisk } = useAdmin();

  const isWindows = typeof navigator !== "undefined" && navigator.userAgent.includes("Windows");
  const isMac = typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");

  const [targetBucket, setTargetBucket] = useState<string>(
    modalData?.bucket || (buckets.length > 0 ? buckets[0].name : "")
  );

  useEffect(() => {
    if (modalData?.bucket) {
      setTargetBucket(modalData.bucket);
    } else if (!targetBucket && buckets.length > 0) {
      setTargetBucket(buckets[0].name);
    }
  }, [modalData, buckets, targetBucket]);

  const defaultMountPoint = isWindows
    ? "S:"
    : isMac
    ? `/Volumes/${modalData?.bucket || (buckets[0]?.name || "storage")}`
    : `/mnt/${modalData?.bucket || (buckets[0]?.name || "storage")}`;

  const [mountPoint, setMountPoint] = useState<string>(defaultMountPoint);

  const defaultEngine = isWindows
    ? "Windows Local Drive Subsystem (Direct NVMe/Disk)"
    : isMac
    ? "macOS mount_webdav"
    : "Linux fuse3";

  const [engine, setEngine] = useState<string>(defaultEngine);
  const [isMounting, setIsMounting] = useState(false);

  if (activeModal !== "mount_disk") return null;

  const handleMount = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveBucket = targetBucket || modalData?.bucket || (buckets.length > 0 ? buckets[0].name : "");
    if (!effectiveBucket || !mountPoint.trim()) return;

    setIsMounting(true);
    try {
      const ok = await mountDisk(effectiveBucket, mountPoint.trim(), engine);
      if (ok) {
        setActiveModal(null);
      }
    } finally {
      setIsMounting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-lg p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-cyan-400">
            <HardDrive className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Mount Bucket as Virtual Disk</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleMount} className="space-y-4 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Target Storage Bucket</label>
            <select
              value={targetBucket}
              onChange={(e) => {
                setTargetBucket(e.target.value);
                if (!isWindows) {
                  setMountPoint(isMac ? `/Volumes/${e.target.value}` : `/mnt/${e.target.value}`);
                }
              }}
              className="input-field text-xs font-mono"
            >
              {buckets.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name} ({b.object_count} objects)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {isWindows ? "Drive Letter" : "Mount Point Path"}
            </label>
            {isWindows ? (
              <select
                value={mountPoint}
                onChange={(e) => setMountPoint(e.target.value)}
                className="input-field text-xs font-mono text-cyan-300 font-bold"
              >
                <option value="S:">S: (Recommended for ShardedMonolith)</option>
                <option value="Z:">Z:</option>
                <option value="Y:">Y:</option>
                <option value="X:">X:</option>
                <option value="W:">W:</option>
                <option value="V:">V:</option>
              </select>
            ) : (
              <input
                type="text"
                value={mountPoint}
                onChange={(e) => setMountPoint(e.target.value)}
                placeholder="/Volumes/my-bucket or /mnt/my-bucket"
                className="input-field text-xs font-mono"
              />
            )}
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Virtual Disk Engine Tier</label>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="input-field text-xs"
            >
              {isWindows && (
                <>
                  <option value="Windows Local Drive Subsystem (Direct NVMe/Disk)">
                    Tier 1: Windows Local Drive Subsystem (Direct NVMe/Disk - High Performance, No Size Limit)
                  </option>
                  <option value="Windows WebDAV (Drive Letter)">
                    Tier 2: Windows WebDAV Redirector (Network Emulated)
                  </option>
                  <option value="WinFsp FUSE">
                    Tier 3: WinFsp FUSE Kernel Driver
                  </option>
                </>
              )}
              {isMac && (
                <>
                  <option value="macOS mount_webdav">Tier 1: macOS mount_webdav (Finder Desktop)</option>
                  <option value="macFUSE">Tier 2: macFUSE Driver</option>
                </>
              )}
              {!isWindows && !isMac && (
                <>
                  <option value="Linux fuse3">Tier 1: Linux fuse3 / fusermount</option>
                  <option value="gio mount">Tier 2: GIO WebDAV Mount (Nautilus/Dolphin)</option>
                </>
              )}
            </select>
          </div>

          <div className="p-3 rounded-lg bg-cyan-950/20 border border-cyan-500/20 text-cyan-300 text-[11px] leading-relaxed">
            Mounting creates a native drive in Windows File Explorer or Finder. You can open 4K MKV videos in VLC, drag-and-drop folders, and edit files in VS Code directly.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="btn btn-secondary text-xs py-1.5 px-3"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMounting || (!targetBucket && buckets.length === 0)}
              className="btn btn-cyan text-xs py-1.5 px-4 flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{isMounting ? "Mounting..." : "Mount Drive"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
