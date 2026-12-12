import React, { useState } from "react";
import { X, Snowflake, Play } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const GlacierRestoreModal: React.FC = () => {
  const { activeModal, setActiveModal, buckets, activeBucket, refreshAll, addToast } = useAdmin();
  const [bucket, setBucket] = useState(activeBucket || (buckets[0]?.name || ""));
  const [key, setKey] = useState("");
  const [tier, setTier] = useState<"Expedited" | "Standard" | "Bulk">("Standard");
  const [days, setDays] = useState(3);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (activeModal !== "glacier_restore") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bucket || !key.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/admin/api/restore/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucket,
          key: key.trim(),
          days,
          tier,
        }),
      });

      if (res.ok) {
        addToast("success", "Restore Initiated", `Rehydration job queued for '${key}' (${tier} tier).`);
        await refreshAll();
        setActiveModal(null);
      } else {
        const err = await res.text();
        addToast("error", "Restore Request Failed", err);
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-cyan-400">
            <Snowflake className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">S3 Glacier Restore Request</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Target Bucket</label>
            <select
              value={bucket}
              onChange={(e) => setBucket(e.target.value)}
              className="input-field text-xs font-mono"
            >
              {buckets.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Object Key Path</label>
            <input
              type="text"
              placeholder="e.g. archives/2026/db_backup.tar.zst"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="input-field text-xs font-mono"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Retrieval Tier</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as any)}
                className="input-field text-xs"
              >
                <option value="Expedited">Expedited (1-5 Minutes)</option>
                <option value="Standard">Standard (3-5 Hours)</option>
                <option value="Bulk">Bulk (5-12 Hours)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Keep Active (Days)</label>
              <input
                type="number"
                min="1"
                max="365"
                value={days}
                onChange={(e) => setDays(parseInt(e.target.value) || 1)}
                className="input-field text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="btn btn-secondary text-xs py-1.5 px-3"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !key.trim()}
              className="btn btn-cyan text-xs py-1.5 px-4 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isSubmitting ? "Submitting..." : "Submit Restore Job"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
