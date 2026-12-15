import React, { useState } from "react";
import {
  KeyRound,
  Plus,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  Shield,
  Check,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const IamTab: React.FC = () => {
  const { iamKeys, setActiveModal, addToast, refreshAll } = useAdmin();
  const [revealedKeys, setRevealedKeys] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toggleReveal = (accessKey: string) => {
    setRevealedKeys((prev) =>
      prev.includes(accessKey) ? prev.filter((k) => k !== accessKey) : [...prev, accessKey]
    );
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(text);
    addToast("info", "Copied", `${label} copied to clipboard.`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleDeleteKey = async (accessKey: string) => {
    if (!confirm(`Revoke and delete IAM access key '${accessKey}'?`)) return;
    try {
      const res = await fetch(`/admin/api/iam/keys/${encodeURIComponent(accessKey)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        addToast("success", "Key Revoked", `Key '${accessKey}' deleted.`);
        await refreshAll();
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  const formatDate = (timestamp: number) => {
    if (!timestamp) return "-";
    return new Date(timestamp * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="glass-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="badge badge-indigo text-xs">IAM & SigV4 Authentication</span>
            <span className="text-xs text-slate-400">HMAC-SHA256 Token Verification</span>
          </div>
          <h2 className="text-lg font-bold font-display text-white">
            Access Keys & Credentials Manager
          </h2>
          <p className="text-xs text-slate-300">
            Generate and manage access keys for AWS CLI, Boto3, AWS SDK for Go/Java/Rust, rclone, and S3 clients.
          </p>
        </div>

        <button
          onClick={() => setActiveModal("create_iam_key")}
          className="btn btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Generate New Access Key</span>
        </button>
      </div>

      {/* Keys Table */}
      <div className="glass-panel overflow-hidden">
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Active Access Keys</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {iamKeys.length} Credentials Active
          </span>
        </div>

        {iamKeys.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            No IAM access keys registered.
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-slate-900/60 text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Access Key ID</th>
                <th className="py-2.5 px-3 font-semibold">Secret Access Key</th>
                <th className="py-2.5 px-3 font-semibold">Role / Policy</th>
                <th className="py-2.5 px-3 font-semibold">Created Date</th>
                <th className="py-2.5 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {iamKeys.map((key) => {
                const isRevealed = revealedKeys.includes(key.access_key);

                return (
                  <tr key={key.access_key} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-white">
                      <div className="flex items-center gap-2">
                        <span>{key.access_key}</span>
                        <button
                          onClick={() => copyToClipboard(key.access_key, "Access Key")}
                          className="text-slate-500 hover:text-slate-300"
                          title="Copy Access Key"
                        >
                          {copiedKey === key.access_key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono text-slate-300">
                      <div className="flex items-center gap-2">
                        <span>{isRevealed ? key.secret_key : "••••••••••••••••••••••••••••••••"}</span>
                        <button
                          onClick={() => toggleReveal(key.access_key)}
                          className="text-slate-500 hover:text-slate-300"
                          title={isRevealed ? "Hide Secret" : "Reveal Secret"}
                        >
                          {isRevealed ? (
                            <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => copyToClipboard(key.secret_key, "Secret Key")}
                          className="text-slate-500 hover:text-slate-300"
                          title="Copy Secret Key"
                        >
                          {copiedKey === key.secret_key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span className="badge badge-indigo text-[10px]">{key.role}</span>
                    </td>

                    <td className="py-3 px-3 text-slate-400">{formatDate(key.created_at)}</td>

                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleDeleteKey(key.access_key)}
                        className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                        title="Delete Access Key"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
