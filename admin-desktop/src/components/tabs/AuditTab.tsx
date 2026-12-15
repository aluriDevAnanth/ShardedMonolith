import React, { useState } from "react";
import {
  FileText,
  Download,
  Filter,
  Terminal,
  Activity,
  CheckCircle2,
  AlertCircle,
  Copy,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const AuditTab: React.FC = () => {
  const { auditLog, downloadDiagnosticBundle, addToast } = useAdmin();
  const [methodFilter, setMethodFilter] = useState("ALL");

  const exportCsv = () => {
    if (auditLog.length === 0) return;
    const header = "Timestamp,Method,Path,Status,Client_IP,Latency_ms\n";
    const rows = auditLog
      .map(
        (e) =>
          `${new Date(e.timestamp * 1000).toISOString()},${e.method},"${e.path}",${e.status},${e.client_ip},${e.latency_ms}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `s3-audit-log-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast("info", "CSV Exported", "Audit log saved as CSV.");
  };

  const filteredLog = auditLog.filter((e) =>
    methodFilter === "ALL" ? true : e.method === methodFilter
  );

  const getStatusBadge = (status: number) => {
    if (status >= 200 && status < 300) {
      return <span className="badge badge-emerald text-[10px]">{status} OK</span>;
    }
    if (status >= 400 && status < 500) {
      return <span className="badge badge-amber text-[10px]">{status}</span>;
    }
    return <span className="badge badge-rose text-[10px]">{status}</span>;
  };

  const getMethodColor = (m: string) => {
    switch (m) {
      case "GET":
        return "text-cyan-400";
      case "PUT":
        return "text-emerald-400";
      case "POST":
        return "text-indigo-400";
      case "DELETE":
        return "text-rose-400";
      case "PROPFIND":
        return "text-purple-400";
      default:
        return "text-slate-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="glass-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="badge badge-indigo text-xs">Real-Time Access Log Stream</span>
            <span className="text-xs text-slate-400">Axum REST & WebDAV Gateway</span>
          </div>
          <h2 className="text-lg font-bold font-display text-white">
            Audit Trail & Diagnostic Stream
          </h2>
          <p className="text-xs text-slate-300">
            High-fidelity operational logging with real-time latency tracing, status codes, and IP tracking.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={exportCsv}
            className="btn btn-secondary text-xs py-2 px-3 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={downloadDiagnosticBundle}
            className="btn btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cluster Diagnostic Bundle</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <span>Filter Method:</span>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="bg-slate-900 border border-white/10 text-white rounded-lg px-2.5 py-1 text-xs font-mono outline-none"
          >
            <option value="ALL">ALL Methods</option>
            <option value="GET">GET</option>
            <option value="PUT">PUT</option>
            <option value="POST">POST</option>
            <option value="DELETE">DELETE</option>
            <option value="PROPFIND">PROPFIND (WebDAV)</option>
          </select>
        </div>

        <span>{filteredLog.length} Events Logged</span>
      </div>

      {/* Events Table */}
      <div className="glass-panel overflow-hidden">
        <table className="w-full text-left text-xs border-collapse font-mono">
          <thead>
            <tr className="border-b border-white/5 bg-slate-900/60 text-slate-400 font-sans">
              <th className="py-2.5 px-4 font-semibold">Timestamp</th>
              <th className="py-2.5 px-3 font-semibold">Method</th>
              <th className="py-2.5 px-3 font-semibold">Target URI Path</th>
              <th className="py-2.5 px-3 font-semibold">Status</th>
              <th className="py-2.5 px-3 font-semibold">Client IP</th>
              <th className="py-2.5 px-4 text-right font-semibold">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filteredLog.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500 font-sans">
                  No access audit events match the filter.
                </td>
              </tr>
            ) : (
              filteredLog.map((event) => (
                <tr key={event.id} className="hover:bg-white/5 transition-colors">
                  <td className="py-2.5 px-4 text-slate-400 text-[11px]">
                    {new Date(event.timestamp * 1000).toLocaleTimeString()}
                  </td>
                  <td className={`py-2.5 px-3 font-bold ${getMethodColor(event.method)}`}>
                    {event.method}
                  </td>
                  <td className="py-2.5 px-3 text-slate-200 truncate max-w-md" title={event.path}>
                    {event.path}
                  </td>
                  <td className="py-2.5 px-3">{getStatusBadge(event.status)}</td>
                  <td className="py-2.5 px-3 text-slate-400">{event.client_ip}</td>
                  <td className="py-2.5 px-4 text-right text-slate-300">
                    {event.latency_ms.toFixed(1)} ms
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
