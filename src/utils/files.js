import api from "../services/api";

const EXTENSIONS = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/tiff": "tiff",
};

// Only types that cannot run script are opened from a blob URL.
export const PREVIEW_IMAGES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export const fetchBlob = async (path) => {
  const res = await api.get(path, { responseType: "blob" });
  const type = (res.headers?.["content-type"] || res.data?.type || "").split(";")[0].trim();
  return new Blob([res.data], { type });
};

export const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const extension = EXTENSIONS[blob.type];
  link.href = url;
  link.download = `${name || "document"}${extension ? `.${extension}` : ""}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
