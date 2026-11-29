import { CounterItem, Customer } from '../types/hando';

const DB_NAME = 'hando_offline_db';
const DB_VERSION = 1;

export interface PendingSyncAction {
  id: string;
  ownerId: string;
  type: 'set_item' | 'update_item' | 'set_customer';
  targetId: string;
  data: Record<string, unknown>;
  timestamp: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

export function openIndexedDb(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error('IndexedDB is not supported in this environment'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains('items')) {
        const itemStore = db.createObjectStore('items', { keyPath: 'id' });
        itemStore.createIndex('ownerId', 'ownerId', { unique: false });
      }

      if (!db.objectStoreNames.contains('customers')) {
        const custStore = db.createObjectStore('customers', { keyPath: 'id' });
        custStore.createIndex('ownerId', 'ownerId', { unique: false });
      }

      if (!db.objectStoreNames.contains('sync_queue')) {
        const queueStore = db.createObjectStore('sync_queue', { keyPath: 'id' });
        queueStore.createIndex('ownerId', 'ownerId', { unique: false });
        queueStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

export async function saveItemToIndexedDb(item: CounterItem, ownerId: string): Promise<void> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('items', 'readwrite');
      const store = tx.objectStore('items');
      const request = store.put({ ...item, ownerId, _localUpdatedAt: Date.now() });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] saveItemToIndexedDb failed:', err);
  }
}

export async function saveAllItemsToIndexedDb(items: CounterItem[], ownerId: string): Promise<void> {
  if (items.length === 0) return;
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('items', 'readwrite');
      const store = tx.objectStore('items');

      for (const item of items) {
        store.put({ ...item, ownerId, _localUpdatedAt: Date.now() });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] saveAllItemsToIndexedDb failed:', err);
  }
}

export async function getAllItemsFromIndexedDb(ownerId: string): Promise<CounterItem[]> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve) => {
      const tx = db.transaction('items', 'readonly');
      const store = tx.objectStore('items');
      const index = store.index('ownerId');
      const request = index.getAll(ownerId);

      request.onsuccess = () => {
        const records = (request.result || []) as (CounterItem & { _localUpdatedAt?: number })[];
        // Sort descending by tag number
        records.sort((a, b) => parseInt(b.tagNumber, 10) - parseInt(a.tagNumber, 10));
        resolve(records);
      };
      request.onerror = () => resolve([]);
    });
  } catch (err) {
    console.warn('[IndexedDB] getAllItemsFromIndexedDb failed:', err);
    return [];
  }
}

export async function saveCustomerToIndexedDb(customer: Customer, ownerId: string): Promise<void> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('customers', 'readwrite');
      const store = tx.objectStore('customers');
      const request = store.put({ ...customer, ownerId, _localUpdatedAt: Date.now() });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] saveCustomerToIndexedDb failed:', err);
  }
}

export async function saveAllCustomersToIndexedDb(customers: Customer[], ownerId: string): Promise<void> {
  if (customers.length === 0) return;
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('customers', 'readwrite');
      const store = tx.objectStore('customers');

      for (const cust of customers) {
        store.put({ ...cust, ownerId, _localUpdatedAt: Date.now() });
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] saveAllCustomersToIndexedDb failed:', err);
  }
}

export async function getAllCustomersFromIndexedDb(ownerId: string): Promise<Customer[]> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve) => {
      const tx = db.transaction('customers', 'readonly');
      const store = tx.objectStore('customers');
      const index = store.index('ownerId');
      const request = index.getAll(ownerId);

      request.onsuccess = () => {
        const records = (request.result || []) as Customer[];
        records.sort((a, b) => (a.isNew === b.isNew ? a.name.localeCompare(b.name) : a.isNew ? -1 : 1));
        resolve(records);
      };
      request.onerror = () => resolve([]);
    });
  } catch (err) {
    console.warn('[IndexedDB] getAllCustomersFromIndexedDb failed:', err);
    return [];
  }
}

export async function enqueueOfflineAction(
  action: Omit<PendingSyncAction, 'timestamp'>
): Promise<void> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      const fullAction: PendingSyncAction = {
        ...action,
        timestamp: Date.now(),
      };
      const request = store.put(fullAction);

      request.onsuccess = () => {
        console.log(`[IndexedDB SyncQueue] Enqueued offline action: ${action.type} for ${action.targetId}`);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] enqueueOfflineAction failed:', err);
  }
}

export async function getPendingOfflineActions(ownerId?: string): Promise<PendingSyncAction[]> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve) => {
      const tx = db.transaction('sync_queue', 'readonly');
      const store = tx.objectStore('sync_queue');

      if (ownerId) {
        const index = store.index('ownerId');
        const request = index.getAll(ownerId);
        request.onsuccess = () => {
          const list = (request.result || []) as PendingSyncAction[];
          list.sort((a, b) => a.timestamp - b.timestamp);
          resolve(list);
        };
        request.onerror = () => resolve([]);
      } else {
        const request = store.getAll();
        request.onsuccess = () => {
          const list = (request.result || []) as PendingSyncAction[];
          list.sort((a, b) => a.timestamp - b.timestamp);
          resolve(list);
        };
        request.onerror = () => resolve([]);
      }
    });
  } catch (err) {
    console.warn('[IndexedDB] getPendingOfflineActions failed:', err);
    return [];
  }
}

export async function removePendingOfflineAction(id: string): Promise<void> {
  try {
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] removePendingOfflineAction failed:', err);
  }
}

export async function clearIndexedDbData(ownerId?: string): Promise<void> {
  try {
    const db = await openIndexedDb();
    const stores = ['items', 'customers', 'sync_queue'] as const;
    for (const storeName of stores) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        if (!ownerId) {
          store.clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } else {
          const index = store.index('ownerId');
          const req = index.openCursor(ownerId);
          req.onsuccess = (ev) => {
            const cursor = (ev.target as IDBRequest<IDBCursorWithValue>).result;
            if (cursor) {
              cursor.delete();
              cursor.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        }
      });
    }
  } catch (err) {
    console.warn('[IndexedDB] clearIndexedDbData failed:', err);
  }
}
