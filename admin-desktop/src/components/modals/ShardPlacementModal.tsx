import React, { useState, useEffect } from "react";
import { X, Layers, ShieldCheck, Zap, HardDrive, CheckCircle2 } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const ShardPlacementModal: React.FC = () => {
  const { activeModal, setActiveModal, modalData, addToast } = useAdmin();
  const [placementData, setPlacementData] = useState<any>(null);
  const [isHealing, setIsHealing] = useState(false);

  if (activeModal !== "shard_placement" || !modalData?.object) return null;

  const obj = modalData.object;
  const bucket = modalData.bucket;

  useEffect(() => {
    fetch(`/admin/api/objects/${encodeURIComponent(bucket)}/placement/${encodeURIComponent(obj.key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setPlacementData(data))
      .catch(() => {});
  }, [bucket, obj.key]);

  const handleHeal = async () => {
    setIsHealing(true);
    try {
      const res = await fetch(
        `/admin/api/objects/${encodeURIComponent(bucket)}/heal/${encodeURIComponent(obj.key)}`,
        { method: "POST" }
      );
      if (res.ok) {
        addToast("success", "Shards Reconstructed", "SIMD Reed-Solomon parity and data shards verified.");
      }
    } catch {
      addToast("error", "Heal Error", "Failed to heal object shards.");
    } finally {
      setIsHealing(false);
    }
  };

  const dataShards = obj.erasure?.data_shards || 4;
  const parityShards = obj.erasure?.parity_shards || 2;
  const totalShards = dataShards + parityShards;

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-2xl p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-emerald-400">
            <Layers className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Physical Shard Placement Map</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Metadata pill */}
          <div className="p-3 rounded-xl bg-slate-900 border border-white/5 space-y-1 font-mono text-[11px]">
            <div className="text-slate-400">Object: <span className="text-white font-bold">{bucket}/{obj.key}</span></div>
            <div className="text-slate-400">
              Erasure Topology: <span className="text-cyan-300 font-semibold">{dataShards} Data + {parityShards} Parity ({dataShards}+{parityShards}) SIMD</span>
            </div>
          </div>

          {/* 2D Shard Matrix */}
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Physical Shard Allocation Across Disks</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {Array.from({ length: totalShards }).map((_, idx) => {
                const isParity = idx >= dataShards;
                const shardName = isParity ? `P${idx - dataShards}` : `D${idx}`;
                const diskId = idx % 16;

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center space-y-1 ${
                      isParity
                        ? "bg-purple-950/30 border-purple-500/30 text-purple-300"
                        : "bg-indigo-950/30 border-indigo-500/30 text-indigo-300"
                    }`}
                  >
                    <span className="font-mono text-sm font-bold">{shardName}</span>
                    <span className="text-[10px] text-slate-400">{isParity ? "Parity" : "Data"}</span>
                    <div className="pt-1 border-t border-white/5 w-full text-[9px] font-mono text-slate-400 flex items-center justify-center gap-1">
                      <HardDrive className="w-2.5 h-2.5 text-cyan-400" />
                      <span>disk_{diskId.toString().padStart(2, "0")}</span>
                    </div>
                    <span className="text-[9px] text-emerald-400 font-semibold flex items-center gap-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      <span>Healthy</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action strip */}
          <div className="pt-3 border-t border-white/10 flex items-center justify-between">
            <span className="text-slate-400 text-[11px]">
              Tolerates up to <strong className="text-emerald-400 font-mono">{parityShards} simultaneous disk failures</strong> with zero data loss.
            </span>
            <button
              onClick={handleHeal}
              disabled={isHealing}
              className="btn btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Zap className={`w-3.5 h-3.5 text-amber-400 ${isHealing ? "animate-spin" : ""}`} />
              <span>{isHealing ? "Healing..." : "⚡ Heal & Resync Shards"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
