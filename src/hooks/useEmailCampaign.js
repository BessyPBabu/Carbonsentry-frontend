import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import api from "../services/api";
import { getApiErrorMessage } from "../utils/apiErrors";

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 60000;

// Queues a vendor email campaign and polls its job until it completes,
// times out or the component unmounts.
export function useEmailCampaign() {
  const [sending, setSending] = useState(false);
  const mountedRef = useRef(true);
  const timerRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(timerRef.current);
    };
  }, []);

  const wait = () =>
    new Promise((resolve) => { timerRef.current = setTimeout(resolve, POLL_INTERVAL_MS); });

  const report = (job) => {
    const message = `Emails: ${job.sent} sent, ${job.failed} failed, ${job.skipped} skipped`;
    if (job.failed > 0 || job.skipped > 0) toast.warning(message);
    else toast.success(message);
  };

  const reportResend = (job) => {
    if (job.sent > 0 && !job.failed) toast.success("Upload link sent to vendor");
    else toast.error("Failed to send upload link");
  };

  const pollJob = async (jobId, onComplete = report) => {
    const deadline = Date.now() + POLL_TIMEOUT_MS;

    while (mountedRef.current) {
      try {
        const { data } = await api.get(`/vendors/send-emails/${jobId}/`);
        if (!mountedRef.current) return;
        if (data.status === "completed") return onComplete(data);
      } catch (err) {
        if (!mountedRef.current) return;
        // a missing or forbidden job will not recover; other failures may
        if ([403, 404].includes(err.response?.status)) {
          toast.error(getApiErrorMessage(err, "Could not check email status"));
          return;
        }
      }
      if (Date.now() >= deadline) {
        toast.info("Emails are still being sent");
        return;
      }
      await wait();
    }
  };

  // Resolves true once the campaign was queued and the component is still mounted.
  const sendEmails = async (vendorIds) => {
    setSending(true);
    try {
      const { data } = await api.post("/vendors/send-emails/", { vendor_ids: vendorIds });
      if (data?.job_id) await pollJob(data.job_id);
      else toast.success(data?.message || "Emails queued");
      return mountedRef.current;
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to send emails"));
      return false;
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  // Re-sends one document's upload link and reports the delivery outcome.
  const resendLink = async (documentId) => {
    setSending(true);
    try {
      const { data } = await api.post(`/vendors/documents/${documentId}/resend-link/`);
      if (data?.job_id) {
        toast.info("Upload link queued");
        await pollJob(data.job_id, reportResend);
      } else {
        reportResend({ sent: data?.email_sent === false ? 0 : 1 });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to resend link"));
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  return { sendEmails, resendLink, sending };
}
