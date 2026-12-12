import React, { useState, useEffect } from "react";
import {
  X,
  Download,
  Copy,
  Eye,
  FileCode,
  FileText,
  Binary,
  Check,
  Play,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { ObjectModel } from "../../types/admin";

export const MediaPreviewModal: React.FC = () => {
  const { activeModal, setActiveModal, modalData, addToast } = useAdmin();
  const [textContent, setTextContent] = useState<string | null>(null);
  const [hexView, setHexView] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  if (activeModal !== "media_preview" || !modalData?.object) return null;

  const obj: ObjectModel = modalData.object;
  const bucket: string = modalData.bucket;
  const objectUrl = `/admin/api/objects/${encodeURIComponent(bucket)}/${encodeURIComponent(obj.key)}`;

  const ext = obj.key.split(".").pop()?.toLowerCase() || "";
  const isImage = ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext) || obj.content_type.startsWith("image/");
  const isVideo = ["mp4", "mkv", "webm", "avi", "mov"].includes(ext) || obj.content_type.startsWith("video/");
  const isAudio = ["mp3", "wav", "flac", "ogg"].includes(ext) || obj.content_type.startsWith("audio/");
  const isPdf = ext === "pdf" || obj.content_type === "application/pdf";
  const isText = ["json", "xml", "rs", "ts", "js", "html", "css", "py", "go", "txt", "md", "csv", "log"].includes(ext) || obj.content_type.startsWith("text/");

  useEffect(() => {
    if (isText && obj.size < 5 * 1024 * 1024) {
      setLoading(true);
      fetch(objectUrl)
        .then((res) => res.text())
        .then((text) => setTextContent(text))
        .catch(() => setTextContent("Error loading text content"))
        .finally(() => setLoading(false));
    }
  }, [objectUrl, isText, obj.size]);

  const copyText = () => {
    if (textContent) {
      navigator.clipboard.writeText(textContent);
      setCopied(true);
      addToast("info", "Copied", "Content copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const toHexDump = (str: string) => {
    const bytes = new TextEncoder().encode(str);
    let lines = [];
    for (let i = 0; i < Math.min(bytes.length, 1024); i += 16) {
      const chunk = bytes.slice(i, i + 16);
      const hex = Array.from(chunk)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join(" ");
      const ascii = Array.from(chunk)
        .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
        .join("");
      lines.push(`${i.toString(16).padStart(6, "0")}  ${hex.padEnd(48, " ")}  |${ascii}|`);
    }
    return lines.join("\n");
  };

  return (
    <div className="modal-overlay" onClick={() => setActiveModal(null)}>
      <div
        className="modal-content max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <span className="badge badge-indigo text-xs font-mono">{bucket}</span>
            <h3 className="text-sm font-semibold text-white font-mono truncate max-w-lg" title={obj.key}>
              {obj.key}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {textContent && (
              <button
                onClick={() => setHexView(!hexView)}
                className={`btn text-xs py-1 px-2.5 ${hexView ? "btn-primary" : "btn-secondary"}`}
                title="Toggle Hex View"
              >
                <Binary className="w-3.5 h-3.5" />
                <span>Hex</span>
              </button>
            )}
            {textContent && (
              <button
                onClick={copyText}
                className="btn btn-secondary text-xs py-1 px-2.5"
                title="Copy Text"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            )}
            <a
              href={objectUrl}
              download={obj.key.split("/").pop()}
              className="btn btn-secondary text-xs py-1 px-2.5"
              title="Download File"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
            <button
              onClick={() => setActiveModal(null)}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 p-6 overflow-auto bg-slate-950 flex items-center justify-center min-h-[360px]">
          {isImage ? (
            <div className="max-w-full max-h-[65vh] flex items-center justify-center">
              <img
                src={objectUrl}
                alt={obj.key}
                className="max-w-full max-h-[65vh] object-contain rounded-lg border border-white/10 shadow-2xl"
              />
            </div>
          ) : isVideo ? (
            <div className="w-full max-w-2xl">
              <video
                controls
                src={objectUrl}
                className="w-full rounded-xl border border-white/10 shadow-2xl bg-black"
                autoPlay={false}
              >
                Your browser does not support HTML5 video streaming.
              </video>
              <div className="mt-2 text-center text-xs text-slate-400 font-mono">
                Streaming Line-Rate via HTTP Byte-Range Pipelining
              </div>
            </div>
          ) : isAudio ? (
            <div className="w-full max-w-md p-6 glass-card text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto text-indigo-400">
                <Play className="w-6 h-6 ml-0.5" />
              </div>
              <audio controls src={objectUrl} className="w-full mt-4" />
            </div>
          ) : isPdf ? (
            <iframe
              src={objectUrl}
              title={obj.key}
              className="w-full h-[65vh] rounded-lg border border-white/10 bg-white"
            />
          ) : isText ? (
            <div className="w-full h-full max-h-[65vh] overflow-auto">
              {loading ? (
                <div className="text-center text-slate-400 py-12">Loading content...</div>
              ) : hexView ? (
                <pre className="p-4 rounded-lg bg-slate-900/90 font-mono text-[11px] text-cyan-300 leading-relaxed overflow-x-auto whitespace-pre">
                  {toHexDump(textContent || "")}
                </pre>
              ) : (
                <pre className="p-4 rounded-lg bg-slate-900/90 font-mono text-xs text-slate-200 leading-relaxed overflow-x-auto whitespace-pre-wrap">
                  {textContent}
                </pre>
              )}
            </div>
          ) : (
            <div className="text-center space-y-3 py-12">
              <Binary className="w-12 h-12 text-slate-500 mx-auto" />
              <h4 className="text-base font-semibold text-white">Binary Object Blob</h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                No inline visual preview available for <span className="font-mono text-slate-300">{obj.content_type}</span>.
              </p>
              <a
                href={objectUrl}
                download={obj.key.split("/").pop()}
                className="btn btn-primary text-xs mx-auto inline-flex"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Object ({obj.size} bytes)</span>
              </a>
            </div>
          )}
        </div>

        {/* Footer Metadata */}
        <div className="p-3.5 border-t border-white/10 bg-slate-900/90 flex flex-wrap items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <span>Size: <strong className="text-slate-200 font-mono">{obj.size} bytes</strong></span>
            <span>Type: <strong className="text-slate-200 font-mono">{obj.content_type}</strong></span>
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            ETag: {obj.etag}
          </div>
        </div>
      </div>
    </div>
  );
};
