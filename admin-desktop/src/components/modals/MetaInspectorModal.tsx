import React, { useState, useEffect } from "react";
import { X, Sparkles, Copy, Check, FileCode } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const MetaInspectorModal: React.FC = () => {
  const { activeModal, setActiveModal, modalData, addToast } = useAdmin();
  const [metaJson, setMetaJson] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (activeModal !== "meta_inspector" || !modalData?.object) return null;

  const obj = modalData.object;
  const bucket = modalData.bucket;

  useEffect(() => {
    setLoading(true);
    fetch(`/admin/api/objects/${encodeURIComponent(bucket)}/meta/${encodeURIComponent(obj.key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setMetaJson(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bucket, obj.key]);

  const copyJson = () => {
    if (metaJson) {
      navigator.clipboard.writeText(JSON.stringify(metaJson, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-violet-400">
            <Sparkles className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">xl.meta Binary Descriptor Inspector</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-900 border border-white/5 font-mono text-[11px] text-slate-300">
            MessagePack Serialized Metadata • <span className="text-cyan-300">{bucket}/{obj.key}</span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-slate-400">Loading xl.meta descriptor...</div>
          ) : (
            <div className="relative">
              <pre className="p-4 rounded-xl bg-slate-950 font-mono text-[11px] text-cyan-300 border border-white/10 max-h-80 overflow-auto leading-relaxed">
                {JSON.stringify(metaJson || obj, null, 2)}
              </pre>
              <button
                onClick={copyJson}
                className="absolute top-3 right-3 btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                title="Copy JSON"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
