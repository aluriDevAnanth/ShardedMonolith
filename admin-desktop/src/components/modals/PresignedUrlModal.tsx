import React, { useState } from "react";
import { X, Link as LinkIcon, Copy, Check, Clock } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const PresignedUrlModal: React.FC = () => {
  const { activeModal, setActiveModal, modalData, addToast } = useAdmin();
  const [method, setMethod] = useState("GET");
  const [ttlSeconds, setTtlSeconds] = useState(3600);
  const [presignedUrl, setPresignedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  if (activeModal !== "presigned_url" || !modalData?.object) return null;

  const obj = modalData.object;
  const bucket = modalData.bucket;

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const res = await fetch("/admin/api/presigned-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucket,
          key: obj.key,
          method,
          expires_in_seconds: ttlSeconds,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPresignedUrl(data.url);
        addToast("success", "Presigned Link Created", "Temporary signed URL ready to share.");
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    } finally {
      setLoading(false);
    }
  };

  const copyUrl = () => {
    if (presignedUrl) {
      navigator.clipboard.writeText(presignedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-lg p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-indigo-400">
            <LinkIcon className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Generate Presigned S3 URL</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Target Object Key</label>
            <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 font-mono text-cyan-300 break-all">
              {bucket}/{obj.key}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">HTTP Operation</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="input-field text-xs"
              >
                <option value="GET">GET (Share Download)</option>
                <option value="PUT">PUT (Allow Direct Upload)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Link Expiration (TTL)</label>
              <select
                value={ttlSeconds}
                onChange={(e) => setTtlSeconds(parseInt(e.target.value))}
                className="input-field text-xs"
              >
                <option value={900}>15 Minutes</option>
                <option value={3600}>1 Hour (Standard)</option>
                <option value={86400}>24 Hours</option>
                <option value={604800}>7 Days</option>
              </select>
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="btn btn-primary w-full text-xs py-2 mt-2"
          >
            {loading ? "Generating..." : "Generate Signed Link"}
          </button>

          {presignedUrl && (
            <div className="space-y-2 pt-3 border-t border-white/10">
              <label className="text-slate-400 block font-semibold text-white">
                Shareable Presigned URL
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={presignedUrl}
                  className="input-field text-xs font-mono py-1.5 flex-1 select-all"
                />
                <button
                  onClick={copyUrl}
                  className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Anyone with this URL can {method === "GET" ? "download" : "upload to"} this object directly without AWS credentials until expiration.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
