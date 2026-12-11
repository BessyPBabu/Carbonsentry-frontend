import api from './api';

const WS_BASE = (import.meta.env.VITE_WS_BASE_URL || 'ws://127.0.0.1:8000').replace(/\/$/, '');

const toPage = (data) =>
    Array.isArray(data)
        ? { results: data, next: null }
        : { results: data?.results || [], next: data?.next || null };

const createSocket = (url, protocols, { onOpen, onClose, onError, onMessage }) => {
    let ws;

    try {
        ws = protocols ? new WebSocket(url, protocols) : new WebSocket(url);
    } catch {
        // the error message can contain the URL's credentials, so it is not logged
        console.error('communicationService: WebSocket init failed');
        return null;
    }

    ws.onopen    = () => { onOpen?.(); };
    ws.onclose   = (event) => { onClose?.(event); };
    ws.onerror   = (event) => { onError?.(event); };
    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            onMessage?.(data);
        } catch (err) {
            console.error('communicationService: failed to parse WS message', err);
        }
    };

    return ws;
};

const communicationService = {

    // ── REST ──────────────────────────────────────────────────────────────────

    getChatList: async () => {
        const chats = [];
        let page = 1;
        let totalPages = 1;
        do {
            const { data } = await api.get('/communication/chats/', { params: { page } });
            if (Array.isArray(data)) return data;
            chats.push(...(data.results || []));
            totalPages = data.total_pages || 1;
            page += 1;
        } while (page <= totalPages);
        return chats;
    },

    // One page of history, newest first.
    getMessages: async (vendorId, page = 1, { markRead = true } = {}) => {
        const params = markRead ? { page } : { page, mark_read: 0 };
        const res = await api.get(`/communication/chats/${vendorId}/messages/`, { params });
        return toPage(res.data);
    },

    sendChatInvite: async (vendorId, email = '') => {
        const payload = { vendor_id: vendorId };
        if (email && email.trim()) payload.email = email.trim();
        const res = await api.post('/communication/invite/', payload);
        return res.data;
    },

    revokeToken: async (tokenId) => {
        const res = await api.post(`/communication/tokens/${tokenId}/revoke/`);
        return res.data;
    },

    // ── Public (no auth) ──────────────────────────────────────────────────────

    validateToken: async (token) => {
        const res = await api.get(`/communication/validate/${token}/`);
        return res.data;
    },

    verifyOtp: async (token, otpCode) => {
        const res = await api.post('/communication/verify-otp/', {
            token,
            otp_code: otpCode,
        });
        return res.data;
    },

    getVendorHistory: async (token, sessionSecret, page = 1) => {
        const res = await api.get(`/communication/vendor-history/${token}/`, {
            params: { page },
            headers: { 'X-Chat-Session': sessionSecret },
        });
        return toPage(res.data);
    },

    // ── WebSockets ────────────────────────────────────────────────────────────

    /**
     * Opens a WebSocket as an officer. The browser WebSocket API cannot send
     * headers, so a short-lived ticket goes in the URL instead of the JWT.
     * Rejects when the ticket request fails.
     */
    openOfficerSocket: async (vendorId, handlers) => {
        const res = await api.post('/communication/ws-ticket/', { vendor_id: vendorId });
        const url = `${WS_BASE}/ws/chat/${vendorId}/?ticket=${encodeURIComponent(res.data.ticket)}`;
        return createSocket(url, null, handlers);
    },

    /**
     * Opens a WebSocket as a vendor: chat token in the URL, OTP session secret
     * as a subprotocol so it never appears in a URL.
     */
    openVendorSocket: (vendorId, chatToken, sessionSecret, handlers) => {
        if (!chatToken || !sessionSecret) return null;

        const url = `${WS_BASE}/ws/chat/${vendorId}/?chat_token=${chatToken}`;
        return createSocket(url, ['carbonsentry.chat', sessionSecret], handlers);
    },

    /**
     * Sends a message over an open WebSocket.
     * Returns false if the socket is not open.
     */
    sendMessage: (ws, content, messageType = 'vendor_message') => {
        if (!ws || ws.readyState !== WebSocket.OPEN) {
            return false;
        }
        try {
            ws.send(JSON.stringify({ content, message_type: messageType }));
            return true;
        } catch (err) {
            console.error('communicationService.sendMessage: failed to send', err);
            return false;
        }
    },
};

export default communicationService;