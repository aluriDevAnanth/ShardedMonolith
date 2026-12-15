import React, { useState } from "react";
import { X, Archive, Plus } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const CreateBucketModal: React.FC = () => {
  const { activeModal, setActiveModal, refreshBuckets, addToast, setActiveBucket } = useAdmin();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [versioning, setVersioning] = useState("Enabled");
  const [encryption, setEncryption] = useState("AES256");
  const [quotaGb, setQuotaGb] = useState<number>(100);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (activeModal !== "create_bucket") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().toLowerCase();
    if (!cleanName || cleanName.length < 3) {
      addToast("error", "Invalid Name", "Bucket name must be at least 3 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/admin/api/buckets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          region,
          versioning,
          encryption,
          quota_bytes: quotaGb > 0 ? quotaGb * 1024 * 1024 * 1024 : 0,
        }),
      });

      if (res.ok) {
        addToast("success", "Bucket Created", `Bucket '${cleanName}' created successfully.`);
        await refreshBuckets();
        setActiveBucket(cleanName);
        setActiveModal(null);
      } else {
        const err = await res.text();
        addToast("error", "Creation Failed", err);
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
          <div className="flex items-center gap-2 text-indigo-400">
            <Archive className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Create S3 Bucket</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Bucket Name</label>
            <input
              type="text"
              placeholder="e.g. production-media"
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase())}
              className="input-field text-xs font-mono"
              required
              autoFocus
            />
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              Must be 3-63 characters, lowercase letters, numbers, and dashes.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Region</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="input-field text-xs"
              >
                <option value="us-east-1">us-east-1 (Primary)</option>
                <option value="us-west-2">us-west-2</option>
                <option value="eu-central-1">eu-central-1</option>
                <option value="ap-northeast-1">ap-northeast-1</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Versioning</label>
              <select
                value={versioning}
                onChange={(e) => setVersioning(e.target.value)}
                className="input-field text-xs"
              >
                <option value="Enabled">Enabled</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Default Encryption</label>
              <select
                value={encryption}
                onChange={(e) => setEncryption(e.target.value)}
                className="input-field text-xs"
              >
                <option value="AES256">AES256 (Hardware SIMD)</option>
                <option value="ChaCha20">ChaCha20-Poly1305</option>
                <option value="None">None</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Storage Quota (GB)</label>
              <input
                type="number"
                min="0"
                value={quotaGb}
                onChange={(e) => setQuotaGb(parseInt(e.target.value) || 0)}
                className="input-field text-xs font-mono"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">0 for unlimited</span>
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
              disabled={isSubmitting || !name.trim()}
              className="btn btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isSubmitting ? "Creating..." : "Create Bucket"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
