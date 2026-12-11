import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const time = (m) => Date.parse(m.created_at) || 0;

// Page offsets shift as new messages arrive, so pages overlap: de-duplicate by id.
const mergeMessages = (prev, incoming) => {
    const seen = new Set(prev.map((m) => m.id));
    const fresh = incoming.filter((m) => !seen.has(m.id) && seen.add(m.id));
    if (fresh.length === 0) return prev;
    return [...fresh, ...prev].sort((a, b) => time(a) - time(b));
};

/**
 * Chat history served newest first in pages, kept here in chronological order.
 * `fetchPage(page)` resolves to { results, next }.
 */
export default function useMessageHistory(onOlderError) {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [hasOlder, setHasOlder] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [olderError, setOlderError] = useState('');

    const elementRef = useRef(null);
    const anchorRef = useRef(null);
    const lastIdRef = useRef(null);
    const fetchRef = useRef(null);
    const pageRef = useRef(1);
    const requestRef = useRef(0); // bumping it makes in-flight requests stale
    const busyRef = useRef(false);

    // The list can mount after history has arrived, so open it at the newest message.
    const scrollRef = useCallback((el) => {
        elementRef.current = el;
        if (el) el.scrollTop = el.scrollHeight;
    }, []);

    const reset = useCallback(() => {
        requestRef.current += 1;
        busyRef.current = false;
        anchorRef.current = null;
        setMessages([]);
        setLoading(false);
        setHasOlder(false);
        setLoadingOlder(false);
        setOlderError('');
    }, []);

    const addMessage = useCallback((message) => {
        setMessages((prev) => mergeMessages(prev, [message]));
    }, []);

    // Resolves false when superseded; rejects when the current request fails.
    const loadLatest = useCallback(async (fetchPage) => {
        const request = ++requestRef.current;
        fetchRef.current = fetchPage;
        pageRef.current = 1;
        setLoading(true);
        try {
            const data = await fetchPage(1);
            if (request !== requestRef.current) return false;
            setMessages((prev) => mergeMessages(prev, [...data.results].reverse()));
            setHasOlder(Boolean(data.next));
            return true;
        } catch (err) {
            if (request !== requestRef.current) return false;
            throw err;
        } finally {
            if (request === requestRef.current) setLoading(false);
        }
    }, []);

    // Merges page 1 again without moving the older-page cursor.
    const refreshLatest = useCallback(async () => {
        const request = requestRef.current;
        try {
            const data = await fetchRef.current(1);
            if (request !== requestRef.current) return;
            setMessages((prev) => mergeMessages(prev, [...data.results].reverse()));
        } catch (err) {
            if (request === requestRef.current) throw err;
        }
    }, []);

    const loadOlder = async () => {
        if (busyRef.current || !hasOlder) return;
        busyRef.current = true;
        const request = requestRef.current;
        setLoadingOlder(true);
        setOlderError('');
        try {
            const data = await fetchRef.current(pageRef.current + 1);
            if (request !== requestRef.current) return;
            pageRef.current += 1;
            const el = elementRef.current;
            if (el) anchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
            setMessages((prev) => mergeMessages(prev, [...data.results].reverse()));
            setHasOlder(Boolean(data.next));
        } catch (err) {
            if (request !== requestRef.current) return;
            setOlderError('Failed to load older messages');
            onOlderError?.(err);
        } finally {
            if (request === requestRef.current) {
                busyRef.current = false;
                setLoadingOlder(false);
            }
        }
    };

    const onScroll = (e) => {
        if (e.currentTarget.scrollTop < 40) loadOlder();
    };

    // Keep the reader's place when older messages are prepended; follow only new ones.
    useLayoutEffect(() => {
        const el = elementRef.current;
        const lastId = messages[messages.length - 1]?.id;
        const anchor = anchorRef.current;
        if (el && anchor) {
            el.scrollTop = el.scrollHeight - anchor.height + anchor.top;
            anchorRef.current = null;
        } else if (el && lastId !== lastIdRef.current) {
            el.scrollTop = el.scrollHeight;
        }
        lastIdRef.current = lastId;
    }, [messages, loading, loadingOlder]);

    return {
        messages, loading, hasOlder, loadingOlder, olderError,
        scrollRef, onScroll, loadOlder, loadLatest, refreshLatest, addMessage, reset,
    };
}
