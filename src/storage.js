// 世界儲存封裝：主用 localStorage（支援同步 beforeunload），大型存檔或配額不足時備援鏡像至 IndexedDB。
import { WORLDS_KEY, worldKey } from './save.js';

const IDB_NAME = 'bth_db';
const IDB_STORE = 'worlds';

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => { dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => { dbPromise = null; resolve(null); };
      req.onblocked = () => { dbPromise = null; resolve(null); };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(key) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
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

  function parseIndexJson(raw) {
    try {
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function readIndex() {
    if (storageOk) {
      try {
        const raw = localStorage.getItem(WORLDS_KEY);
        if (raw) return parseIndexJson(raw);
      } catch {
        // 忽略讀取錯誤並嘗試記憶體快取
      }
    }
    return Array.isArray(memCache.get(WORLDS_KEY)) ? [...memCache.get(WORLDS_KEY)] : [];
  }

  function writeIndex(list) {
    const clean = Array.isArray(list) ? list : [];
    memCache.set(WORLDS_KEY, clean);
    const json = JSON.stringify(clean);
    let lsOk = false;
    if (storageOk) {
      try {
        localStorage.setItem(WORLDS_KEY, json);
        lsOk = true;
      } catch {
        lsOk = false;
      }
    }
    idbPut(WORLDS_KEY, json);
    return lsOk || typeof indexedDB !== 'undefined';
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

  async function getWorldAsync(id) {
    const syncVal = getWorld(id);
    if (syncVal) return syncVal;
    const k = worldKey(id);
    const raw = await idbGet(k);
    if (typeof raw === 'string') memCache.set(k, raw);
    return raw;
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
        let idbIndexRaw = null;
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (cursor.key === WORLDS_KEY && typeof cursor.value === 'string') {
              idbIndexRaw = cursor.value;
            } else if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
              memCache.set(cursor.key, cursor.value);
              count++;
            }
            cursor.continue();
          } else {
            if (idbIndexRaw) {
              const idbList = parseIndexJson(idbIndexRaw);
              const lsList = readIndex();
              const byId = new Map();
              for (const item of lsList) {
                if (item && item.id) byId.set(item.id, item);
              }
              for (const item of idbList) {
                if (!item || !item.id) continue;
                const prev = byId.get(item.id);
                if (!prev || (item.updated || 0) > (prev.updated || 0)) {
                  byId.set(item.id, item);
                }
              }
              const merged = [...byId.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));
              memCache.set(WORLDS_KEY, merged);
              if (storageOk) {
                try {
                  localStorage.setItem(WORLDS_KEY, JSON.stringify(merged));
                } catch { /* ignore */ }
              }
              count++;
            }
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

  return { storageOk, readIndex, writeIndex, getWorld, getWorldAsync, putWorld, deleteWorld, hydrateFromIdb };
}
