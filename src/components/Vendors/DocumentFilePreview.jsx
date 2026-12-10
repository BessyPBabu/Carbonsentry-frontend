import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import api from "../../services/api";

// Only types that cannot run script are opened from a blob URL.
const EXTENSIONS = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/tiff": "tiff",
};
const PREVIEW_IMAGES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

const fetchBlob = async (path) => {
  const res = await api.get(path, { responseType: "blob" });
  const type = (res.headers?.["content-type"] || res.data?.type || "").split(";")[0].trim();
  return new Blob([res.data], { type });
};

// The file endpoints need the Bearer token, so they cannot be used as plain src/href.
export default function DocumentFilePreview({ document: doc }) {
  const [file, setFile] = useState({ loading: true, url: null, type: "" });

  useEffect(() => {
    let ignore = false;
    let url = null;
    fetchBlob(`/vendors/documents/${doc.id}/file/`)
      .then((blob) => {
        if (ignore) return;
        url = URL.createObjectURL(blob);
        setFile({ loading: false, url, type: blob.type });
      })
      .catch(() => { if (!ignore) setFile({ loading: false, url: null, type: "" }); });
    return () => {
      ignore = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc.id]);

  const handleDownload = async () => {
    try {
      const blob = await fetchBlob(`/vendors/documents/${doc.id}/download/`);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      const extension = EXTENSIONS[blob.type];
      link.href = url;
      link.download = `${doc.document_type || "document"}${extension ? `.${extension}` : ""}`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download document");
    }
  };

  const { loading, url, type } = file;
  const isPdf = type === "application/pdf";
  const isImage = PREVIEW_IMAGES.includes(type);

  return (
    <div className="border-t dark:border-gray-700 pt-4">
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">File Preview</p>
      {loading ? (
        <p className="text-center py-8 text-gray-500 dark:text-gray-400">Loading file…</p>
      ) : !url ? (
        <p className="text-center py-8 text-red-600 dark:text-red-400">Failed to load file</p>
      ) : isPdf ? (
        <iframe src={url} className="w-full h-96 border dark:border-gray-600 rounded" title="Document Preview" />
      ) : isImage ? (
        <img src={url} alt={doc.document_type || "Document"} className="max-w-full max-h-96 mx-auto" />
      ) : (
        <p className="text-center py-8 text-gray-500 dark:text-gray-400">
          Preview not available for this file type
        </p>
      )}
      <div className="mt-4 flex gap-3">
        {url && (isPdf || isImage) && (
          <a href={url} target="_blank" rel="noopener noreferrer"
            className="flex-1 text-center bg-[#1a8f70] text-white px-4 py-2 rounded-md hover:bg-[#12654e]">
            Open in New Tab
          </a>
        )}
        <button type="button" onClick={handleDownload}
          className="flex-1 text-center border border-[#1a8f70] text-[#1a8f70]
            px-4 py-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700">
          Download
        </button>
      </div>
    </div>
  );
}
