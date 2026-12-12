import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Settings,
  Server,
  Network,
  HardDrive,
  Shield,
  Terminal,
  FileCode,
  FolderOpen,
  RotateCcw,
  Play,
  Square,
  RefreshCw,
  Copy,
  Check,
  Download,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { EngineConfig } from "../../types/admin";

export const EngineSettingsModal: React.FC = () => {
  const {
    engineConfig,
    updateEngineConfig,
    engineStatus,
    startEngine,
    stopEngine,
    restartEngine,
    engineLogs,
    isEngineSettingsOpen,
    setIsEngineSettingsOpen,
    addToast,
  } = useAdmin();

  const [activeTab, setActiveTab] = useState<"network" | "storage" | "security" | "tuning" | "logs" | "json">("network");
  const [draftConfig, setDraftConfig] = useState<EngineConfig>({ ...engineConfig });
  const [logSearch, setLogSearch] = useState<string>("");
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Sync draft when opened
  useEffect(() => {
    if (isEngineSettingsOpen) {
      setDraftConfig({ ...engineConfig });
    }
  }, [isEngineSettingsOpen, engineConfig]);

  // Auto-scroll logs
  useEffect(() => {
    if (autoScroll && activeTab === "logs") {
      terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [engineLogs, autoScroll, activeTab]);

  if (!isEngineSettingsOpen) return null;

  const hasUnsavedChanges = JSON.stringify(draftConfig) !== JSON.stringify(engineConfig);

  const handleBrowseFolder = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select ShardedMonolith Storage Root Directory",
      });
      if (selected && typeof selected === "string") {
        setDraftConfig((prev) => ({ ...prev, storage_root: selected }));
      }
    } catch (e: any) {
      addToast("error", "Directory Picker Error", e?.message || "Failed to open folder picker");
    }
  };

  const handleApplyChanges = async () => {
    setIsApplying(true);
    updateEngineConfig(draftConfig);
    try {
      if (engineStatus.state === "running") {
        await restartEngine(draftConfig);
        addToast("success", "Engine Restarted", `Applied new configuration on port ${draftConfig.port}`);
      } else {
        addToast("success", "Settings Saved", "Configuration updated successfully");
      }
    } finally {
      setIsApplying(false);
    }
  };

  const handleResetDefaults = () => {
    const defaults: EngineConfig = {
      port: 9000,
      bind_addr: "0.0.0.0",
      storage_root: "./data",
      skip_auth: false,
      log_level: "info",
      auto_start: false,
    };
    setDraftConfig(defaults);
    addToast("info", "Reset to Defaults", "Click Apply & Restart to commit default values");
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 2000);
    addToast("info", "Copied", `${label} copied to clipboard`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draftConfig, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shardedmonolith-config-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        setDraftConfig((prev) => ({ ...prev, ...parsed }));
        addToast("success", "Config Loaded", "Imported configuration file. Review and click Apply.");
      } catch {
        addToast("error", "Invalid JSON", "Could not parse imported configuration file");
      }
    };
    reader.readAsText(file);
  };

  const filteredLogs = engineLogs.filter((line) =>
    logSearch ? line.toLowerCase().includes(logSearch.toLowerCase()) : true
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="w-full max-w-4xl bg-slate-900 border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white font-display flex items-center gap-2">
                <span>Engine & System Controls</span>
                <span
                  className={`text-[11px] font-mono font-normal px-2 py-0.5 rounded-full border ${
                    engineStatus.state === "running"
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                      : engineStatus.state === "starting"
                      ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                      : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                  }`}
                >
                  {engineStatus.state.toUpperCase()}
                  {engineStatus.pid && ` • PID ${engineStatus.pid}`}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Configure every parameter of the S3 storage gateway and underlying runtime engine
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsEngineSettingsOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-6 border-b border-white/5 bg-slate-950/30 overflow-x-auto">
          {[
            { id: "network", label: "Network & Port", icon: <Network className="w-4 h-4" /> },
            { id: "storage", label: "Storage & Disks", icon: <HardDrive className="w-4 h-4" /> },
            { id: "security", label: "Security & SigV4", icon: <Shield className="w-4 h-4" /> },
            { id: "tuning", label: "Daemon & Tuning", icon: <Server className="w-4 h-4" /> },
            { id: "logs", label: "Live Terminal Logs", icon: <Terminal className="w-4 h-4" />, count: engineLogs.length },
            { id: "json", label: "JSON Config", icon: <FileCode className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3 py-3 text-xs font-medium border-b-2 transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-indigo-500 text-indigo-400 bg-indigo-500/5"
                  : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300 font-mono">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB: Network & Port */}
          {activeTab === "network" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    S3 REST Gateway Port
                  </label>
                  <input
                    type="number"
                    value={draftConfig.port}
                    onChange={(e) => setDraftConfig({ ...draftConfig, port: Number(e.target.value) || 9000 })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono"
                    placeholder="9000"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Default: 9000. Active endpoint: http://localhost:{draftConfig.port}</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Network Bind Address
                  </label>
                  <select
                    value={draftConfig.bind_addr}
                    onChange={(e) => setDraftConfig({ ...draftConfig, bind_addr: e.target.value })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="0.0.0.0">0.0.0.0 (All network interfaces / LAN access)</option>
                    <option value="127.0.0.1">127.0.0.1 (Loopback / Localhost only)</option>
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">Controls whether other machines on your LAN can reach the S3 gateway</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5 space-y-2">
                <div className="text-xs font-semibold text-slate-300">Active Endpoints & Virtual Drive Paths</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-slate-400">
                  <div className="p-2 rounded bg-slate-900 border border-white/5">
                    <span className="text-indigo-400">S3 Gateway:</span> http://localhost:{draftConfig.port}/
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-white/5">
                    <span className="text-cyan-400">WebDAV Drive:</span> http://localhost:{draftConfig.port}/webdav
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-white/5">
                    <span className="text-emerald-400">Admin API:</span> http://localhost:{draftConfig.port}/admin/api
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-white/5">
                    <span className="text-purple-400">Prometheus:</span> http://localhost:{draftConfig.port}/metrics
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Storage & Disks */}
          {activeTab === "storage" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Storage Root Directory
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftConfig.storage_root}
                    onChange={(e) => setDraftConfig({ ...draftConfig, storage_root: e.target.value })}
                    className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono"
                    placeholder="./data"
                  />
                  <button
                    onClick={handleBrowseFolder}
                    className="btn btn-secondary text-xs px-3 py-2 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FolderOpen className="w-4 h-4 text-cyan-400" />
                    <span>Browse...</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Directory where the 16 physical storage disk volumes and xl.meta MessagePack records reside
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5">
                  <div className="text-xs text-slate-400">Erasure Coding Topology</div>
                  <div className="text-lg font-bold font-mono text-white mt-1">4 Data + 2 Parity</div>
                  <div className="text-[11px] text-emerald-400 mt-1">Tolerates up to 2 disk failures</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5">
                  <div className="text-xs text-slate-400">Total Virtual Disk Array</div>
                  <div className="text-lg font-bold font-mono text-white mt-1">16 Disks (4 Sets)</div>
                  <div className="text-[11px] text-indigo-400 mt-1">Direct I/O Volume Engine</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5">
                  <div className="text-xs text-slate-400">Sharding Algorithm</div>
                  <div className="text-lg font-bold font-mono text-white mt-1">SipHash-2-4</div>
                  <div className="text-[11px] text-cyan-400 mt-1">Deterministic Prefix Routing</div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Security & SigV4 */}
          {activeTab === "security" && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Bypass AWS SigV4 Authentication</div>
                    <div className="text-xs text-slate-400">
                      Allows plain HTTP requests (curl, browser, SDKs) without calculating AWS SigV4 signatures (SKIP_AUTH=1)
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.skip_auth}
                      onChange={(e) => setDraftConfig({ ...draftConfig, skip_auth: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>
                {draftConfig.skip_auth && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>SigV4 bypass is enabled. All S3 requests will be accepted without signature verification.</span>
                  </div>
                )}
              </div>

              {/* Master Credentials */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Root Admin Credentials</div>
                <div className="grid grid-cols-1 gap-2 font-mono text-xs">
                  <div className="p-3 rounded-xl bg-slate-950 border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-slate-500 block text-[10px]">ACCESS KEY ID</span>
                      <span className="text-white">AKIAC3TRZVVGI3D</span>
                    </div>
                    <button
                      onClick={() => handleCopyText("AKIAC3TRZVVGI3D", "Access Key")}
                      className="btn btn-secondary text-xs px-2.5 py-1"
                    >
                      {copiedKey === "Access Key" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950 border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-slate-500 block text-[10px]">SECRET ACCESS KEY</span>
                      <span className="text-white">s3_master_k2b2n74r6jnfkixi32</span>
                    </div>
                    <button
                      onClick={() => handleCopyText("s3_master_k2b2n74r6jnfkixi32", "Secret Key")}
                      className="btn btn-secondary text-xs px-2.5 py-1"
                    >
                      {copiedKey === "Secret Key" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Daemon & Tuning */}
          {activeTab === "tuning" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Rust Engine Log Level
                  </label>
                  <select
                    value={draftConfig.log_level}
                    onChange={(e) => setDraftConfig({ ...draftConfig, log_level: e.target.value })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono"
                  >
                    <option value="error">error (Minimal output)</option>
                    <option value="warn">warn (Warnings & errors only)</option>
                    <option value="info">info (Recommended default)</option>
                    <option value="debug">debug (Detailed operational logs)</option>
                    <option value="trace">trace (Verbose SIMD & packet traces)</option>
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">Configures RUST_LOG tracing level inside the engine daemon</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Auto-Start on App Launch</div>
                    <div className="text-xs text-slate-400">Launch S3 engine automatically when Tauri window opens</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.auto_start}
                      onChange={(e) => setDraftConfig({ ...draftConfig, auto_start: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Live Terminal Logs */}
          {activeTab === "logs" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter logs by keyword or prefix..."
                  className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
                />
                <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="rounded bg-slate-950 border-white/20 text-indigo-600"
                  />
                  <span>Auto-scroll</span>
                </label>
                <button
                  onClick={() => navigator.clipboard.writeText(engineLogs.join("\n"))}
                  className="btn btn-secondary text-xs px-2.5 py-1 flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
              </div>

              <div className="w-full h-80 bg-slate-950 rounded-xl border border-white/10 p-3 font-mono text-xs overflow-y-auto space-y-1 text-slate-300">
                {filteredLogs.length === 0 ? (
                  <div className="text-slate-600 text-center py-10">No engine logs recorded yet.</div>
                ) : (
                  filteredLogs.map((log, idx) => (
                    <div
                      key={idx}
                      className={
                        log.includes("[ERR]") || log.includes("ERROR")
                          ? "text-rose-400"
                          : log.includes("WARN")
                          ? "text-amber-400"
                          : log.includes("[SYSTEM]")
                          ? "text-cyan-400"
                          : "text-slate-300"
                      }
                    >
                      {log}
                    </div>
                  ))
                )}
                <div ref={terminalEndRef} />
              </div>
            </div>
          )}

          {/* TAB: JSON Config */}
          {activeTab === "json" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-mono">Current JSON representation</span>
                <div className="flex items-center gap-2">
                  <label className="btn btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Import...</span>
                    <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                  </label>
                  <button onClick={handleExportJson} className="btn btn-secondary text-xs px-2.5 py-1 flex items-center gap-1">
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Export</span>
                  </button>
                </div>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 border border-white/10 text-xs font-mono text-indigo-300 overflow-x-auto">
                {JSON.stringify(draftConfig, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Footer / Control Bar */}
        <div className="px-6 py-4 border-t border-white/5 bg-slate-950/80 flex items-center justify-between">
          <button
            onClick={handleResetDefaults}
            className="btn btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-slate-400 hover:text-rose-400"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Factory Defaults</span>
          </button>

          <div className="flex items-center gap-3">
            {engineStatus.state === "running" ? (
              <button
                onClick={() => stopEngine()}
                className="btn btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-rose-400 border-rose-500/30 hover:bg-rose-500/10"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Engine</span>
              </button>
            ) : (
              <button
                onClick={() => startEngine(draftConfig)}
                className="btn btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start S3 Engine</span>
              </button>
            )}

            <button
              onClick={handleApplyChanges}
              disabled={isApplying || !hasUnsavedChanges}
              className={`btn text-xs px-4 py-1.5 flex items-center gap-1.5 ${
                hasUnsavedChanges
                  ? "btn-primary bg-indigo-600 hover:bg-indigo-500 text-white"
                  : "btn-secondary text-slate-500 border-white/5 cursor-not-allowed"
              }`}
            >
              {isApplying ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{engineStatus.state === "running" ? "Apply & Restart" : "Save Changes"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

