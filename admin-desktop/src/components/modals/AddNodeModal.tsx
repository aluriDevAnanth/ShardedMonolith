import React, { useState } from "react";
import { X, Server, Plus } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const AddNodeModal: React.FC = () => {
  const { activeModal, setActiveModal, refreshAll, addToast } = useAdmin();
  const [nodeId, setNodeId] = useState("");
  const [endpoint, setEndpoint] = useState("http://");
  const [region, setRegion] = useState("eu-central-1");
  const [roleType, setRoleType] = useState<"ActiveEdge" | "DeepStorage">("ActiveEdge");
  const [topology, setTopology] = useState("4+2 NVMe");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (activeModal !== "add_node") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nodeId.trim() || !endpoint.trim()) return;

    setIsSubmitting(true);
    try {
      const nodeRole =
        roleType === "ActiveEdge"
          ? { ActiveEdge: { topology } }
          : { DeepStorage: { topology } };

      const res = await fetch("/admin/api/mesh/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          node_id: nodeId.trim(),
          endpoint: endpoint.trim(),
          region: region.trim(),
          role: nodeRole,
          is_active: true,
          last_heartbeat_secs: Math.floor(Date.now() / 1000),
        }),
      });

      if (res.ok) {
        addToast("success", "Peer Node Registered", `Node '${nodeId}' added to active mesh.`);
        await refreshAll();
        setActiveModal(null);
      } else {
        const err = await res.text();
        addToast("error", "Registration Failed", err);
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div className="modal-content max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-indigo-400">
            <Server className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Register Peer Mesh Node</h3>
          </div>
          <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Node Identifier</label>
            <input
              type="text"
              placeholder="e.g. edge-eu-01"
              value={nodeId}
              onChange={(e) => setNodeId(e.target.value)}
              className="input-field text-xs font-mono"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Endpoint URL</label>
            <input
              type="text"
              placeholder="http://10.0.1.20:9000"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className="input-field text-xs font-mono"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Region</label>
              <input
                type="text"
                placeholder="e.g. eu-central-1"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="input-field text-xs font-mono"
                required
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Node Role</label>
              <select
                value={roleType}
                onChange={(e) => {
                  const val = e.target.value as "ActiveEdge" | "DeepStorage";
                  setRoleType(val);
                  setTopology(val === "ActiveEdge" ? "4+2 NVMe" : "8+2 Dense HDD");
                }}
                className="input-field text-xs"
              >
                <option value="ActiveEdge">ActiveEdge (Hot Cache)</option>
                <option value="DeepStorage">DeepStorage (Cold Archive)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">Storage Topology Tag</label>
            <input
              type="text"
              value={topology}
              onChange={(e) => setTopology(e.target.value)}
              className="input-field text-xs font-mono"
            />
          </div>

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
              disabled={isSubmitting || !nodeId.trim() || !endpoint.trim()}
              className="btn btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isSubmitting ? "Registering..." : "Register Node"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
