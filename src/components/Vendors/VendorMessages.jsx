import React, { useEffect, useState } from 'react';
import communicationService from '../../services/communicationService';
import useMessageHistory from '../../hooks/useMessageHistory';
import LoadOlderButton from '../Common/LoadOlderButton';
import { formatDate } from '../../utils/formatters';

const formatTime = (iso) =>
    iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';

// Read-only chat timeline. Officer only: the caller must not render it for other roles.
export default function VendorMessages({ vendorId }) {
    const {
        messages, loading, hasOlder, loadingOlder, olderError,
        scrollRef, onScroll, loadOlder, loadLatest, reset,
    } = useMessageHistory();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        loadLatest((page) => communicationService.getMessages(vendorId, page, { markRead: false }))
            .catch(() => setFailed(true));
        return reset;
    }, [vendorId, loadLatest, reset]);

    return (
        <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">Messages</h2>
            {failed ? (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">Failed to load messages</p>
            ) : loading ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Loading messages...</p>
            ) : messages.length === 0 && !hasOlder ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">No messages with this vendor yet.</p>
            ) : null}
            <div
                ref={scrollRef}
                onScroll={onScroll}
                tabIndex={0}
                aria-label="Message history"
                className="max-h-96 overflow-y-auto space-y-3"
            >
                <LoadOlderButton hasOlder={hasOlder} loading={loadingOlder} error={olderError} onClick={loadOlder} />
                {messages.map((msg) => {
                    const isInternal = msg.message_type === 'internal_note';
                    return (
                        <div
                            key={msg.id}
                            className={`rounded-lg border p-3 text-sm ${
                                isInternal
                                    ? 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/30 dark:border-yellow-700'
                                    : 'bg-gray-50 border-gray-200 dark:bg-gray-700/50 dark:border-gray-700'
                            }`}
                        >
                            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                                {msg.sender_name || msg.sender_type} · {formatDate(msg.created_at)} {formatTime(msg.created_at)}
                                {isInternal && (
                                    <span className="ml-2 font-medium text-yellow-700 dark:text-yellow-300">
                                        Internal note
                                    </span>
                                )}
                            </p>
                            <p className="whitespace-pre-wrap break-words text-gray-900 dark:text-white">{msg.content}</p>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
