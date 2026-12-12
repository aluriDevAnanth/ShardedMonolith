import React from "react";
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useAdmin();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        let icon = <Info className="w-4 h-4 text-cyan-400" />;
        let borderClass = "border-cyan-500/30";
        let bgGlow = "shadow-cyan-500/10";

        if (toast.type === "success") {
          icon = <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
          borderClass = "border-emerald-500/30";
          bgGlow = "shadow-emerald-500/10";
        } else if (toast.type === "error") {
          icon = <AlertCircle className="w-4 h-4 text-rose-400" />;
          borderClass = "border-rose-500/30";
          bgGlow = "shadow-rose-500/10";
        } else if (toast.type === "warning") {
          icon = <AlertTriangle className="w-4 h-4 text-amber-400" />;
          borderClass = "border-amber-500/30";
          bgGlow = "shadow-amber-500/10";
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-xl bg-slate-900/90 backdrop-blur-xl border ${borderClass} shadow-lg ${bgGlow} flex items-start gap-3 transition-all animate-fadeIn`}
          >
            <div className="mt-0.5 flex-shrink-0">{icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-100">{toast.title}</div>
              {toast.message && (
                <div className="text-xs text-slate-400 mt-0.5 break-words">{toast.message}</div>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-500 hover:text-slate-300 transition-colors p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
