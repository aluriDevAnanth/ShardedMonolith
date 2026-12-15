import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Database,
  FileText,
  Terminal,
  RefreshCw,
  Search,
  Filter,
  Download,
  Copy,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  X,
  HardDrive,
  Folder,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type {
  DbLogRecord,
  LogFileInfo,
  LogQueryParams,
} from "../../types/admin";

export const LogsTab: React.FC = () => {
  const {
    fetchDbLogs,
    fetchLogFiles,
    fetchLogFileTail,
    buckets,
    engineLogs,
    addToast,
  } = useAdmin();

  // Mode: "db" | "files" | "live"
  const [activeMode, setActiveMode] = useState<"db" | "files" | "live">("db");

  // ==========================================
  // 1. SQLite DB Lazy DataTable State
  // ==========================================
  const [dbLogs, setDbLogs] = useState<DbLogRecord[]>([]);
  const [dbTotal, setDbTotal] = useState<number>(0);
  const [dbLoading, setDbLoading] = useState<boolean>(false);
  const [selectedRecord, setSelectedRecord] = useState<DbLogRecord | null>(
    null,
  );

  // Filters
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [targetFilter, setTargetFilter] = useState<string>("ALL");
  const [bucketFilter, setBucketFilter] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("timestamp");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const loadDbLogs = useCallback(async () => {
    setDbLoading(true);
    try {
      const params: LogQueryParams = {
        level: levelFilter !== "ALL" ? levelFilter : undefined,
        target: targetFilter !== "ALL" ? targetFilter : undefined,
        bucket: bucketFilter !== "ALL" ? bucketFilter : undefined,
        search: searchKeyword.trim() ? searchKeyword.trim() : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      };
      const res = await fetchDbLogs(params);
      if (res) {
        setDbLogs(res.logs || []);
        setDbTotal(res.total || 0);
      }
    } finally {
      setDbLoading(false);
    }
  }, [
    fetchDbLogs,
    levelFilter,
    targetFilter,
    bucketFilter,
    searchKeyword,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    if (activeMode === "db") {
      loadDbLogs();
    }
  }, [activeMode, loadDbLogs]);

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder("desc");
    }
    setPage(1);
  };

  // ==========================================
  // 2. Fractured File Log Explorer State
  // ==========================================
  const [logFiles, setLogFiles] = useState<LogFileInfo[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [fileLines, setFileLines] = useState<string[]>([]);
  const [fileLoading, setFileLoading] = useState<boolean>(false);
  const [tailCount, setTailCount] = useState<number>(200);
  const [fileSearch, setFileSearch] = useState<string>("");
  const [autoTail, setAutoTail] = useState<boolean>(false);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  const loadLogFiles = useCallback(async () => {
    const files = await fetchLogFiles();
    setLogFiles(files);
    if (files.length > 0 && !selectedFile) {
      setSelectedFile(files[0].relative_path);
    }
  }, [fetchLogFiles, selectedFile]);

  const loadFileTail = useCallback(async () => {
    if (!selectedFile) return;
    setFileLoading(true);
    try {
      const lines = await fetchLogFileTail(
        selectedFile,
        tailCount,
        fileSearch.trim() || undefined,
      );
      setFileLines(lines);
    } finally {
      setFileLoading(false);
    }
  }, [fetchLogFileTail, selectedFile, tailCount, fileSearch]);

  useEffect(() => {
    if (activeMode === "files") {
      loadLogFiles();
    }
  }, [activeMode, loadLogFiles]);

  useEffect(() => {
    if (activeMode === "files" && selectedFile) {
      loadFileTail();
    }
  }, [activeMode, selectedFile, tailCount, loadFileTail]);

  // Auto-tail timer
  useEffect(() => {
    if (activeMode === "files" && autoTail && selectedFile) {
      const interval = setInterval(() => {
        loadFileTail();
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [activeMode, autoTail, selectedFile, loadFileTail]);

  // Auto-scroll when lines update if autoTail is on
  useEffect(() => {
    if (autoTail && terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [fileLines, autoTail]);

  const downloadFile = (relPath: string) => {
    const url = `/admin/api/logging/files/download?file=${encodeURIComponent(relPath)}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = relPath.split("/").pop() || "sharded-monolith.log";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    addToast("info", "Download Started", `Downloading ${a.download}`);
  };

  const copyToClipboard = (text: string, title: string = "Copied") => {
    navigator.clipboard.writeText(text);
    addToast("success", title, "Content copied to clipboard");
  };

  const totalPages = Math.ceil(dbTotal / pageSize) || 1;

  const getLevelBadge = (level: string) => {
    switch (level.toUpperCase()) {
      case "ERROR":
        return (
          <span className="badge badge-rose text-[10px] font-bold">ERROR</span>
        );
      case "WARN":
        return (
          <span className="badge badge-amber text-[10px] font-bold">WARN</span>
        );
      case "INFO":
        return (
          <span className="badge badge-emerald text-[10px] font-bold">
            INFO
          </span>
        );
      case "DEBUG":
        return (
          <span className="badge badge-cyan text-[10px] font-bold">DEBUG</span>
        );
      default:
        return <span className="badge text-[10px]">{level}</span>;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="glass-panel p-6 bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-indigo-950/30 border-indigo-500/20">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="badge badge-indigo text-xs font-semibold">
                Observability & Audit Vault
              </span>
              <span className="text-xs text-slate-400">
                Default Persistence Bucket:{" "}
                <strong className="font-mono text-cyan-300">SM_logging</strong>
              </span>
            </div>
            <h2 className="text-xl font-bold font-display text-white">
              Full-Scale Enterprise Logging Subsystem
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Real-time multi-destination telemetry engine writing synchronously
              to formatted Console, non-blocking indexed SQLite database, and
              rotatable fractured log parts.
            </p>
          </div>

          {/* Mode Tabs Switcher */}
          <div className="flex items-center bg-slate-950/80 p-1.5 rounded-xl border border-white/10 gap-1">
            <button
              onClick={() => setActiveMode("db")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeMode === "db"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>SQLite DB Table</span>
            </button>
            <button
              onClick={() => setActiveMode("files")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeMode === "files"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Fractured Files</span>
            </button>
            <button
              onClick={() => setActiveMode("live")}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeMode === "live"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Process Console</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODE 1: SQLite Database Lazy DataTable                                   */}
      {/* ========================================================================= */}
      {activeMode === "db" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Level Selector Pills */}
            <div className="flex items-center gap-1.5 bg-slate-950/60 p-1 rounded-lg border border-white/5">
              {["ALL", "INFO", "WARN", "ERROR", "DEBUG"].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => {
                    setLevelFilter(lvl);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    levelFilter === lvl
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            {/* Target / Component Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Target:</span>
              <select
                value={targetFilter}
                onChange={(e) => {
                  setTargetFilter(e.target.value);
                  setPage(1);
                }}
                className="input-field text-xs py-1.5 px-2 font-mono"
              >
                <option value="ALL">All Components</option>
                <option value="virtual_disk">virtual_disk</option>
                <option value="webdav">webdav</option>
                <option value="admin_api">admin_api</option>
                <option value="storage">storage</option>
                <option value="engine">engine</option>
                <option value="gc">gc</option>
              </select>
            </div>

            {/* Bucket Filter Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Bucket:</span>
              <select
                value={bucketFilter}
                onChange={(e) => {
                  setBucketFilter(e.target.value);
                  setPage(1);
                }}
                className="input-field text-xs py-1.5 px-2 font-mono"
              >
                <option value="ALL">All Buckets</option>
                {buckets.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="flex-1 min-w-[200px] relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search log message, client IP, or path..."
                value={searchKeyword}
                onChange={(e) => {
                  setSearchKeyword(e.target.value);
                  setPage(1);
                }}
                className="input-field pl-8 text-xs py-1.5"
              />
            </div>

            {/* Refresh Button */}
            <button
              onClick={() => loadDbLogs()}
              disabled={dbLoading}
              className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
              title="Refresh SQLite table"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${dbLoading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {/* Lazy DataTable */}
          <div className="glass-panel overflow-hidden">
            <div className="p-3 border-b border-white/5 flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-400" />
                <span className="font-semibold text-white">
                  Indexed SQLite Log Stream
                </span>
                <span>({dbTotal.toLocaleString()} total entries)</span>
              </div>
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="bg-slate-950 border border-white/10 rounded px-2 py-1 text-xs text-white"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[550px] overflow-y-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950/80 sticky top-0 border-b border-white/10 text-slate-400 text-[11px] uppercase tracking-wider select-none z-10">
                  <tr>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-white"
                      onClick={() => handleSort("id")}
                    >
                      <div className="flex items-center gap-1">
                        <span>ID</span>
                        {sortBy === "id" &&
                          (sortOrder === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          ))}
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-white"
                      onClick={() => handleSort("timestamp")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Timestamp (UTC)</span>
                        {sortBy === "timestamp" &&
                          (sortOrder === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          ))}
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-white"
                      onClick={() => handleSort("level")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Level</span>
                        {sortBy === "level" &&
                          (sortOrder === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          ))}
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-white"
                      onClick={() => handleSort("target")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Component</span>
                        {sortBy === "target" &&
                          (sortOrder === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          ))}
                      </div>
                    </th>
                    <th className="py-2.5 px-3">Message</th>
                    <th className="py-2.5 px-3">Bucket</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:text-white"
                      onClick={() => handleSort("duration_ms")}
                    >
                      <div className="flex items-center gap-1">
                        <span>Latency</span>
                        {sortBy === "duration_ms" &&
                          (sortOrder === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          ))}
                      </div>
                    </th>
                    <th className="py-2.5 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {dbLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-8 text-center text-slate-500"
                      >
                        {dbLoading
                          ? "Loading log records from SQLite..."
                          : "No matching log records found."}
                      </td>
                    </tr>
                  ) : (
                    dbLogs.map((log) => (
                      <tr
                        key={log.id}
                        className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                        onClick={() => setSelectedRecord(log)}
                      >
                        <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">
                          {log.id}
                        </td>
                        <td className="py-2 px-3 text-slate-400 whitespace-nowrap text-[11px]">
                          {log.iso_time ||
                            new Date(log.timestamp * 1000).toISOString()}
                        </td>
                        <td className="py-2 px-3">
                          {getLevelBadge(log.level)}
                        </td>
                        <td className="py-2 px-3 text-indigo-300 font-semibold text-[11px]">
                          {log.target}
                        </td>
                        <td className="py-2 px-3 text-slate-200 max-w-md truncate font-sans text-xs">
                          {log.message}
                        </td>
                        <td className="py-2 px-3 text-cyan-400 font-mono text-[11px]">
                          {log.bucket || "-"}
                        </td>
                        <td className="py-2 px-3">
                          {log.status_code ? (
                            <span
                              className={`text-[11px] font-bold ${
                                log.status_code < 400
                                  ? "text-emerald-400"
                                  : log.status_code < 500
                                    ? "text-amber-400"
                                    : "text-rose-400"
                              }`}
                            >
                              {log.status_code}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-400 text-[11px]">
                          {log.duration_ms
                            ? `${log.duration_ms.toFixed(1)}ms`
                            : "-"}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRecord(log);
                            }}
                            className="p-1 text-slate-400 hover:text-cyan-400 transition-colors"
                            title="Inspect details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="p-3 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
              <div>
                Showing <strong className="text-white">{dbLogs.length}</strong>{" "}
                of{" "}
                <strong className="text-white">
                  {dbTotal.toLocaleString()}
                </strong>{" "}
                rows (Page {page} of {totalPages})
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="btn btn-secondary py-1 px-2.5 text-xs flex items-center gap-1 disabled:opacity-30"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="font-mono text-cyan-400 px-2 font-bold">
                  {page}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="btn btn-secondary py-1 px-2.5 text-xs flex items-center gap-1 disabled:opacity-30"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: Fractured File Log Explorer (Industry Standard)                  */}
      {/* ========================================================================= */}
      {activeMode === "files" && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Left: Fractured Files List */}
          <div className="glass-panel p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <div className="flex items-center gap-2 text-white text-xs font-semibold">
                <Folder className="w-4 h-4 text-indigo-400" />
                <span>Log Part Segments</span>
              </div>
              <button
                onClick={() => loadLogFiles()}
                className="text-slate-400 hover:text-white"
                title="Refresh log files"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-[550px] overflow-y-auto">
              {logFiles.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  No fractured log parts found.
                </div>
              ) : (
                logFiles.map((f) => {
                  const isSel = selectedFile === f.relative_path;
                  return (
                    <div
                      key={f.relative_path}
                      onClick={() => setSelectedFile(f.relative_path)}
                      className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                        isSel
                          ? "bg-indigo-600/20 border-indigo-500/50 text-white shadow-sm"
                          : "bg-slate-950/40 border-white/5 text-slate-400 hover:bg-white/5 hover:text-slate-200"
                      }`}
                    >
                      <div className="font-mono font-medium truncate text-[11px] text-cyan-300">
                        {f.file_name}
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                        <span>{f.date}</span>
                        <span className="font-mono text-slate-400">
                          {formatFileSize(f.size_bytes)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: File Stream Viewer */}
          <div className="md:col-span-3 glass-panel flex flex-col h-[600px] overflow-hidden">
            {/* Viewer Header */}
            <div className="p-3 border-b border-white/10 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span className="font-mono text-white text-xs font-semibold truncate max-w-xs">
                  {selectedFile
                    ? selectedFile.split("/").pop()
                    : "No file selected"}
                </span>
                <span className="badge badge-cyan text-[10px]">
                  {fileLines.length} lines
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Search within file */}
                <div className="relative">
                  <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter in file..."
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && loadFileTail()}
                    className="bg-slate-900 border border-white/10 rounded-md pl-7 pr-2 py-1 text-xs text-white w-32 focus:w-44 transition-all"
                  />
                </div>

                {/* Tail selector */}
                <select
                  value={tailCount}
                  onChange={(e) => setTailCount(Number(e.target.value))}
                  className="bg-slate-900 border border-white/10 rounded-md px-2 py-1 text-xs text-white"
                >
                  <option value={100}>Tail 100</option>
                  <option value={200}>Tail 200</option>
                  <option value={500}>Tail 500</option>
                  <option value={1000}>Tail 1000</option>
                </select>

                {/* Auto-tail toggle */}
                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoTail}
                    onChange={(e) => setAutoTail(e.target.checked)}
                    className="rounded bg-slate-900 border-white/20 text-indigo-600 focus:ring-0"
                  />
                  <span>Live Follow</span>
                </label>

                {/* Download button */}
                {selectedFile && (
                  <button
                    onClick={() => downloadFile(selectedFile)}
                    className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                    title="Download raw log part"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </button>
                )}

                {/* Copy button */}
                <button
                  onClick={() =>
                    copyToClipboard(fileLines.join("\n"), "Log Lines Copied")
                  }
                  className="btn btn-secondary text-xs py-1 px-2 flex items-center"
                  title="Copy log to clipboard"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Terminal Body */}
            <div className="flex-1 p-4 bg-slate-950 font-mono text-[11px] leading-relaxed overflow-y-auto space-y-0.5 text-slate-300 select-text">
              {fileLines.length === 0 ? (
                <div className="text-slate-500 py-12 text-center">
                  {fileLoading
                    ? "Reading fractured log lines..."
                    : "No log lines available in this segment."}
                </div>
              ) : (
                fileLines.map((line, idx) => {
                  const isErr = line.includes("[ERROR]");
                  const isWarn = line.includes("[WARN]");
                  const isInfo = line.includes("[INFO]");
                  const isDebug = line.includes("[DEBUG]");

                  let lineClass = "text-slate-300";
                  if (isErr)
                    lineClass =
                      "text-rose-400 font-semibold bg-rose-500/10 px-1 rounded";
                  else if (isWarn)
                    lineClass = "text-amber-300 bg-amber-500/10 px-1 rounded";
                  else if (isInfo) lineClass = "text-emerald-300";
                  else if (isDebug) lineClass = "text-cyan-300";

                  return (
                    <div
                      key={idx}
                      className="flex items-start gap-3 hover:bg-white/[0.04] py-0.5 px-1 rounded"
                    >
                      <span className="text-slate-600 select-none w-10 text-right flex-shrink-0">
                        {idx + 1}
                      </span>
                      <span className={`break-all ${lineClass}`}>{line}</span>
                    </div>
                  );
                })
              )}
              <div ref={terminalEndRef} />
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 3: Process Console Stream (Supervisor Stdout/Stderr)                 */}
      {/* ========================================================================= */}
      {activeMode === "live" && (
        <div className="glass-panel overflow-hidden flex flex-col h-[600px]">
          <div className="p-3 border-b border-white/10 bg-slate-950/70 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-white">
                Live Rust Backend Engine Output
              </span>
              <span className="badge badge-emerald text-[10px]">
                Active Stream
              </span>
            </div>
            <button
              onClick={() =>
                copyToClipboard(engineLogs.join("\n"), "Console Logs Copied")
              }
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
            >
              <Copy className="w-3 h-3" />
              <span>Copy Console Buffer</span>
            </button>
          </div>

          <div className="flex-1 p-4 bg-slate-950 font-mono text-[11px] leading-relaxed overflow-y-auto space-y-0.5 text-slate-300 select-text">
            {engineLogs.length === 0 ? (
              <div className="text-slate-500 py-12 text-center">
                Waiting for engine console stdout/stderr buffer...
              </div>
            ) : (
              engineLogs.map((line, idx) => (
                <div
                  key={idx}
                  className="hover:bg-white/[0.04] py-0.5 px-1 rounded"
                >
                  <span
                    className={
                      line.startsWith("[ERR]")
                        ? "text-rose-400"
                        : "text-slate-300"
                    }
                  >
                    {line}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* JSON Record Inspector Modal                                              */}
      {/* ========================================================================= */}
      {selectedRecord && (
        <div className="modal-overlay" onClick={() => setSelectedRecord(null)}>
          <div
            className="modal-content max-w-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-indigo-400">
                <Database className="w-5 h-5" />
                <h3 className="text-base font-semibold text-white">
                  Log Record #{selectedRecord.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 space-y-1">
                  <span className="text-slate-400 block text-[10px]">
                    Timestamp (UTC)
                  </span>
                  <span className="text-white font-mono">
                    {selectedRecord.iso_time}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 space-y-1">
                  <span className="text-slate-400 block text-[10px]">
                    Severity Level
                  </span>
                  <div>{getLevelBadge(selectedRecord.level)}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 space-y-1">
                  <span className="text-slate-400 block text-[10px]">
                    Subsystem Component
                  </span>
                  <span className="text-cyan-300 font-mono font-semibold">
                    {selectedRecord.target}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 space-y-1">
                  <span className="text-slate-400 block text-[10px]">
                    Target Bucket
                  </span>
                  <span className="text-emerald-300 font-mono">
                    {selectedRecord.bucket || "Global"}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">Message</span>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-white/5 font-mono text-white text-[11px] leading-relaxed break-all">
                  {selectedRecord.message}
                </div>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">
                  Structured Metadata JSON
                </span>
                <pre className="p-3 rounded-lg bg-slate-950 border border-white/10 font-mono text-[11px] text-cyan-300 overflow-x-auto max-h-48">
                  {JSON.stringify(selectedRecord.metadata, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <button
                onClick={() =>
                  copyToClipboard(
                    JSON.stringify(selectedRecord, null, 2),
                    "Full Log JSON Copied",
                  )
                }
                className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Full Record JSON</span>
              </button>
              <button
                onClick={() => setSelectedRecord(null)}
                className="btn btn-primary text-xs py-1.5 px-4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
