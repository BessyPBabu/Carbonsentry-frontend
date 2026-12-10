// True for failures that say nothing about the session: no response, 5xx or throttling.
export function isTransientError(err) {
  const status = err?.response?.status;
  if (err?.response) return status >= 500 || status === 429;
  return Boolean(err?.request);
}

// Reads the message out of a DRF error body: {error}, {detail}, {field: [..]} or [..].
export function getApiErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (!data || typeof data !== "object") return fallback;

  const source = data.error || data.detail || Object.values(data);
  const message = [source].flat(2).filter((m) => typeof m === "string").join(" ");
  return message || fallback;
}
