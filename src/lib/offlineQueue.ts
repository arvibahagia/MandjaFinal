import { useEffect, useState } from 'react';
import { apiFetch } from './api';

export interface OfflineDraftItem {
  id: string;
  type: 'patrol' | 'activity' | 'officer_stage' | 'report_progress';
  endpoint: string;
  method: 'POST' | 'PATCH';
  body: Record<string, unknown>;
  label: string;
  createdAt: string;
  lastError?: string;
}

const DB_NAME = 'simandja_offline_db';
const STORE_NAME = 'drafts';
const LS_FALLBACK_KEY = 'simandja_offline_drafts_v1';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB error'));
  });
}

function readLsFallback(): OfflineDraftItem[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineDraftItem[]) : [];
  } catch {
    return [];
  }
}

function writeLsFallback(items: OfflineDraftItem[]) {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export async function listOfflineDrafts(): Promise<OfflineDraftItem[]> {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as OfflineDraftItem[]) : [];
        items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLsFallback();
  }
}

export async function enqueueOfflineDraft(
  draft: Omit<OfflineDraftItem, 'id' | 'createdAt'>
): Promise<OfflineDraftItem> {
  const item: OfflineDraftItem = {
    ...draft,
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    const current = readLsFallback();
    current.push(item);
    writeLsFallback(current);
  }
  return item;
}

export async function removeOfflineDraft(id: string): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    const filtered = readLsFallback().filter((item) => item.id !== id);
    writeLsFallback(filtered);
  }
}

export async function syncOfflineDrafts(
  token: string | null
): Promise<{ syncedCount: number; failedCount: number; remaining: OfflineDraftItem[] }> {
  if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const remaining = await listOfflineDrafts();
    return { syncedCount: 0, failedCount: 0, remaining };
  }

  const drafts = await listOfflineDrafts();
  let syncedCount = 0;
  let failedCount = 0;

  for (const draft of drafts) {
    try {
      await apiFetch(draft.endpoint, {
        method: draft.method,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: JSON.stringify(draft.body),
      });
      await removeOfflineDraft(draft.id);
      syncedCount += 1;
    } catch (err) {
      failedCount += 1;
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi';
      // Update error info without removing so user can retry or inspect
      try {
        const db = await openIdb();
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put({ ...draft, lastError: msg });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        const all = readLsFallback().map((d) => (d.id === draft.id ? { ...d, lastError: msg } : d));
        writeLsFallback(all);
      }
    }
  }

  const remaining = await listOfflineDrafts();
  return { syncedCount, failedCount, remaining };
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const m = err.message.toLowerCase();
    return (
      m.includes('failed to fetch') ||
      m.includes('networkerror') ||
      m.includes('network request failed') ||
      m.includes('load failed')
    );
  }
  return false;
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
