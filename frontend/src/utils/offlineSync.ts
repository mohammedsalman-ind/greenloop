import { useEffect, useState, useCallback } from 'react';
import {
  offlineStorage,
} from './offlineStorage';
import { api, uploadFile } from '@/lib/api';

export type { OfflineSurveyDraft, OfflinePhotoItem } from './offlineStorage';

/**
 * Converts a browser File to a Base64 data URL for offline storage in IndexedDB
 */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Converts a Base64 data URL back to a browser File for server upload
 */
export function dataUrlToFile(dataUrl: string, filename: string, mimeType: string = 'image/jpeg'): File {
  const arr = dataUrl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || mimeType;
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
}

export interface SyncFlushResult {
  syncedSurveysCount: number;
  syncedPhotosCount: number;
  syncedActionsCount: number;
  errors: string[];
}

/**
 * Flushes all pending surveys and actions queued while offline in a basement
 */
export async function flushOfflineSyncQueue(
  addMaterialAction?: (input: any) => Promise<any>
): Promise<SyncFlushResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { syncedSurveysCount: 0, syncedPhotosCount: 0, syncedActionsCount: 0, errors: ['Offline: No network connection available.'] };
  }

  const result: SyncFlushResult = {
    syncedSurveysCount: 0,
    syncedPhotosCount: 0,
    syncedActionsCount: 0,
    errors: [],
  };

  try {
    // 1. Sync offline surveys
    const pendingSurveys = await offlineStorage.getPendingSurveys();
    for (const survey of pendingSurveys) {
      try {
        const evidenceItems = [];

        // Upload photos that were captured offline
        for (const photo of survey.photos || []) {
          try {
            if (photo.dataUrl && photo.dataUrl.startsWith('data:')) {
              const file = dataUrlToFile(photo.dataUrl, photo.name, photo.type);
              const ref = await uploadFile(file);
              evidenceItems.push({
                kind: photo.type.startsWith('image/') ? 'site-photo' : 'survey-sheet',
                label: photo.name,
                ref,
                recordedAt: photo.capturedAt || new Date().toISOString(),
              });
              result.syncedPhotosCount++;
            }
          } catch (photoErr) {
            console.warn('Failed to upload offline photo, continuing with survey:', photoErr);
          }
        }

        // Create the material passport on the server
        const payload = {
          ...survey.surveyData,
          evidence: evidenceItems,
        };

        if (addMaterialAction) {
          await addMaterialAction(payload);
        } else {
          await api('/actions', 'POST', {
            action: 'addMaterialAction',
            args: [payload],
          });
        }

        await offlineStorage.markSurveySynced(survey.id);
        result.syncedSurveysCount++;
      } catch (surveyErr) {
        result.errors.push(`Survey #${survey.id}: ${(surveyErr as Error).message}`);
      }
    }

    // 2. Sync queued mutation actions
    const pendingActions = await offlineStorage.getPendingActions();
    for (const actionItem of pendingActions) {
      try {
        await api('/actions', 'POST', {
          action: actionItem.action,
          args: actionItem.args,
        });
        await offlineStorage.removeAction(actionItem.id);
        result.syncedActionsCount++;
      } catch (actionErr) {
        result.errors.push(`Action ${actionItem.action}: ${(actionErr as Error).message}`);
      }
    }

    // Notify listeners
    if (typeof window !== 'undefined' && (result.syncedSurveysCount > 0 || result.syncedActionsCount > 0)) {
      window.dispatchEvent(new CustomEvent('greenloop:offline-synced', { detail: result }));
    }
  } catch (err) {
    result.errors.push((err as Error).message);
  }

  return result;
}

/**
 * React hook monitoring offline status, basement queue size, and auto-sync triggers
 */
export function useOfflineSyncStatus(addMaterialAction?: (input: any) => Promise<any>) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [pendingSurveysCount, setPendingSurveysCount] = useState<number>(0);
  const [pendingActionsCount, setPendingActionsCount] = useState<number>(0);
  const [totalPendingPhotos, setTotalPendingPhotos] = useState<number>(0);
  const [lastSyncResult, setLastSyncResult] = useState<SyncFlushResult | null>(null);

  const refreshCounts = useCallback(async () => {
    try {
      const telemetry = await offlineStorage.getTelemetry();
      setPendingSurveysCount(telemetry.pendingSurveysCount);
      setPendingActionsCount(telemetry.pendingActionsCount);
      setTotalPendingPhotos(telemetry.totalPendingPhotos);
    } catch {
      // Ignore
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (isSyncing || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    setIsSyncing(true);
    try {
      const res = await flushOfflineSyncQueue(addMaterialAction);
      setLastSyncResult(res);
      await refreshCounts();
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, addMaterialAction, refreshCounts]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      offlineStorage.setOnlineOverride(true);
      void triggerSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
      offlineStorage.setOnlineOverride(false);
      void refreshCounts();
    };

    const handleStorageUpdate = () => {
      void refreshCounts();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('greenloop:offline-storage-updated', handleStorageUpdate);
      window.addEventListener('greenloop:offline-synced', handleStorageUpdate);

      // Periodic check every 10 seconds
      const timer = setInterval(() => {
        void refreshCounts();
      }, 10000);

      void refreshCounts();

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('greenloop:offline-storage-updated', handleStorageUpdate);
        window.removeEventListener('greenloop:offline-synced', handleStorageUpdate);
        clearInterval(timer);
      };
    }
  }, [triggerSync, refreshCounts]);

  return {
    isOnline,
    isSyncing,
    pendingSurveysCount,
    pendingActionsCount,
    totalPendingPhotos,
    hasPendingQueue: pendingSurveysCount > 0 || pendingActionsCount > 0,
    lastSyncResult,
    manualSync: triggerSync,
    refreshCounts,
  };
}
