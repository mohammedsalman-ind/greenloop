import React, { useState } from 'react';
import { useOfflineSyncStatus } from '@/utils/offlineSync';
import { useGreenLoopStore } from '@/store/GreenLoopStore.helpers';

export const OfflineStatusBanner: React.FC = () => {
  const { addMaterialAction } = useGreenLoopStore();
  const {
    isOnline,
    isSyncing,
    pendingSurveysCount,
    pendingActionsCount,
    totalPendingPhotos,
    hasPendingQueue,
    lastSyncResult,
    manualSync,
  } = useOfflineSyncStatus(addMaterialAction);

  const [dismissed, setDismissed] = useState(false);

  // If online, not syncing, and nothing queued, keep header clean
  if (isOnline && !hasPendingQueue && !isSyncing && !lastSyncResult) {
    return null;
  }

  if (dismissed && isOnline && !hasPendingQueue) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border-b px-4 py-2 text-xs transition-all duration-300 ${
        !isOnline
          ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
          : isSyncing
          ? 'bg-blue-600 text-white border-blue-700 shadow-xs animate-pulse'
          : hasPendingQueue
          ? 'bg-emerald-700 text-white border-emerald-800'
          : 'bg-emerald-600 text-white border-emerald-700'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {!isOnline ? (
            <span className="flex size-2 rounded-full bg-amber-200 animate-ping" />
          ) : isSyncing ? (
            <span className="flex size-2 rounded-full bg-white animate-spin" />
          ) : (
            <span className="flex size-2 rounded-full bg-emerald-300" />
          )}

          <div className="font-medium">
            {!isOnline ? (
              <span>
                <strong>📡 Offline Basement Mode (No Signal)</strong> — Jio/Airtel dead zone detected. Surveys, photos, and specs are safely saved locally in your device&apos;s IndexedDB cache.
              </span>
            ) : isSyncing ? (
              <span>
                <strong>🔄 4G Restored · Auto-Syncing...</strong> Uploading {pendingSurveysCount} basement survey(s) and {totalPendingPhotos} photo(s) to GreenLoop.
              </span>
            ) : hasPendingQueue ? (
              <span>
                <strong>⚡ 4G Online</strong> — {pendingSurveysCount} survey(s) and {pendingActionsCount} action(s) queued from basement. Ready to sync.
              </span>
            ) : (
              <span>
                <strong>✅ Sync Complete</strong> — All basement surveys and photos have been successfully uploaded to the server!
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOnline && hasPendingQueue && !isSyncing && (
            <button
              type="button"
              onClick={() => manualSync()}
              className="rounded-md bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-white/30 transition shadow-2xs"
            >
              Sync Now ⚡
            </button>
          )}

          {lastSyncResult && isOnline && !hasPendingQueue && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="text-[11px] font-semibold underline text-white/80 hover:text-white"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

