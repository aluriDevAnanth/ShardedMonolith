import React from "react";
import {
  Snowflake,
  Play,
  Clock,
  CheckCircle2,
  AlertCircle,
  Database,
  ArrowRight,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const GlacierTab: React.FC = () => {
  const { restoreJobs, setActiveModal } = useAdmin();

  const formatDate = (timestamp: number) => {
    if (!timestamp) return "-";
    return new Date(timestamp * 1000).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="glass-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="badge badge-cyan text-xs">Deep Archive & Glacier Tiering</span>
            <span className="text-xs text-slate-400">Automated Bit-Rot Resistant Freezing</span>
          </div>
          <h2 className="text-lg font-bold font-display text-white">
            S3 Glacier Rehydration Engine
          </h2>
          <p className="text-xs text-slate-300">
            Restore archived cold objects from dense storage back into active NVMe caches with Expedited (1-5m), Standard (3-5h), and Bulk (5-12h) retrieval tiers.
          </p>
        </div>

        <button
          onClick={() => setActiveModal("glacier_restore")}
          className="btn btn-cyan text-xs py-2 px-3.5 flex items-center gap-1.5"
        >
          <Play className="w-4 h-4" />
          <span>Request Object Restore</span>
        </button>
      </div>

      {/* Jobs Table */}
      <div className="glass-panel overflow-hidden">
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Snowflake className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Active Restore Jobs</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {restoreJobs.length} In-Flight Jobs
          </span>
        </div>

        {restoreJobs.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <Snowflake className="w-8 h-8 mx-auto opacity-50" />
            <p className="text-sm font-semibold text-slate-300">No Active Rehydration Jobs</p>
            <p className="text-xs text-slate-400">All cold archive objects are currently at rest.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-slate-900/60 text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Job ID</th>
                <th className="py-2.5 px-3 font-semibold">Bucket & Key</th>
                <th className="py-2.5 px-3 font-semibold">Retrieval Tier</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Requested At</th>
                <th className="py-2.5 px-4 text-right font-semibold">Expiration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {restoreJobs.map((job) => (
                <tr key={job.job_id} className="hover:bg-white/5 transition-colors">
                  <td className="py-3 px-4 font-mono text-cyan-300">{job.job_id}</td>
                  <td className="py-3 px-3 text-slate-200">
                    <span className="font-mono text-slate-400">{job.bucket}/</span>
                    <strong className="text-white font-mono">{job.key}</strong>
                  </td>
                  <td className="py-3 px-3">
                    <span className="badge badge-indigo text-[10px]">{job.tier}</span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="badge badge-emerald text-[10px] flex items-center gap-1">
                      <span className="status-dot status-dot-online"></span>
                      <span>{job.status}</span>
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-400">{formatDate(job.requested_at)}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-400">
                    {job.expires_at ? formatDate(job.expires_at) : "Active"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
