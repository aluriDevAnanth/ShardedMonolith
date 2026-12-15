import React from "react";
import {
  Network,
  Plus,
  Server,
  Activity,
  Globe,
  Radio,
  Trash2,
  CheckCircle2,
  GitBranch,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const MeshTab: React.FC = () => {
  const { meshNodes, setActiveModal, addToast, refreshAll } = useAdmin();

  const handleRemoveNode = async (nodeId: string) => {
    if (!confirm(`Unregister mesh node '${nodeId}' from topology?`)) return;
    try {
      const res = await fetch(`/admin/api/mesh/nodes/${encodeURIComponent(nodeId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        addToast("info", "Node Unregistered", `Node '${nodeId}' removed from mesh topology.`);
        await refreshAll();
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  const getRoleLabel = (role: any) => {
    if (typeof role === "string") return role;
    if (role?.ActiveEdge) return `ActiveEdge (${role.ActiveEdge.topology})`;
    if (role?.DeepStorage) return `DeepStorage (${role.DeepStorage.topology})`;
    return "Edge Node";
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="glass-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="badge badge-indigo text-xs">Multi-Master Active Mesh</span>
            <span className="text-xs text-slate-400">Zero Single Point of Failure</span>
          </div>
          <h2 className="text-lg font-bold font-display text-white">
            Global Active-Active Mesh Network
          </h2>
          <p className="text-xs text-slate-300">
            Bi-directional active-active object and metadata synchronization across regions with sub-second replication latencies.
          </p>
        </div>

        <button
          onClick={() => setActiveModal("add_node")}
          className="btn btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Register Peer Node</span>
        </button>
      </div>

      {/* Nodes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {meshNodes.length === 0 ? (
          <div className="col-span-full glass-panel p-12 text-center text-slate-500">
            <Network className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-slate-300">Standalone Primary Node</p>
            <p className="text-xs text-slate-400 mt-1">No secondary peer nodes currently registered.</p>
          </div>
        ) : (
          meshNodes.map((node) => (
            <div key={node.node_id} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Server className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white font-mono">{node.node_id}</h3>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-cyan-400" />
                      <span>{node.region}</span>
                    </span>
                  </div>
                </div>

                <span className="badge badge-emerald text-[10px] flex items-center gap-1">
                  <span className="status-dot status-dot-online"></span>
                  <span>Active</span>
                </span>
              </div>

              <div className="space-y-1.5 pt-2 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Endpoint</span>
                  <span className="font-mono text-slate-200">{node.endpoint}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Topology Role</span>
                  <span className="badge badge-indigo text-[10px]">{getRoleLabel(node.role)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Sync Lag</span>
                  <span className="font-mono text-emerald-400 font-semibold">12 ms</span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/5 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Heartbeat: Healthy</span>
                <button
                  onClick={() => handleRemoveNode(node.node_id)}
                  className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                  title="Remove peer node"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
