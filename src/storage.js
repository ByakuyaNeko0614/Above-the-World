// 世界儲存封裝：主用 localStorage（支援同步 beforeunload），大型存檔或配額不足時備援鏡像至 IndexedDB。
import { WORLDS_KEY, worldKey } from './save.js';

const IDB_NAME = 'bth_db';
const IDB_STORE = 'worlds';

function openDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key, val) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(key) {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
  } catch {
    // 忽略非同步清除失敗
  }
}

export function createWorldStorage() {
  let storageOk = true;
  try {
    localStorage.setItem('bth.probe', '1');
    localStorage.removeItem('bth.probe');
  } catch {
    storageOk = false;
  }

  const memCache = new Map();

  function readIndex() {
    if (!storageOk) return [];
    try {
      const raw = localStorage.getItem(WORLDS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function writeIndex(list) {
    if (!storageOk) return false;
    try {
      localStorage.setItem(WORLDS_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  function getWorld(id) {
    const k = worldKey(id);
    if (memCache.has(k)) return memCache.get(k);
    if (!storageOk) return null;
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  }

  function putWorld(id, json) {
    const k = worldKey(id);
    memCache.set(k, json);
    let lsOk = false;
    if (storageOk) {
      try {
        localStorage.setItem(k, json);
        lsOk = true;
      } catch {
        lsOk = false;
      }
    }
    if (json.length > 131072 || !lsOk) {
      idbPut(k, json);
    }
    return lsOk || typeof indexedDB !== 'undefined';
  }

  function deleteWorld(id) {
    const k = worldKey(id);
    memCache.delete(k);
    if (storageOk) {
      try {
        localStorage.removeItem(k);
      } catch {
        // 忽略移除失敗
      }
    }
    idbDelete(k);
  }

  async function hydrateFromIdb(onHydrated) {
    const db = await openDb();
    if (!db) return 0;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.openCursor();
        let count = 0;
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
              memCache.set(cursor.key, cursor.value);
              count++;
            }
            cursor.continue();
          } else {
            if (count > 0 && typeof onHydrated === 'function') onHydrated(count);
            resolve(count);
          }
        };
        req.onerror = () => resolve(count);
      } catch {
        resolve(0);
      }
    });
  }

  return { storageOk, readIndex, writeIndex, getWorld, putWorld, deleteWorld, hydrateFromIdb };
}
