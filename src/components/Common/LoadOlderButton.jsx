import React from 'react';

export default function LoadOlderButton({ hasOlder, loading, error, onClick }) {
    if (!hasOlder) return null;
    return (
        <div className="text-center">
            {error && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400 mb-1">{error}</p>
            )}
            <button
                type="button"
                onClick={onClick}
                disabled={loading}
                className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
            >
                {loading ? 'Loading older messages...' : 'Load older messages'}
            </button>
        </div>
    );
}
