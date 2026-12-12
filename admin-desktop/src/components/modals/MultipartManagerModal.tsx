import React, { useState, useEffect } from "react";
import { X, Layers, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { MultipartUploadInfo } from "../../types/admin";

export const MultipartManagerModal: React.FC = () => {
  const { activeModal, setActiveModal, activeBucket, addToast } = useAdmin();
  const [uploads, setUploads] = useState<MultipartUploadInfo[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (activeModal === "multipart_manager" && activeBucket) {
      loadMultiparts(activeBucket);
    }
  }, [activeModal, activeBucket]);

  const loadMultiparts = async (bucket: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/admin/api/buckets/${encodeURIComponent(bucket)}/multipart`);
      if (res.ok) {
        const data = await res.json();
        setUploads(data);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAbort = async (uploadId: string) => {
    if (!activeBucket) return;
    try {
      const res = await fetch(
        `/admin/api/buckets/${encodeURIComponent(activeBucket)}/multipart/${encodeURIComponent(uploadId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        addToast("info", "Upload Aborted", `Incomplete upload ${uploadId} purged.`);
        setUploads((prev) => prev.filter((u) => u.upload_id !== uploadId));
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  if (activeModal !== "multipart_manager") return null;

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-cyan-400">
            <Layers className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">
              Incomplete Multipart Uploads ({activeBucket})
            </h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <p className="text-slate-400 leading-relaxed">
            Multipart uploads that were disconnected or stalled occupy physical storage chunks until completed or aborted.
          </p>

          {loading ? (
            <div className="py-8 text-center text-slate-400">Loading multipart manifests...</div>
          ) : uploads.length === 0 ? (
            <div className="p-8 text-center text-slate-500 rounded-xl bg-slate-900/50 border border-white/5">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold text-slate-300">No Stalled Multiparts</p>
              <p className="text-xs text-slate-400">All uploads in '{activeBucket}' are complete and committed.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 rounded-xl bg-slate-900/60 border border-white/5 overflow-hidden">
              {uploads.map((upload) => (
                <div key={upload.upload_id} className="p-3.5 flex items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-white font-mono truncate">{upload.key}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-3">
                      <span>ID: <strong className="font-mono text-cyan-300">{upload.upload_id}</strong></span>
                      <span>Chunks: <strong className="font-mono text-slate-200">{upload.parts_count} parts</strong></span>
                      <span>Buffered: <strong className="font-mono text-slate-200">{(upload.total_size_bytes / (1024 * 1024)).toFixed(1)} MB</strong></span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleAbort(upload.upload_id)}
                    className="btn btn-danger text-xs py-1 px-2.5 flex items-center gap-1 flex-shrink-0"
                    title="Abort and purge chunks"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Abort</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
