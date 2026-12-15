import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import type {
  ClusterStatusResponse,
  BucketModel,
  ObjectModel,
  VirtualDiskInfo,
  IamKeyRecord,
  MeshNode,
  RestoreJob,
  CorruptionSummaryResponse,
  AuditEvent,
  SetupStatusResponse,
  TabId,
  ToastMessage,
  BucketConfig,
  EngineConfig,
  EngineStatusInfo,
  DbLogQueryResult,
  LogFileInfo,
  LogQueryParams,
} from "../types/admin";

interface AdminContextType {
  clusterStatus: ClusterStatusResponse | null;
  buckets: BucketModel[];
  activeBucket: string | null;
  setActiveBucket: (b: string | null) => void;
  objects: ObjectModel[];
  folders: string[];
  currentPrefix: string;
  setCurrentPrefix: (p: string) => void;
  virtualDisks: VirtualDiskInfo[];
  iamKeys: IamKeyRecord[];
  meshNodes: MeshNode[];
  restoreJobs: RestoreJob[];
  corruptionSummary: CorruptionSummaryResponse | null;
  auditLog: AuditEvent[];
  setupStatus: SetupStatusResponse | null;
  activeTab: TabId;
  setActiveTab: (t: TabId) => void;
  activeModal: string | null;
  setActiveModal: (m: string | null) => void;
  modalData: any;
  setModalData: (d: any) => void;
  toasts: ToastMessage[];
  addToast: (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;
  removeToast: (id: string) => void;
  isLoading: boolean;
  refreshAll: () => Promise<void>;
  refreshBuckets: () => Promise<void>;
  refreshObjects: (bucket?: string, prefix?: string) => Promise<void>;
  refreshVirtualDisks: () => Promise<void>;
  mountDisk: (bucket: string, mountPoint: string, engine?: string) => Promise<boolean>;
  unmountDisk: (mountPoint: string) => Promise<boolean>;
  openInFileManager: (mountPoint?: string, bucket?: string) => Promise<void>;
  downloadDiagnosticBundle: () => Promise<void>;
  fetchBucketConfig: (bucket: string) => Promise<BucketConfig | null>;
  saveBucketConfig: (bucket: string, config: BucketConfig) => Promise<boolean>;

  // Observability & Enterprise Logging Subsystem
  fetchDbLogs: (params: LogQueryParams) => Promise<DbLogQueryResult | null>;
  fetchLogFiles: () => Promise<LogFileInfo[]>;
  fetchLogFileTail: (file: string, tail?: number, search?: string) => Promise<string[]>;

  // Engine Lifecycle & Granular Controls
  engineConfig: EngineConfig;
  updateEngineConfig: (cfg: Partial<EngineConfig>) => void;
  engineStatus: EngineStatusInfo;
  engineLogs: string[];
  startEngine: (override?: EngineConfig) => Promise<boolean>;
  stopEngine: () => Promise<boolean>;
  restartEngine: (override?: EngineConfig) => Promise<boolean>;
  refreshEngineStatus: () => Promise<void>;
  isEngineSettingsOpen: boolean;
  setIsEngineSettingsOpen: (open: boolean) => void;
}

const defaultEngineConfig: EngineConfig = {
  port: 9000,
  bind_addr: "0.0.0.0",
  storage_root: "./data",
  skip_auth: false,
  log_level: "info",
  auto_start: true,
};

const defaultEngineStatus: EngineStatusInfo = {
  state: "stopped",
  pid: null,
  port: 9000,
  storage_root: "./data",
  error_message: null,
  uptime_seconds: 0,
};

const AdminContext = createContext<AdminContextType | null>(null);

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) throw new Error("useAdmin must be used within an AdminProvider");
  return context;
};

// Check if running inside desktop Tauri shell
const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [clusterStatus, setClusterStatus] = useState<ClusterStatusResponse | null>(null);
  const [buckets, setBuckets] = useState<BucketModel[]>([]);
  const [activeBucket, setActiveBucket] = useState<string | null>(null);
  const [objects, setObjects] = useState<ObjectModel[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [currentPrefix, setCurrentPrefix] = useState<string>("");
  const [virtualDisks, setVirtualDisks] = useState<VirtualDiskInfo[]>([]);
  const [iamKeys, setIamKeys] = useState<IamKeyRecord[]>([]);
  const [meshNodes, setMeshNodes] = useState<MeshNode[]>([]);
  const [restoreJobs, setRestoreJobs] = useState<RestoreJob[]>([]);
  const [corruptionSummary, setCorruptionSummary] = useState<CorruptionSummaryResponse | null>(null);
  const [auditLog, setAuditLog] = useState<AuditEvent[]>([]);
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [modalData, setModalData] = useState<any>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Engine Lifecycle State
  const [engineConfig, setEngineConfigState] = useState<EngineConfig>(() => {
    try {
      const saved = localStorage.getItem("sharded_engine_config");
      return saved ? JSON.parse(saved) : defaultEngineConfig;
    } catch {
      return defaultEngineConfig;
    }
  });
  const [engineStatus, setEngineStatus] = useState<EngineStatusInfo>(defaultEngineStatus);
  const [engineLogs, setEngineLogs] = useState<string[]>([]);
  const [isEngineSettingsOpen, setIsEngineSettingsOpen] = useState<boolean>(false);
  const logsCountRef = useRef<number>(0);
  const clusterStatusRef = useRef<ClusterStatusResponse | null>(null);
  clusterStatusRef.current = clusterStatus;
  const engineStatusRef = useRef<EngineStatusInfo>(engineStatus);
  engineStatusRef.current = engineStatus;
  const hasAutoStartedRef = useRef<boolean>(false);

  const updateEngineConfig = useCallback((cfg: Partial<EngineConfig>) => {
    setEngineConfigState((prev) => {
      const next = { ...prev, ...cfg };
      try {
        localStorage.setItem("sharded_engine_config", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const addToast = useCallback((type: "success" | "error" | "info" | "warning", title: string, message?: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchClusterStatus = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/status");
      if (res.ok) {
        const data = await res.json();
        setClusterStatus(data);
      } else {
        setClusterStatus(null);
      }
    } catch {
      setClusterStatus(null);
    }
  }, []);

  const refreshBuckets = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/buckets");
      if (res.ok) {
        const data = await res.json();
        setBuckets(data);
        if (data.length > 0 && !activeBucket) {
          setActiveBucket(data[0].name);
        }
      }
    } catch (e) {
      console.error("Failed to fetch buckets:", e);
    }
  }, [activeBucket]);

  const refreshObjects = useCallback(async (bucketName?: string, prefixStr?: string) => {
    const b = bucketName || activeBucket;
    if (!b) {
      setObjects([]);
      setFolders([]);
      return;
    }
    const p = prefixStr !== undefined ? prefixStr : currentPrefix;
    try {
      const url = `/admin/api/objects/${encodeURIComponent(b)}?prefix=${encodeURIComponent(p)}&delimiter=/`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setObjects(data.objects || []);
        setFolders(data.folders || []);
      }
    } catch (e) {
      console.error("Failed to fetch objects:", e);
    }
  }, [activeBucket, currentPrefix]);

  const refreshVirtualDisks = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/virtual-disks");
      if (res.ok) {
        const data = await res.json();
        setVirtualDisks(data);
      }
    } catch (e) {
      console.error("Failed to fetch virtual disks:", e);
    }
  }, []);

  const fetchIamKeys = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/iam/keys");
      if (res.ok) {
        const data = await res.json();
        setIamKeys(data);
      }
    } catch {}
  }, []);

  const fetchMeshNodes = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/mesh/nodes");
      if (res.ok) {
        const data = await res.json();
        setMeshNodes(data);
      }
    } catch {}
  }, []);

  const fetchRestoreJobs = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/restore/jobs");
      if (res.ok) {
        const data = await res.json();
        setRestoreJobs(data);
      }
    } catch {}
  }, []);

  const fetchCorruptionSummary = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/health/corruption-summary");
      if (res.ok) {
        const data = await res.json();
        setCorruptionSummary(data);
      }
    } catch {}
  }, []);

  const fetchAuditLog = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/audit/logs");
      if (res.ok) {
        const data = await res.json();
        setAuditLog(data);
      }
    } catch {}
  }, []);

  const checkSetupStatus = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/setup/status");
      if (res.ok) {
        const data = await res.json();
        setSetupStatus(data);
        if (!data.is_initialized) {
          setActiveModal("setup_wizard");
        }
      }
    } catch {}
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const statusRes = await fetch("/admin/api/status");
      if (!statusRes.ok) {
        setClusterStatus(null);
        return;
      }
      const data = await statusRes.json();
      setClusterStatus(data);

      setIsLoading(true);
      await Promise.allSettled([
        checkSetupStatus(),
        refreshBuckets(),
        refreshVirtualDisks(),
        fetchIamKeys(),
        fetchMeshNodes(),
        fetchRestoreJobs(),
        fetchCorruptionSummary(),
        fetchAuditLog(),
      ]);
    } catch {
      setClusterStatus(null);
    } finally {
      setIsLoading(false);
    }
  }, [
    checkSetupStatus,
    refreshBuckets,
    refreshVirtualDisks,
    fetchIamKeys,
    fetchMeshNodes,
    fetchRestoreJobs,
    fetchCorruptionSummary,
    fetchAuditLog,
  ]);

  // Engine Lifecycle Actions via Tauri IPC
  const refreshEngineStatus = useCallback(async () => {
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const status = await invoke<EngineStatusInfo>("get_s3_engine_status");
        if (status) {
          setEngineStatus(status);
        }
        // Also fetch latest logs
        const newLogs = await invoke<string[]>("get_s3_engine_logs", { sinceLine: logsCountRef.current });
        if (newLogs && newLogs.length > 0) {
          setEngineLogs((prev) => [...prev, ...newLogs]);
          logsCountRef.current += newLogs.length;
        }
      } catch (e) {
        console.error("Failed to query S3 engine status:", e);
      }
    }
  }, []);

  const startEngine = useCallback(async (override?: EngineConfig): Promise<boolean> => {
    const cfg = override || engineConfig;
    if (engineStatusRef.current.state === "running" || engineStatusRef.current.state === "starting") {
      return true;
    }
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        addToast("info", "Starting S3 Storage Engine", `Binding to port ${cfg.port}...`);
        const res = await invoke<EngineStatusInfo>("start_s3_engine", { config: cfg });
        if (res) {
          setEngineStatus(res);
        }
        // Wait and refresh cluster
        setTimeout(() => {
          refreshAll();
          refreshEngineStatus();
        }, 1500);
        return true;
      } catch (e: any) {
        addToast("error", "Engine Startup Failed", e?.toString() || "Unknown error");
        return false;
      }
    } else {
      addToast("warning", "Web Mode", "Engine management requires the Native Desktop App");
      return false;
    }
  }, [engineConfig, addToast, refreshAll, refreshEngineStatus]);

  const stopEngine = useCallback(async (): Promise<boolean> => {
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("stop_s3_engine");
        setEngineStatus((prev) => ({ ...prev, state: "stopped", pid: null }));
        setClusterStatus(null);
        addToast("info", "Engine Stopped", "S3 Storage Gateway has been terminated");
        return true;
      } catch (e: any) {
        addToast("error", "Stop Failed", e?.toString() || "Failed to stop engine");
        return false;
      }
    }
    return false;
  }, [addToast]);

  const restartEngine = useCallback(async (override?: EngineConfig): Promise<boolean> => {
    const cfg = override || engineConfig;
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        addToast("info", "Restarting Engine", "Applying configuration updates...");
        const res = await invoke<EngineStatusInfo>("restart_s3_engine", { config: cfg });
        if (res) {
          setEngineStatus(res);
        }
        setTimeout(() => {
          refreshAll();
          refreshEngineStatus();
        }, 2000);
        return true;
      } catch (e: any) {
        addToast("error", "Restart Failed", e?.toString() || "Failed to restart engine");
        return false;
      }
    }
    return false;
  }, [engineConfig, addToast, refreshAll, refreshEngineStatus]);

  // Initial load and periodic polling
  useEffect(() => {
    // Check engine status and auto-start at most once on mount
    if (isTauri() && !hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      refreshEngineStatus().then(() => {
        if (engineConfig.auto_start && engineStatusRef.current.state === "stopped") {
          startEngine();
        }
      });
    }

    // Initial probe
    refreshAll();

    const interval = setInterval(() => {
      refreshEngineStatus();
      fetchClusterStatus().then(() => {
        if (clusterStatusRef.current) {
          refreshVirtualDisks();
          fetchAuditLog();
        }
      });
    }, 2500);
    return () => clearInterval(interval);
  }, []); // Run on mount only

  // Reload objects when active bucket or prefix changes
  useEffect(() => {
    if (activeBucket) {
      refreshObjects(activeBucket, currentPrefix);
    }
  }, [activeBucket, currentPrefix, refreshObjects]);

  // Virtual Disk Actions
  const mountDisk = async (bucket: string, mountPoint: string, engine?: string): Promise<boolean> => {
    try {
      const res = await fetch("/admin/api/virtual-disks/mount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bucket, mount_point: mountPoint, engine }),
      });
      if (res.ok) {
        addToast("success", "Virtual Disk Mounted", `${bucket} mounted at ${mountPoint}`);
        await refreshVirtualDisks();
        return true;
      }
      
      // Fallback to native Tauri mount command if running in desktop app
      if (isTauri()) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("mount_disk", { bucket, mountPoint });
          addToast("success", "Virtual Disk Mounted", `${bucket} mounted at ${mountPoint}`);
          await refreshVirtualDisks();
          return true;
        } catch (tauriErr: any) {
          console.error("Native mount failed:", tauriErr);
        }
      }

      const err = await res.text();
      addToast("error", "Mount Failed", err || "Could not mount disk");
      return false;
    } catch (e: any) {
      if (isTauri()) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("mount_disk", { bucket, mountPoint });
          addToast("success", "Virtual Disk Mounted", `${bucket} mounted at ${mountPoint}`);
          await refreshVirtualDisks();
          return true;
        } catch (tauriErr: any) {
          console.error("Native mount failed:", tauriErr);
        }
      }
      addToast("error", "Mount Error", e.message);
      return false;
    }
  };

  const unmountDisk = async (mountPoint: string): Promise<boolean> => {
    try {
      const res = await fetch("/admin/api/virtual-disks/unmount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mount_point: mountPoint }),
      });
      if (res.ok) {
        addToast("info", "Drive Unmounted", `Unmounted ${mountPoint}`);
        await refreshVirtualDisks();
        return true;
      }

      if (isTauri()) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("unmount_disk", { mountPoint });
          addToast("info", "Drive Unmounted", `Unmounted ${mountPoint}`);
          await refreshVirtualDisks();
          return true;
        } catch (tauriErr: any) {
          console.error("Native unmount failed:", tauriErr);
        }
      }

      addToast("error", "Unmount Failed", "Could not unmount virtual disk");
      return false;
    } catch (e: any) {
      if (isTauri()) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("unmount_disk", { mountPoint });
          addToast("info", "Drive Unmounted", `Unmounted ${mountPoint}`);
          await refreshVirtualDisks();
          return true;
        } catch (tauriErr: any) {
          console.error("Native unmount failed:", tauriErr);
        }
      }
      addToast("error", "Unmount Error", e.message);
      return false;
    }
  };

  const openInFileManager = async (mountPoint?: string, bucket?: string): Promise<void> => {
    try {
      const target = mountPoint || (bucket ? `/webdav/${bucket}` : "/webdav");
      if (isTauri()) {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_in_file_manager", { target });
      } else {
        window.open(target, "_blank");
      }
    } catch (e: any) {
      addToast("error", "Explorer Error", e.message);
    }
  };

  const downloadDiagnosticBundle = async () => {
    try {
      const res = await fetch("/admin/api/diagnostics/export");
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `shardedmonolith-diagnostics-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        addToast("success", "Export Complete", "Diagnostic telemetry bundle downloaded");
      }
    } catch {
      addToast("error", "Export Failed", "Could not export diagnostic bundle");
    }
  };

  const fetchBucketConfig = async (bucket: string): Promise<BucketConfig | null> => {
    try {
      const res = await fetch(`/admin/api/buckets/${encodeURIComponent(bucket)}/config`);
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch {
      return null;
    }
  };

  const saveBucketConfig = async (bucket: string, config: BucketConfig): Promise<boolean> => {
    try {
      const res = await fetch(`/admin/api/buckets/${encodeURIComponent(bucket)}/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        addToast("success", "Configuration Saved", `Updated governance policies for ${bucket}`);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const fetchDbLogs = async (params: LogQueryParams): Promise<DbLogQueryResult | null> => {
    try {
      const sp = new URLSearchParams();
      if (params.level && params.level !== "ALL") sp.set("level", params.level);
      if (params.target && params.target !== "ALL") sp.set("target", params.target);
      if (params.bucket && params.bucket !== "ALL") sp.set("bucket", params.bucket);
      if (params.search) sp.set("search", params.search);
      if (params.page) sp.set("page", params.page.toString());
      if (params.page_size) sp.set("page_size", params.page_size.toString());
      if (params.sort_by) sp.set("sort_by", params.sort_by);
      if (params.sort_order) sp.set("sort_order", params.sort_order);

      const res = await fetch(`/admin/api/logging/db?${sp.toString()}`);
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch {
      return null;
    }
  };

  const fetchLogFiles = async (): Promise<LogFileInfo[]> => {
    try {
      const res = await fetch("/admin/api/logging/files");
      if (res.ok) {
        return await res.json();
      }
      return [];
    } catch {
      return [];
    }
  };

  const fetchLogFileTail = async (file: string, tail: number = 200, search?: string): Promise<string[]> => {
    try {
      const sp = new URLSearchParams();
      sp.set("file", file);
      sp.set("tail", tail.toString());
      if (search) sp.set("search", search);

      const res = await fetch(`/admin/api/logging/files/view?${sp.toString()}`);
      if (res.ok) {
        const data = await res.json();
        return data.lines || [];
      }
      return [];
    } catch {
      return [];
    }
  };

  return (
    <AdminContext.Provider
      value={{
        clusterStatus,
        buckets,
        activeBucket,
        setActiveBucket,
        objects,
        folders,
        currentPrefix,
        setCurrentPrefix,
        virtualDisks,
        iamKeys,
        meshNodes,
        restoreJobs,
        corruptionSummary,
        auditLog,
        setupStatus,
        activeTab,
        setActiveTab,
        activeModal,
        setActiveModal,
        modalData,
        setModalData,
        toasts,
        addToast,
        removeToast,
        isLoading,
        refreshAll,
        refreshBuckets,
        refreshObjects,
        refreshVirtualDisks,
        mountDisk,
        unmountDisk,
        openInFileManager,
        downloadDiagnosticBundle,
        fetchBucketConfig,
        saveBucketConfig,
        fetchDbLogs,
        fetchLogFiles,
        fetchLogFileTail,
        engineConfig,
        updateEngineConfig,
        engineStatus,
        engineLogs,
        startEngine,
        stopEngine,
        restartEngine,
        refreshEngineStatus,
        isEngineSettingsOpen,
        setIsEngineSettingsOpen,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};
