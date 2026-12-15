import React, { useState, useEffect } from "react";
import {
  Sliders,
  Shield,
  Clock,
  Lock,
  Globe,
  Bell,
  FileCode,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Archive,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { BucketConfig, LifecycleRule, CorsRule, NotificationRule } from "../../types/admin";

export const BucketConfigTab: React.FC = () => {
  const {
    buckets,
    activeBucket,
    setActiveBucket,
    fetchBucketConfig,
    saveBucketConfig,
    addToast,
  } = useAdmin();

  const [activeSubTab, setActiveSubTab] = useState<"ilm" | "lock" | "policy" | "cors" | "website" | "events">("ilm");
  const [config, setConfig] = useState<BucketConfig>({
    lifecycle_rules: [],
    cors_rules: [],
    notifications: [],
  });
  const [isSaving, setIsSaving] = useState(false);
  const [jsonPolicy, setJsonPolicy] = useState("");

  useEffect(() => {
    if (activeBucket) {
      loadConfig(activeBucket);
    }
  }, [activeBucket]);

  const loadConfig = async (bucket: string) => {
    const data = await fetchBucketConfig(bucket);
    if (data) {
      setConfig(data);
      setJsonPolicy(data.policy || JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "PublicReadGetObject",
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${bucket}/*`],
          },
        ],
      }, null, 2));
    } else {
      setConfig({
        lifecycle_rules: [
          {
            id: "default-ilm",
            prefix: "",
            enabled: true,
            expiration_days: 90,
            noncurrent_expiration_days: 30,
            abort_incomplete_multipart_days: 7,
          },
        ],
        object_lock: {
          enabled: false,
          mode: "Governance",
          retention_days: 30,
          legal_hold: false,
        },
        cors_rules: [
          {
            allowed_origins: ["*"],
            allowed_methods: ["GET", "PUT", "POST", "DELETE", "HEAD"],
            allowed_headers: ["*"],
            expose_headers: ["ETag"],
            max_age_seconds: 3600,
          },
        ],
        website: {
          enabled: false,
          index_document: "index.html",
          error_document: "error.html",
        },
        notifications: [],
      });
    }
  };

  const handleSave = async () => {
    if (!activeBucket) return;
    setIsSaving(true);
    try {
      const updated = {
        ...config,
        policy: jsonPolicy,
      };
      const ok = await saveBucketConfig(activeBucket, updated);
      if (ok) {
        setConfig(updated);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const addIlmRule = () => {
    const newRule: LifecycleRule = {
      id: `rule-${Date.now().toString().slice(-4)}`,
      prefix: "",
      enabled: true,
      expiration_days: 365,
      noncurrent_expiration_days: 30,
      abort_incomplete_multipart_days: 3,
    };
    setConfig({ ...config, lifecycle_rules: [...config.lifecycle_rules, newRule] });
  };

  const removeIlmRule = (id: string) => {
    setConfig({
      ...config,
      lifecycle_rules: config.lifecycle_rules.filter((r) => r.id !== id),
    });
  };

  const addCorsRule = () => {
    const newRule: CorsRule = {
      allowed_origins: ["*"],
      allowed_methods: ["GET", "PUT", "POST"],
      allowed_headers: ["*"],
      expose_headers: ["ETag"],
      max_age_seconds: 3600,
    };
    setConfig({ ...config, cors_rules: [...config.cors_rules, newRule] });
  };

  const removeCorsRule = (idx: number) => {
    setConfig({
      ...config,
      cors_rules: config.cors_rules.filter((_, i) => i !== idx),
    });
  };

  const addNotification = () => {
    const newNotification: NotificationRule = {
      id: `webhook-${Date.now().toString().slice(-4)}`,
      events: ["s3:ObjectCreated:*", "s3:ObjectRemoved:*"],
      endpoint_url: "https://api.example.com/s3-webhook",
    };
    setConfig({
      ...config,
      notifications: [...config.notifications, newNotification],
    });
  };

  const removeNotification = (id: string) => {
    setConfig({
      ...config,
      notifications: config.notifications.filter((n) => n.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar with Bucket Selector & Save */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sliders className="w-5 h-5 text-indigo-400" />
          <div>
            <div className="text-sm font-semibold text-white">Bucket Configuration & Governance</div>
            <div className="text-xs text-slate-400">Manage Lifecycle ILM, Object Lock WORM, Policies, and CORS</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-slate-400" />
            <select
              value={activeBucket || ""}
              onChange={(e) => setActiveBucket(e.target.value)}
              className="bg-slate-900 border border-white/10 text-white rounded-lg px-2.5 py-1 text-xs font-mono outline-none"
            >
              {buckets.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving}
            className="btn btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5 shadow-md shadow-indigo-500/20"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Saving..." : "Save Policies"}</span>
          </button>
        </div>
      </div>

      {/* Subtab Navigation Pills */}
      <div className="flex items-center gap-2 border-b border-white/5 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveSubTab("ilm")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "ilm" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-indigo-400" />
          <span>Lifecycle (ILM)</span>
        </button>

        <button
          onClick={() => setActiveSubTab("lock")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "lock" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <Lock className="w-3.5 h-3.5 text-cyan-400" />
          <span>Object Lock WORM</span>
        </button>

        <button
          onClick={() => setActiveSubTab("policy")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "policy" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <FileCode className="w-3.5 h-3.5 text-amber-400" />
          <span>IAM Bucket Policy</span>
        </button>

        <button
          onClick={() => setActiveSubTab("cors")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "cors" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-emerald-400" />
          <span>CORS Rules</span>
        </button>

        <button
          onClick={() => setActiveSubTab("website")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "website" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-purple-400" />
          <span>Website Hosting</span>
        </button>

        <button
          onClick={() => setActiveSubTab("events")}
          className={`btn text-xs py-1.5 px-3 flex items-center gap-1.5 ${
            activeSubTab === "events" ? "btn-primary" : "btn-secondary"
          }`}
        >
          <Bell className="w-3.5 h-3.5 text-rose-400" />
          <span>Webhooks & Events</span>
        </button>
      </div>

      {/* Subtab Contents */}

      {/* 1. Lifecycle ILM */}
      {activeSubTab === "ilm" && (
        <div className="glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Information Lifecycle Management (ILM)</h3>
              <p className="text-xs text-slate-400">
                Automate object expiration, purge outdated noncurrent versions, and abort abandoned multipart uploads.
              </p>
            </div>
            <button
              onClick={addIlmRule}
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add ILM Rule</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.lifecycle_rules.map((rule) => (
              <div key={rule.id} className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-indigo-300">{rule.id}</span>
                    <label className="flex items-center gap-1.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => {
                          const updated = config.lifecycle_rules.map((r) =>
                            r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                          );
                          setConfig({ ...config, lifecycle_rules: updated });
                        }}
                        className="rounded bg-slate-800"
                      />
                      <span>Active</span>
                    </label>
                  </div>
                  <button
                    onClick={() => removeIlmRule(rule.id)}
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Prefix Filter</label>
                    <input
                      type="text"
                      placeholder="e.g. logs/ (empty for all)"
                      value={rule.prefix}
                      onChange={(e) => {
                        const updated = config.lifecycle_rules.map((r) =>
                          r.id === rule.id ? { ...r, prefix: e.target.value } : r
                        );
                        setConfig({ ...config, lifecycle_rules: updated });
                      }}
                      className="input-field text-xs py-1"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Expiration (Days)</label>
                    <input
                      type="number"
                      value={rule.expiration_days}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        const updated = config.lifecycle_rules.map((r) =>
                          r.id === rule.id ? { ...r, expiration_days: val } : r
                        );
                        setConfig({ ...config, lifecycle_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Noncurrent Expiration (Days)</label>
                    <input
                      type="number"
                      value={rule.noncurrent_expiration_days}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        const updated = config.lifecycle_rules.map((r) =>
                          r.id === rule.id ? { ...r, noncurrent_expiration_days: val } : r
                        );
                        setConfig({ ...config, lifecycle_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Abort Multipart (Days)</label>
                    <input
                      type="number"
                      value={rule.abort_incomplete_multipart_days}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        const updated = config.lifecycle_rules.map((r) =>
                          r.id === rule.id ? { ...r, abort_incomplete_multipart_days: val } : r
                        );
                        setConfig({ ...config, lifecycle_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Object Lock WORM */}
      {activeSubTab === "lock" && (
        <div className="glass-panel p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Object Lock & WORM Compliance</h3>
            <p className="text-xs text-slate-400">
              Write Once, Read Many (WORM) storage. Prevent objects from being deleted or overwritten during retention.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-4 max-w-lg">
            <label className="flex items-center gap-2 text-xs text-white">
              <input
                type="checkbox"
                checked={config.object_lock?.enabled || false}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    object_lock: {
                      enabled: e.target.checked,
                      mode: config.object_lock?.mode || "Governance",
                      retention_days: config.object_lock?.retention_days || 30,
                      legal_hold: config.object_lock?.legal_hold || false,
                    },
                  })
                }
                className="rounded bg-slate-800"
              />
              <span className="font-semibold">Enable Object Lock for bucket</span>
            </label>

            {config.object_lock?.enabled && (
              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Retention Mode</label>
                  <select
                    value={config.object_lock.mode}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        object_lock: { ...config.object_lock!, mode: e.target.value },
                      })
                    }
                    className="input-field text-xs"
                  >
                    <option value="Governance">Governance (Privileged users can override)</option>
                    <option value="Compliance">Compliance (Strict WORM: No one can delete)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Default Retention Period (Days)</label>
                  <input
                    type="number"
                    value={config.object_lock.retention_days}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        object_lock: {
                          ...config.object_lock!,
                          retention_days: parseInt(e.target.value) || 1,
                        },
                      })
                    }
                    className="input-field text-xs font-mono"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-amber-300 pt-1">
                  <input
                    type="checkbox"
                    checked={config.object_lock.legal_hold}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        object_lock: { ...config.object_lock!, legal_hold: e.target.checked },
                      })
                    }
                    className="rounded bg-slate-800"
                  />
                  <span>Default Legal Hold active for all new objects</span>
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. IAM Policy JSON Editor */}
      {activeSubTab === "policy" && (
        <div className="glass-panel p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Bucket Access Policy</h3>
            <p className="text-xs text-slate-400">
              AWS IAM-compliant JSON bucket policy for fine-grained resource permissions.
            </p>
          </div>

          <textarea
            rows={14}
            value={jsonPolicy}
            onChange={(e) => setJsonPolicy(e.target.value)}
            className="w-full p-4 rounded-xl bg-slate-950 font-mono text-xs text-cyan-300 border border-white/10 outline-none focus:border-indigo-500 leading-relaxed"
            spellCheck={false}
          />
        </div>
      )}

      {/* 4. CORS Rules */}
      {activeSubTab === "cors" && (
        <div className="glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Cross-Origin Resource Sharing (CORS)</h3>
              <p className="text-xs text-slate-400">
                Configure origin headers to allow browser applications to load and stream objects directly.
              </p>
            </div>
            <button
              onClick={addCorsRule}
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add CORS Rule</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.cors_rules.map((rule, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Rule #{idx + 1}</span>
                  <button onClick={() => removeCorsRule(idx)} className="text-slate-500 hover:text-rose-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Allowed Origins (comma-separated)</label>
                    <input
                      type="text"
                      value={rule.allowed_origins.join(", ")}
                      onChange={(e) => {
                        const origins = e.target.value.split(",").map((s) => s.trim());
                        const updated = [...config.cors_rules];
                        updated[idx].allowed_origins = origins;
                        setConfig({ ...config, cors_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Allowed Methods (comma-separated)</label>
                    <input
                      type="text"
                      value={rule.allowed_methods.join(", ")}
                      onChange={(e) => {
                        const methods = e.target.value.split(",").map((s) => s.trim().toUpperCase());
                        const updated = [...config.cors_rules];
                        updated[idx].allowed_methods = methods;
                        setConfig({ ...config, cors_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Max Age (Seconds)</label>
                    <input
                      type="number"
                      value={rule.max_age_seconds}
                      onChange={(e) => {
                        const updated = [...config.cors_rules];
                        updated[idx].max_age_seconds = parseInt(e.target.value) || 0;
                        setConfig({ ...config, cors_rules: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Website Hosting */}
      {activeSubTab === "website" && (
        <div className="glass-panel p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Static Website Hosting</h3>
            <p className="text-xs text-slate-400">
              Host static HTML, JavaScript, and CSS web applications directly from this bucket.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-4 max-w-lg">
            <label className="flex items-center gap-2 text-xs text-white">
              <input
                type="checkbox"
                checked={config.website?.enabled || false}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    website: {
                      enabled: e.target.checked,
                      index_document: config.website?.index_document || "index.html",
                      error_document: config.website?.error_document || "error.html",
                    },
                  })
                }
                className="rounded bg-slate-800"
              />
              <span className="font-semibold">Enable static website hosting</span>
            </label>

            {config.website?.enabled && (
              <div className="space-y-3 pt-2 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Index Document</label>
                  <input
                    type="text"
                    value={config.website.index_document}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        website: { ...config.website!, index_document: e.target.value },
                      })
                    }
                    className="input-field text-xs"
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Error Document</label>
                  <input
                    type="text"
                    value={config.website.error_document}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        website: { ...config.website!, error_document: e.target.value },
                      })
                    }
                    className="input-field text-xs"
                  />
                </div>

                <div className="p-3 rounded-lg bg-indigo-500/10 text-indigo-300 text-xs font-mono">
                  Website Endpoint: http://localhost:9000/{activeBucket}/
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Webhooks & Events */}
      {activeSubTab === "events" && (
        <div className="glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Event Notifications & Webhooks</h3>
              <p className="text-xs text-slate-400">
                Trigger HTTP POST webhooks on object creation, deletion, or restore operations.
              </p>
            </div>
            <button
              onClick={addNotification}
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Webhook</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.notifications.map((rule) => (
              <div key={rule.id} className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-cyan-300 font-mono">{rule.id}</span>
                  <button onClick={() => removeNotification(rule.id)} className="text-slate-500 hover:text-rose-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Webhook Endpoint URL</label>
                    <input
                      type="url"
                      value={rule.endpoint_url}
                      onChange={(e) => {
                        const updated = config.notifications.map((n) =>
                          n.id === rule.id ? { ...n, endpoint_url: e.target.value } : n
                        );
                        setConfig({ ...config, notifications: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-400 block mb-1">Events (comma-separated)</label>
                    <input
                      type="text"
                      value={rule.events.join(", ")}
                      onChange={(e) => {
                        const events = e.target.value.split(",").map((s) => s.trim());
                        const updated = config.notifications.map((n) =>
                          n.id === rule.id ? { ...n, events } : n
                        );
                        setConfig({ ...config, notifications: updated });
                      }}
                      className="input-field text-xs py-1 font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
