import React, { useState } from "react";
import {
  Folder,
  File,
  FileText,
  FileCode,
  Image as ImageIcon,
  Video,
  Music,
  Upload,
  Plus,
  Trash2,
  Eye,
  Link as LinkIcon,
  Layers,
  Search,
  Download,
  FolderTree,
  Archive,
  ChevronRight,
  MoreVertical,
  CheckSquare,
  Square,
  Sparkles,
} from "lucide-react";
import { useAdmin } from "../../context/AdminContext";
import type { ObjectModel } from "../../types/admin";

export const ObjectsTab: React.FC = () => {
  const {
    buckets,
    activeBucket,
    setActiveBucket,
    objects,
    folders,
    currentPrefix,
    setCurrentPrefix,
    refreshObjects,
    refreshBuckets,
    setActiveModal,
    setModalData,
    addToast,
  } = useAdmin();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  const formatDate = (timestamp: number) => {
    if (!timestamp) return "-";
    return new Date(timestamp * 1000).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getFileIcon = (key: string, contentType: string) => {
    const ext = key.split(".").pop()?.toLowerCase() || "";
    if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext) || contentType.startsWith("image/")) {
      return <ImageIcon className="w-4 h-4 text-emerald-400" />;
    }
    if (["mp4", "mkv", "webm", "avi", "mov"].includes(ext) || contentType.startsWith("video/")) {
      return <Video className="w-4 h-4 text-purple-400" />;
    }
    if (["mp3", "wav", "flac", "ogg"].includes(ext) || contentType.startsWith("audio/")) {
      return <Music className="w-4 h-4 text-amber-400" />;
    }
    if (["json", "xml", "rs", "ts", "js", "html", "css", "py", "go"].includes(ext)) {
      return <FileCode className="w-4 h-4 text-cyan-400" />;
    }
    if (["pdf", "txt", "md"].includes(ext) || contentType.startsWith("text/")) {
      return <FileText className="w-4 h-4 text-blue-400" />;
    }
    return <File className="w-4 h-4 text-slate-400" />;
  };

  const handleCreateFolder = async () => {
    if (!activeBucket || !newFolderName.trim()) return;
    const clean = newFolderName.trim().replace(/^\/+|\/+$/g, "");
    const folderKey = `${currentPrefix}${clean}/`;

    try {
      const res = await fetch(`/admin/api/objects/${encodeURIComponent(activeBucket)}/${encodeURIComponent(folderKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-directory" },
        body: new Blob([]),
      });
      if (res.ok) {
        addToast("success", "Folder Created", `Created folder '${clean}'`);
        setNewFolderName("");
        setShowNewFolderInput(false);
        await refreshObjects(activeBucket, currentPrefix);
        await refreshBuckets();
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  const handleDeleteObject = async (key: string) => {
    if (!activeBucket || !confirm(`Delete object '${key}'?`)) return;
    try {
      const res = await fetch(`/admin/api/objects/${encodeURIComponent(activeBucket)}/${encodeURIComponent(key)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        addToast("info", "Object Deleted", `Deleted '${key}'`);
        await refreshObjects(activeBucket, currentPrefix);
        await refreshBuckets();
      }
    } catch (e: any) {
      addToast("error", "Error", e.message);
    }
  };

  const handleBatchDelete = async () => {
    if (!activeBucket || selectedKeys.length === 0) return;
    if (!confirm(`Delete ${selectedKeys.length} selected objects?`)) return;

    try {
      const res = await fetch(`/admin/api/objects/${encodeURIComponent(activeBucket)}/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", keys: selectedKeys }),
      });
      if (res.ok) {
        addToast("success", "Batch Delete Complete", `Removed ${selectedKeys.length} objects.`);
        setSelectedKeys([]);
        await refreshObjects(activeBucket, currentPrefix);
        await refreshBuckets();
      }
    } catch (e: any) {
      addToast("error", "Batch Error", e.message);
    }
  };

  const handleDownload = (key: string) => {
    if (!activeBucket) return;
    const url = `/admin/api/objects/${encodeURIComponent(activeBucket)}/${encodeURIComponent(key)}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = key.split("/").pop() || "download";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const filteredObjects = objects.filter((o) =>
    o.key.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const prefixSegments = currentPrefix.split("/").filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Bucket Bar & Actions */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-4">
        {/* Bucket Picker & Breadcrumb */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-indigo-400" />
            <select
              value={activeBucket || ""}
              onChange={(e) => {
                setActiveBucket(e.target.value);
                setCurrentPrefix("");
              }}
              className="bg-slate-900 border border-white/10 text-white rounded-lg px-2.5 py-1 text-xs font-mono outline-none"
            >
              {buckets.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <span className="text-slate-600">/</span>

          {/* Breadcrumbs */}
          <div className="flex items-center gap-1.5 text-xs">
            <button
              onClick={() => setCurrentPrefix("")}
              className={`hover:text-white transition-colors ${
                currentPrefix === "" ? "text-indigo-400 font-semibold" : "text-slate-400"
              }`}
            >
              root
            </button>
            {prefixSegments.map((seg, idx) => {
              const fullPrefix = `${prefixSegments.slice(0, idx + 1).join("/")}/`;
              const isLast = idx === prefixSegments.length - 1;
              return (
                <React.Fragment key={fullPrefix}>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                  <button
                    onClick={() => setCurrentPrefix(fullPrefix)}
                    className={`hover:text-white transition-colors ${
                      isLast ? "text-indigo-400 font-semibold" : "text-slate-400"
                    }`}
                  >
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {showNewFolderInput ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="Folder name..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                className="input-field text-xs py-1 px-2.5 w-36"
                autoFocus
              />
              <button
                onClick={handleCreateFolder}
                className="btn btn-primary text-xs py-1 px-2.5"
              >
                Create
              </button>
              <button
                onClick={() => setShowNewFolderInput(false)}
                className="btn btn-secondary text-xs py-1 px-2"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowNewFolderInput(true)}
              className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Folder</span>
            </button>
          )}

          <button
            onClick={() => setActiveModal("multipart_manager")}
            className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            title="Inspect active multipart upload chunks"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Multiparts</span>
          </button>

          <button
            onClick={() => setActiveModal("upload_file")}
            className="btn btn-primary text-xs py-1.5 px-3.5 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Object</span>
          </button>
        </div>
      </div>

      {/* Batch Action Strip (when objects selected) */}
      {selectedKeys.length > 0 && (
        <div className="glass-panel p-3 bg-indigo-950/40 border-indigo-500/30 flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2 text-xs text-indigo-300 font-medium">
            <CheckSquare className="w-4 h-4 text-indigo-400" />
            <span>{selectedKeys.length} objects selected</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBatchDelete}
              className="btn btn-danger text-xs py-1 px-2.5 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Batch Delete</span>
            </button>
            <button
              onClick={() => setSelectedKeys([])}
              className="btn btn-secondary text-xs py-1 px-2.5"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Search & Object Count Bar */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Filter current view..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-8 text-xs py-1.5"
          />
        </div>
        <span>
          Showing {folders.length} folders, {filteredObjects.length} objects
        </span>
      </div>

      {/* Folders & Objects Table */}
      <div className="glass-panel overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-white/5 bg-slate-900/60 text-slate-400">
              <th className="py-2.5 px-4 w-10">
                <input
                  type="checkbox"
                  checked={filteredObjects.length > 0 && selectedKeys.length === filteredObjects.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedKeys(filteredObjects.map((o) => o.key));
                    } else {
                      setSelectedKeys([]);
                    }
                  }}
                  className="rounded bg-slate-800 border-white/10"
                />
              </th>
              <th className="py-2.5 px-3 font-semibold">Name</th>
              <th className="py-2.5 px-3 font-semibold">Size</th>
              <th className="py-2.5 px-3 font-semibold">Content-Type</th>
              <th className="py-2.5 px-3 font-semibold">Last Modified</th>
              <th className="py-2.5 px-3 font-semibold">ETag</th>
              <th className="py-2.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {/* Folders List */}
            {folders.map((folderPath) => {
              const displayName = folderPath.replace(currentPrefix, "");
              return (
                <tr
                  key={folderPath}
                  onClick={() => setCurrentPrefix(folderPath)}
                  className="hover:bg-white/5 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4"></td>
                  <td className="py-2.5 px-3 font-medium text-white flex items-center gap-2">
                    <Folder className="w-4 h-4 text-amber-400 fill-amber-400/20" />
                    <span>{displayName}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 font-mono">-</td>
                  <td className="py-2.5 px-3 text-slate-500">Directory</td>
                  <td className="py-2.5 px-3 text-slate-500">-</td>
                  <td className="py-2.5 px-3 text-slate-500 font-mono">-</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  </td>
                </tr>
              );
            })}

            {/* Objects List */}
            {filteredObjects.length === 0 && folders.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  <FolderTree className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <span>No objects found in this path.</span>
                </td>
              </tr>
            ) : (
              filteredObjects.map((obj) => {
                const displayName = obj.key.replace(currentPrefix, "");
                const isSelected = selectedKeys.includes(obj.key);

                return (
                  <tr
                    key={obj.key}
                    className={`hover:bg-white/5 transition-colors ${
                      isSelected ? "bg-indigo-950/20" : ""
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(obj.key)}
                        className="rounded bg-slate-800 border-white/10"
                      />
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-200">
                      <div className="flex items-center gap-2 max-w-xs sm:max-w-md truncate">
                        {getFileIcon(obj.key, obj.content_type)}
                        <span className="truncate" title={obj.key}>
                          {displayName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {formatBytes(obj.size)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px] truncate max-w-[140px]">
                      {obj.content_type || "application/octet-stream"}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">
                      {formatDate(obj.last_modified)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] truncate max-w-[90px]" title={obj.etag}>
                      {obj.etag ? `"${obj.etag.slice(0, 8)}..."` : "-"}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Preview */}
                        <button
                          onClick={() => {
                            setModalData({ object: obj, bucket: activeBucket });
                            setActiveModal("media_preview");
                          }}
                          className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-white/5 rounded-md transition-colors"
                          title="Preview in browser"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* Presigned URL */}
                        <button
                          onClick={() => {
                            setModalData({ object: obj, bucket: activeBucket });
                            setActiveModal("presigned_url");
                          }}
                          className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-white/5 rounded-md transition-colors"
                          title="Generate presigned share link"
                        >
                          <LinkIcon className="w-3.5 h-3.5" />
                        </button>

                        {/* Shard Placement */}
                        <button
                          onClick={() => {
                            setModalData({ object: obj, bucket: activeBucket });
                            setActiveModal("shard_placement");
                          }}
                          className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-white/5 rounded-md transition-colors"
                          title="View SIMD Reed-Solomon shard layout"
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>

                        {/* xl.meta Inspector */}
                        <button
                          onClick={() => {
                            setModalData({ object: obj, bucket: activeBucket });
                            setActiveModal("meta_inspector");
                          }}
                          className="p-1.5 text-slate-400 hover:text-violet-400 hover:bg-white/5 rounded-md transition-colors"
                          title="Inspect xl.meta binary MessagePack descriptor"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>

                        {/* Download */}
                        <button
                          onClick={() => handleDownload(obj.key)}
                          className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-white/5 rounded-md transition-colors"
                          title="Download file"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleDeleteObject(obj.key)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors"
                          title="Delete object"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
