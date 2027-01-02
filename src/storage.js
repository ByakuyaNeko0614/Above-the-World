// 世界儲存封裝：主用 localStorage（支援同步 beforeunload），大型存檔或配額不足時備援鏡像至 IndexedDB。
import { WORLDS_KEY, worldKey, LEGACY_WORLDS_KEY, legacyWorldKey } from './save.js';

const IDB_NAME = 'atw_db';
const LEGACY_IDB_NAME = 'bth_db';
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

async function openLegacyDbIfExists() {
  if (typeof indexedDB === 'undefined') return null;
  try {
    if (typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      if (!Array.isArray(dbs) || !dbs.some(d => d?.name === LEGACY_IDB_NAME)) return null;
    }
  } catch {
    // 繼續以下列安全開啟（不建立空白資料庫）
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LEGACY_IDB_NAME, 1);
      let aborted = false;
      req.onupgradeneeded = (e) => {
        if (e.oldVersion === 0) {
          aborted = true;
          try { req.transaction?.abort(); } catch { /* noop */ }
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (aborted || !db.objectStoreNames.contains(IDB_STORE)) {
          try { db.close(); } catch { /* noop */ }
          resolve(null);
          return;
        }
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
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
      tx.onabort = () => resolve(null);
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
      tx.onabort = () => resolve(false);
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
    tx.onabort = () => {};
  } catch {
    // 忽略非同步清除失敗
  }
}

function parseUpdated(raw) {
  if (typeof raw !== 'string') return -1;
  const m = /"updated"\s*:\s*(\d+)/.exec(raw);
  return m ? Number(m[1]) : -1;
}

export function createWorldStorage() {
  let storageOk = true;
  try {
    localStorage.setItem('atw.probe', '1');
    localStorage.removeItem('atw.probe');
  } catch {
    storageOk = false;
  }

  const DELETED_KEY = 'atw.deleted.v1';
  const memCache = new Map();
  const deletedIds = new Set();
  const localWrites = new Set();

  function loadDeletedIds() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DELETED_KEY) : null;
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const id of arr) if (typeof id === 'string' && id) deletedIds.add(id);
      }
    } catch { /* noop */ }
  }
  function saveDeletedIds() {
    if (!storageOk) return;
    try {
      localStorage.setItem(DELETED_KEY, JSON.stringify([...deletedIds].slice(-200)));
    } catch { /* noop */ }
  }
  loadDeletedIds();

  function parseIndexJson(raw) {
    try {
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function safeLsGet(k) {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
    } catch {
      return null;
    }
  }

  function safeLsSet(k, v) {
    if (!storageOk) return false;
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      return false;
    }
  }

  function safeLsRemove(k) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
    } catch {
      // 忽略移除失敗
    }
  }

  // 非破壞性從舊版 bth.* 遷移至 atw.*（依 updated 時間戳合併，絕不覆寫較新資料，失敗亦不刪除舊檔）
  (function migrateLegacyLocalStorage() {
    const bthRaw = safeLsGet(LEGACY_WORLDS_KEY);
    if (!bthRaw) return;
    const bthList = parseIndexJson(bthRaw);
    if (!bthList.length) return;
    const atwRaw = safeLsGet(WORLDS_KEY);
    const atwList = parseIndexJson(atwRaw);

    const byId = new Map();
    for (const item of atwList) {
      if (item && item.id) byId.set(item.id, item);
    }
    let changed = !atwRaw;
    for (const item of bthList) {
      if (!item || !item.id || deletedIds.has(item.id)) continue;
      const prev = byId.get(item.id);
      if (!prev || (item.updated || 0) > (prev.updated || 0)) {
        byId.set(item.id, item);
        changed = true;
        const bthWorld = safeLsGet(legacyWorldKey(item.id));
        if (typeof bthWorld === 'string') {
          const nk = worldKey(item.id);
          memCache.set(nk, bthWorld);
          if (!safeLsSet(nk, bthWorld)) idbPut(nk, bthWorld);
        }
      } else {
        const nk = worldKey(item.id);
        if (!safeLsGet(nk) && !memCache.has(nk)) {
          const bthWorld = safeLsGet(legacyWorldKey(item.id));
          if (typeof bthWorld === 'string') {
            memCache.set(nk, bthWorld);
            if (!safeLsSet(nk, bthWorld)) idbPut(nk, bthWorld);
          }
        }
      }
    }
    if (changed) {
      const merged = [...byId.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));
      memCache.set(WORLDS_KEY, merged);
      const mergedJson = JSON.stringify(merged);
      if (!safeLsSet(WORLDS_KEY, mergedJson)) idbPut(WORLDS_KEY, mergedJson);
    }
  })();

  function readIndex() {
    const raw = safeLsGet(WORLDS_KEY);
    if (raw) {
      const parsed = parseIndexJson(raw).filter(w => w?.id && !deletedIds.has(w.id));
      memCache.set(WORLDS_KEY, parsed);
      return [...parsed];
    }
    if (Array.isArray(memCache.get(WORLDS_KEY))) {
      return memCache.get(WORLDS_KEY).filter(w => w?.id && !deletedIds.has(w.id));
    }
    return [];
  }

  function writeIndex(list) {
    const clean = Array.isArray(list) ? list : [];
    memCache.set(WORLDS_KEY, clean);
    const json = JSON.stringify(clean);
    const lsOk = safeLsSet(WORLDS_KEY, json);
    idbPut(WORLDS_KEY, json);
    return lsOk || typeof indexedDB !== 'undefined';
  }

  async function writeIndexAsync(list) {
    const clean = Array.isArray(list) ? list : [];
    memCache.set(WORLDS_KEY, clean);
    const json = JSON.stringify(clean);
    const lsOk = safeLsSet(WORLDS_KEY, json);
    const idbOk = await idbPut(WORLDS_KEY, json);
    return lsOk || idbOk;
  }

  function getWorld(id) {
    if (deletedIds.has(id)) return null;
    const k = worldKey(id);
    if (memCache.has(k)) return memCache.get(k);
    const atwVal = safeLsGet(k);
    if (typeof atwVal === 'string') return atwVal;
    const legacyVal = safeLsGet(legacyWorldKey(id));
    return typeof legacyVal === 'string' ? legacyVal : null;
  }

  async function getWorldAsync(id) {
    if (deletedIds.has(id)) return null;
    const syncVal = getWorld(id);
    if (syncVal) return syncVal;
    const k = worldKey(id);
    const raw = await idbGet(k);
    if (typeof raw === 'string') {
      memCache.set(k, raw);
      return raw;
    }
    const legacyDb = await openLegacyDbIfExists();
    if (legacyDb) {
      const legRaw = await new Promise((resolve) => {
        try {
          const tx = legacyDb.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(legacyWorldKey(id));
          req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
          req.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      try { legacyDb.close(); } catch { /* noop */ }
      if (typeof legRaw === 'string') {
        memCache.set(k, legRaw);
        idbPut(k, legRaw);
        return legRaw;
      }
    }
    return null;
  }

  function putWorld(id, json) {
    const k = worldKey(id);
    if (deletedIds.delete(id)) saveDeletedIds();
    localWrites.add(id);
    memCache.set(k, json);
    const lsOk = safeLsSet(k, json);
    if (!lsOk) {
      // 清除舊 localStorage 副本，避免重新載入時覆蓋較新的 IDB 存檔
      safeLsRemove(k);
    }
    if (json.length > 131072 || !lsOk) {
      idbPut(k, json);
    }
    return lsOk || typeof indexedDB !== 'undefined';
  }

  async function putWorldAsync(id, json) {
    const k = worldKey(id);
    if (deletedIds.delete(id)) saveDeletedIds();
    localWrites.add(id);
    memCache.set(k, json);
    const lsOk = safeLsSet(k, json);
    if (!lsOk) safeLsRemove(k);
    const idbOk = (json.length > 131072 || !lsOk) ? await idbPut(k, json) : true;
    return lsOk || idbOk;
  }

  function deleteWorld(id) {
    const k = worldKey(id);
    deletedIds.add(id);
    saveDeletedIds();
    localWrites.delete(id);
    memCache.delete(k);
    safeLsRemove(k);
    safeLsRemove(legacyWorldKey(id));
    idbDelete(k);
    const legRaw = safeLsGet(LEGACY_WORLDS_KEY);
    if (legRaw) {
      const filtered = parseIndexJson(legRaw).filter(w => w?.id !== id);
      safeLsSet(LEGACY_WORLDS_KEY, JSON.stringify(filtered));
    }
    if (memCache.has(WORLDS_KEY)) {
      memCache.set(WORLDS_KEY, memCache.get(WORLDS_KEY).filter(w => w?.id !== id));
    }
  }

  function readAllFromDb(db, indexKey, worldPrefix) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.openCursor();
        let indexRaw = null;
        const worlds = new Map();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (cursor.key === indexKey && typeof cursor.value === 'string') {
              indexRaw = cursor.value;
            } else if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
              const id = worldPrefix && cursor.key.startsWith(worldPrefix)
                ? cursor.key.slice(worldPrefix.length)
                : null;
              if (id) worlds.set(id, cursor.value);
              else memCache.set(cursor.key, cursor.value);
            }
            cursor.continue();
          } else {
            resolve({ indexRaw, worlds });
          }
        };
        req.onerror = () => resolve({ indexRaw, worlds });
        tx.onabort = () => resolve({ indexRaw, worlds });
      } catch {
        resolve({ indexRaw: null, worlds: new Map() });
      }
    });
  }

  async function hydrateFromIdb(onHydrated) {
    let count = 0;
    const byId = new Map();
    for (const item of readIndex()) {
      if (item && item.id && !deletedIds.has(item.id)) byId.set(item.id, item);
    }

    const db = await openDb();
    if (db) {
      const { indexRaw, worlds } = await readAllFromDb(db, WORLDS_KEY, 'atw.world.');
      for (const [id, raw] of worlds) {
        if (deletedIds.has(id) || localWrites.has(id)) continue;
        const nk = worldKey(id);
        const existing = memCache.has(nk) ? memCache.get(nk) : safeLsGet(nk);
        const existingTs = parseUpdated(existing);
        const idbTs = parseUpdated(raw);
        if (!existing || idbTs > existingTs) {
          memCache.set(nk, raw);
          count++;
        }
      }
      if (indexRaw) {
        for (const item of parseIndexJson(indexRaw)) {
          if (!item || !item.id || deletedIds.has(item.id)) continue;
          const prev = byId.get(item.id);
          if (!prev || (item.updated || 0) > (prev.updated || 0)) {
            byId.set(item.id, item);
          }
        }
        count++;
      }
    }

    const legacyDb = await openLegacyDbIfExists();
    if (legacyDb) {
      const { indexRaw: legIdxRaw, worlds: legWorlds } = await readAllFromDb(legacyDb, LEGACY_WORLDS_KEY, 'bth.world.');
      try { legacyDb.close(); } catch { /* noop */ }
      if (legIdxRaw) {
        for (const item of parseIndexJson(legIdxRaw)) {
          if (!item || !item.id || deletedIds.has(item.id) || localWrites.has(item.id)) continue;
          const prev = byId.get(item.id);
          if (!prev || (item.updated || 0) > (prev.updated || 0)) {
            byId.set(item.id, item);
            const wRaw = legWorlds.get(item.id);
            if (typeof wRaw === 'string') {
              const nk = worldKey(item.id);
              memCache.set(nk, wRaw);
              idbPut(nk, wRaw);
            }
            count++;
          }
        }
      }
    }

    if (byId.size > 0 && count > 0) {
      const merged = [...byId.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));
      memCache.set(WORLDS_KEY, merged);
      const mergedJson = JSON.stringify(merged);
      safeLsSet(WORLDS_KEY, mergedJson);
      idbPut(WORLDS_KEY, mergedJson);
    }

    if (count > 0 && typeof onHydrated === 'function') onHydrated(count);
    return count;
  }

  return { storageOk, readIndex, writeIndex, writeIndexAsync, getWorld, getWorldAsync, putWorld, putWorldAsync, deleteWorld, hydrateFromIdb };
}
