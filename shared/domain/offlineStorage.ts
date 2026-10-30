/**
 * GreenLoop Offline-First Storage & Sync Engine (PWA Basement Reality)
 *
 * Ground Truth Problem:
 * - Demolition contractors and site engineers operate in:
 *   1. 3-level underground basements (DLF CyberCity, Worldmark, Pragati Maidan)
 *   2. Remote industrial bypass trenches
 *   3. Under dense reinforced concrete slabs where Jio & Airtel have ZERO signal
 * - When offline in a basement, 5-second polling turns into an infinite loading spinner.
 * - Material surveys, specifications, and photo evidence are lost if not persisted.
 *
 * The Fix:
 * - Local IndexedDB database (`greenloop_offline_db`) with fallback to memory.
 * - Immediate local caching of full dataset (`dataset_cache`).
 * - Offline survey queue with local photo Base64 / Blob storage (`offline_surveys`).
 * - Mutation action queue (`sync_queue`).
 * - Automatic background synchronization when the engineer walks onto the street into 4G/5G.
 */

export interface OfflinePhotoItem {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  dataUrl: string; // Base64 data URL for offline rendering
  capturedAt: string;
  ref?: string; // Populated once synced to server
}

export interface OfflineSurveyDraft {
  id: string;
  createdAt: string;
  syncedAt?: string;
  status: 'pending_sync' | 'syncing' | 'synced' | 'failed';
  error?: string;
  surveyData: {
    projectId: string;
    projectName?: string;
    projectLocation?: string;
    name: string;
    type: string;
    quantityT: number;
    quantityRangeT: [number, number];
    originalUnit?: string;
    originalQuantity?: number;
    condition: string;
    grade: string;
    confidence: number;
    surveyNotes?: string;
    specifications?: Record<string, string>;
    specificationBadges?: string[];
    reusable?: boolean;
    availableFrom?: string | null;
    pricePerT?: number | null;
    allowNegotiation?: boolean;
    isQuickPublished?: boolean;
    geo?: { lat: number; lng: number };
    listingStatus?: string;
  };
  photos: OfflinePhotoItem[];
}

export interface OfflineSyncQueueItem {
  id: string;
  action: string;
  args: unknown[];
  queuedAt: string;
  retries: number;
  status: 'pending' | 'syncing' | 'completed' | 'failed';
  lastError?: string;
}

export interface OfflineSyncTelemetry {
  isOnline: boolean;
  pendingSurveysCount: number;
  pendingActionsCount: number;
  totalPendingPhotos: number;
  lastSyncTimestamp: string | null;
  hasBasementCachedData: boolean;
}

// In-Memory Fallback Store (for Node.js unit tests or environments without IndexedDB)
class InMemoryOfflineStore {
  datasetCache = new Map<string, { dataset: unknown; cachedAt: string }>();
  surveys = new Map<string, OfflineSurveyDraft>();
  actions = new Map<string, OfflineSyncQueueItem>();
  lastSyncTimestamp: string | null = null;

  async saveDataset(identity: string, dataset: unknown): Promise<void> {
    this.datasetCache.set(identity || 'default', { dataset, cachedAt: new Date().toISOString() });
  }

  async loadDataset(identity: string): Promise<unknown | null> {
    const entry = this.datasetCache.get(identity || 'default');
    return entry ? entry.dataset : null;
  }

  async queueSurvey(survey: OfflineSurveyDraft): Promise<void> {
    this.surveys.set(survey.id, survey);
  }

  async getPendingSurveys(): Promise<OfflineSurveyDraft[]> {
    return Array.from(this.surveys.values()).filter((s) => s.status === 'pending_sync' || s.status === 'failed');
  }

  async markSurveySynced(id: string): Promise<void> {
    const item = this.surveys.get(id);
    if (item) {
      item.status = 'synced';
      item.syncedAt = new Date().toISOString();
      this.lastSyncTimestamp = item.syncedAt;
    }
  }

  async deleteSurvey(id: string): Promise<void> {
    this.surveys.delete(id);
  }

  async queueAction(actionItem: OfflineSyncQueueItem): Promise<void> {
    this.actions.set(actionItem.id, actionItem);
  }

  async getPendingActions(): Promise<OfflineSyncQueueItem[]> {
    return Array.from(this.actions.values()).filter((a) => a.status === 'pending' || a.status === 'failed');
  }

  async removeAction(id: string): Promise<void> {
    this.actions.delete(id);
  }

  async getTelemetry(isOnline: boolean): Promise<OfflineSyncTelemetry> {
    const pendingSurveys = await this.getPendingSurveys();
    const pendingActions = await this.getPendingActions();
    const totalPendingPhotos = pendingSurveys.reduce((sum, s) => sum + (s.photos?.length || 0), 0);

    return {
      isOnline,
      pendingSurveysCount: pendingSurveys.length,
      pendingActionsCount: pendingActions.length,
      totalPendingPhotos,
      lastSyncTimestamp: this.lastSyncTimestamp,
      hasBasementCachedData: this.datasetCache.size > 0,
    };
  }
}

// Global in-memory singleton
const memoryStore = new InMemoryOfflineStore();

const DB_NAME = 'greenloop_offline_db';
const DB_VERSION = 1;

/**
 * Opens or initializes the native IndexedDB database
 */
function openIndexedDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('dataset_cache')) {
          db.createObjectStore('dataset_cache', { keyPath: 'identity' });
        }
        if (!db.objectStoreNames.contains('offline_surveys')) {
          db.createObjectStore('offline_surveys', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * GreenLoop Offline-First Storage Engine
 */
export class GreenLoopOfflineStorage {
  private static instance: GreenLoopOfflineStorage;
  private isOnlineStatus: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;

  private constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnlineStatus = true;
      });
      window.addEventListener('offline', () => {
        this.isOnlineStatus = false;
      });
    }
  }

  public static getInstance(): GreenLoopOfflineStorage {
    if (!GreenLoopOfflineStorage.instance) {
      GreenLoopOfflineStorage.instance = new GreenLoopOfflineStorage();
    }
    return GreenLoopOfflineStorage.instance;
  }

  public isOnline(): boolean {
    if (typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return this.isOnlineStatus;
  }

  public setOnlineOverride(online: boolean): void {
    this.isOnlineStatus = online;
  }

  /**
   * Persists the active dataset to local storage
   */
  public async saveCachedDataset(dataset: unknown, identity: string = 'default'): Promise<void> {
    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.saveDataset(identity, dataset);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('dataset_cache', 'readwrite');
        const store = tx.objectStore('dataset_cache');
        store.put({
          identity,
          dataset,
          cachedAt: new Date().toISOString(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Loads the cached dataset from local storage (instant render in basements)
   */
  public async loadCachedDataset<T = unknown>(identity: string = 'default'): Promise<T | null> {
    const db = await openIndexedDB();
    if (!db) {
      return (await memoryStore.loadDataset(identity)) as T | null;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('dataset_cache', 'readonly');
        const store = tx.objectStore('dataset_cache');
        const req = store.get(identity);
        req.onsuccess = () => {
          if (req.result && req.result.dataset) {
            resolve(req.result.dataset as T);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * Queues an offline survey created in an underground basement
   */
  public async queueOfflineSurvey(survey: Omit<OfflineSurveyDraft, 'id' | 'createdAt' | 'status'> & { id?: string }): Promise<OfflineSurveyDraft> {
    const draft: OfflineSurveyDraft = {
      id: survey.id || `offline-survey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      status: 'pending_sync',
      surveyData: survey.surveyData,
      photos: survey.photos || [],
    };

    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.queueSurvey(draft);
      return draft;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('offline_surveys', 'readwrite');
        const store = tx.objectStore('offline_surveys');
        store.put(draft);
        tx.oncomplete = () => resolve(draft);
        tx.onerror = () => resolve(draft);
      } catch {
        resolve(draft);
      }
    });
  }

  /**
   * Retrieves all surveys pending synchronization
   */
  public async getPendingSurveys(): Promise<OfflineSurveyDraft[]> {
    const db = await openIndexedDB();
    if (!db) {
      return memoryStore.getPendingSurveys();
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('offline_surveys', 'readonly');
        const store = tx.objectStore('offline_surveys');
        const req = store.getAll();
        req.onsuccess = () => {
          const all: OfflineSurveyDraft[] = req.result || [];
          resolve(all.filter((s) => s.status === 'pending_sync' || s.status === 'failed'));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  /**
   * Marks a survey as synced
   */
  public async markSurveySynced(id: string): Promise<void> {
    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.markSurveySynced(id);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('offline_surveys', 'readwrite');
        const store = tx.objectStore('offline_surveys');
        const req = store.get(id);
        req.onsuccess = () => {
          if (req.result) {
            const updated = { ...req.result, status: 'synced', syncedAt: new Date().toISOString() };
            store.put(updated);
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Deletes a synced survey from offline storage
   */
  public async deleteSurvey(id: string): Promise<void> {
    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.deleteSurvey(id);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('offline_surveys', 'readwrite');
        const store = tx.objectStore('offline_surveys');
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Queues an offline mutation action
   */
  public async queueAction(action: string, args: unknown[]): Promise<OfflineSyncQueueItem> {
    const item: OfflineSyncQueueItem = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      args,
      queuedAt: new Date().toISOString(),
      retries: 0,
      status: 'pending',
    };

    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.queueAction(item);
      return item;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('sync_queue', 'readwrite');
        const store = tx.objectStore('sync_queue');
        store.put(item);
        tx.oncomplete = () => resolve(item);
        tx.onerror = () => resolve(item);
      } catch {
        resolve(item);
      }
    });
  }

  /**
   * Retrieves all pending mutation actions
   */
  public async getPendingActions(): Promise<OfflineSyncQueueItem[]> {
    const db = await openIndexedDB();
    if (!db) {
      return memoryStore.getPendingActions();
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('sync_queue', 'readonly');
        const store = tx.objectStore('sync_queue');
        const req = store.getAll();
        req.onsuccess = () => {
          const all: OfflineSyncQueueItem[] = req.result || [];
          resolve(all.filter((a) => a.status === 'pending' || a.status === 'failed'));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  /**
   * Removes an action after successful sync
   */
  public async removeAction(id: string): Promise<void> {
    const db = await openIndexedDB();
    if (!db) {
      await memoryStore.removeAction(id);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction('sync_queue', 'readwrite');
        const store = tx.objectStore('sync_queue');
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Retrieves live offline telemetry
   */
  public async getTelemetry(): Promise<OfflineSyncTelemetry> {
    const isOnline = this.isOnline();
    const db = await openIndexedDB();
    if (!db) {
      return memoryStore.getTelemetry(isOnline);
    }

    const pendingSurveys = await this.getPendingSurveys();
    const pendingActions = await this.getPendingActions();
    const totalPendingPhotos = pendingSurveys.reduce((sum, s) => sum + (s.photos?.length || 0), 0);

    return {
      isOnline,
      pendingSurveysCount: pendingSurveys.length,
      pendingActionsCount: pendingActions.length,
      totalPendingPhotos,
      lastSyncTimestamp: null,
      hasBasementCachedData: true,
    };
  }
}

export const offlineStorage = GreenLoopOfflineStorage.getInstance();

