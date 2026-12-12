import React, { useState } from "react";
import { X, KeyRound, Plus, Copy, Check } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const CreateIamKeyModal: React.FC = () => {
  const { activeModal, setActiveModal, refreshAll, addToast } = useAdmin();
  const [role, setRole] = useState("FullAdmin");
  const [createdKey, setCreatedKey] = useState<{ access_key: string; secret_key: string } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (activeModal !== "create_iam_key") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/admin/api/iam/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      if (res.ok) {
        const data = await res.json();
        setCreatedKey(data);
        addToast("success", "IAM Key Generated", "New API credentials created.");
        await refreshAll();
      } else {
        const err = await res.text();
        addToast("error", "Key Generation Failed", err);
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyCredentials = () => {
    if (createdKey) {
      const text = `AWS_ACCESS_KEY_ID=${createdKey.access_key}\nAWS_SECRET_ACCESS_KEY=${createdKey.secret_key}`;
      navigator.clipboard.writeText(text);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-indigo-400">
            <KeyRound className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Generate IAM Access Key</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdKey ? (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 leading-relaxed">
              <strong>Save your secret key now!</strong> For security reasons, this secret key will not be shown again in plain text.
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Access Key ID</label>
              <input
                type="text"
                readOnly
                value={createdKey.access_key}
                className="input-field text-xs font-mono select-all"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Secret Access Key</label>
              <input
                type="text"
                readOnly
                value={createdKey.secret_key}
                className="input-field text-xs font-mono select-all"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={copyCredentials}
                className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
              >
                {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSecret ? "Copied" : "Copy to Clipboard"}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="btn btn-primary text-xs py-1.5 px-4"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Role / Permissions Scope</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="input-field text-xs"
              >
                <option value="FullAdmin">FullAdmin (Full Read, Write, Delete & Governance)</option>
                <option value="ReadWrite">ReadWrite (Upload, Download & Browse)</option>
                <option value="ReadOnly">ReadOnly (Download & Browse Only)</option>
              </select>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              New credentials will be compatible with SigV4 HMAC-SHA256 signing for AWS CLI, Boto3, rclone, and S3 SDKs.
            </p>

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
                disabled={isSubmitting}
                className="btn btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isSubmitting ? "Generating..." : "Generate Key"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
