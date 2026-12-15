import React, { useState, useRef } from "react";
import { X, Upload, File, CheckCircle2, AlertCircle } from "lucide-react";
import { useAdmin } from "../../context/AdminContext";

export const UploadFileModal: React.FC = () => {
  const { activeModal, setActiveModal, activeBucket, currentPrefix, refreshObjects, refreshBuckets, addToast } = useAdmin();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [prefix, setPrefix] = useState<string>(currentPrefix);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (activeModal !== "upload_file" || !activeBucket) return null;

  const handleFiles = (files: FileList | null) => {
    if (files) {
      setSelectedFiles(Array.from(files));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files) {
      setSelectedFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    setIsUploading(true);
    setProgress(0);

    let successCount = 0;
    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      const cleanPrefix = prefix.replace(/^\/+/, "");
      const key = `${cleanPrefix}${file.name}`;

      try {
        const res = await fetch(
          `/admin/api/objects/${encodeURIComponent(activeBucket)}/${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": file.type || "application/octet-stream",
            },
            body: file,
          }
        );

        if (res.ok) {
          successCount++;
        }
      } catch (e: any) {
        console.error("Upload error:", e);
      }
      setProgress(Math.round(((i + 1) / selectedFiles.length) * 100));
    }

    setIsUploading(false);
    addToast(
      successCount === selectedFiles.length ? "success" : "warning",
      "Upload Complete",
      `Uploaded ${successCount}/${selectedFiles.length} files to '${activeBucket}'.`
    );
    await refreshObjects(activeBucket, prefix);
    await refreshBuckets();
    setActiveModal(null);
  };

  return (
    <div className="modal-overlay" onClick={() => !isUploading && setActiveModal(null)}>
      <div className="modal-content max-w-lg p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-indigo-400">
            <Upload className="w-5 h-5" />
            <h3 className="text-base font-semibold text-white">Upload Objects to {activeBucket}</h3>
          </div>
          {!isUploading && (
            <button onClick={() => setActiveModal(null)} className="text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="space-y-3.5 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Prefix / Folder Destination</label>
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="e.g. media/2026/ (leave empty for root)"
              className="input-field text-xs font-mono"
              disabled={isUploading}
            />
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="p-8 border-2 border-dashed border-white/15 hover:border-indigo-500/50 rounded-xl bg-slate-900/50 text-center cursor-pointer transition-all space-y-2"
          >
            <input
              type="file"
              multiple
              ref={fileInputRef}
              onChange={(e) => handleFiles(e.target.files)}
              className="hidden"
              disabled={isUploading}
            />
            <Upload className="w-8 h-8 text-indigo-400 mx-auto" />
            <div className="text-slate-200 font-medium">
              Click to select or drag and drop files here
            </div>
            <div className="text-[11px] text-slate-500">
              Supports 4K video files, MKV, raw documents, images, and binary archives
            </div>
          </div>

          {/* Selected File List */}
          {selectedFiles.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1.5 p-2 rounded-lg bg-slate-900/60 border border-white/5">
              {selectedFiles.map((f, i) => (
                <div key={i} className="flex items-center justify-between text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5 truncate">
                    <File className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </div>
                  <span className="font-mono text-slate-500 text-[10px]">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Progress Bar */}
          {isUploading && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Uploading...</span>
                <span className="font-mono text-indigo-400">{progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              disabled={isUploading}
              className="btn btn-secondary text-xs py-1.5 px-3"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleUpload}
              disabled={isUploading || selectedFiles.length === 0}
              className="btn btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploading ? "Uploading..." : `Upload (${selectedFiles.length})`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
