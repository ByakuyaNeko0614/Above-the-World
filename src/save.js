// 世界存檔序列化、驗證與 v1 → v2 無損遷移（純邏輯，不碰 DOM 與儲存 API）。
import { DEFAULT_DIM } from './constants.js';
import { BlockEntityStore } from './blockEntities.js';
import { normalizeWaypoints } from './waypoints.js';

export const SAVE_FORMAT = 'above-the-world-save';
export const LEGACY_SAVE_FORMAT = 'beyond-the-horizon-save';
export const SAVE_VERSION = 2;
export const WORLDS_KEY = 'atw.worlds.v1';
export const worldKey = (id) => `atw.world.${id}`;
export const LEGACY_WORLDS_KEY = 'bth.worlds.v1';
export const legacyWorldKey = (id) => `bth.world.${id}`;

const finite = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

function serializeEditMap(mapObj) {
  const out = {};
  if (mapObj instanceof Map) {
    for (const [ck, m] of mapObj) {
      if (m.size > 0) out[ck] = [...m.entries()];
    }
  } else if (mapObj && typeof mapObj === 'object' && !Array.isArray(mapObj)) {
    for (const [ck, arr] of Object.entries(mapObj)) {
      if (Array.isArray(arr) && arr.length > 0) out[ck] = arr;
    }
  }
  return out;
}

function validatePairsMap(obj, label) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: `存檔${label}無效` };
  }
  for (const [ck, pairs] of Object.entries(obj)) {
    if (!/^-?\d+,-?\d+$/.test(ck) || !Array.isArray(pairs)) {
      return { ok: false, error: `存檔區塊鍵無效：${ck}` };
    }
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) || pair[0] < 0 || !Number.isInteger(pair[1]) || pair[1] < 0) {
        return { ok: false, error: '存檔方塊紀錄項目無效' };
      }
    }
  }
  return { ok: true };
}

export function serialize(state) {
  const activeDim = typeof state.activeDim === 'string' && state.activeDim.trim()
    ? state.activeDim.trim()
    : (state.world?.activeDim || DEFAULT_DIM);

  const dimensions = {};
  if (state.world?.dimensions instanceof Map) {
    for (const [dimId, bucket] of state.world.dimensions) {
      const edits = serializeEditMap(bucket.edits);
      const metaEdits = serializeEditMap(bucket.metaEdits);
      if (Object.keys(edits).length > 0 || Object.keys(metaEdits).length > 0 || dimId === activeDim) {
        dimensions[dimId] = { edits, metaEdits };
      }
    }
  } else if (state.dimensions && typeof state.dimensions === 'object') {
    for (const [dimId, dimData] of Object.entries(state.dimensions)) {
      if (!dimData || typeof dimData !== 'object') continue;
      dimensions[dimId] = {
        edits: serializeEditMap(dimData.edits),
        metaEdits: serializeEditMap(dimData.metaEdits),
      };
    }
  }

  if (!dimensions[activeDim]) {
    dimensions[activeDim] = {
      edits: serializeEditMap(state.world?.edits ?? state.edits),
      metaEdits: serializeEditMap(state.world?.metaEdits ?? state.metaEdits),
    };
  }

  const blockEntities = state.world?.blockEntities?.toJSON?.()
    ?? BlockEntityStore.fromJSON(state.blockEntities).toJSON();

  let chunkEntities = {};
  if (typeof state.world?.exportChunkEntities === 'function') {
    chunkEntities = state.world.exportChunkEntities();
  } else if (state.chunkEntities && typeof state.chunkEntities === 'object' && !Array.isArray(state.chunkEntities)) {
    for (const [k, list] of Object.entries(state.chunkEntities)) {
      if (Array.isArray(list) && list.length > 0) chunkEntities[k] = list.slice(0, 8);
    }
  }

  const now = Date.now();
  const pos = state.player?.pos ?? state.player ?? { x: 0.5, y: 90, z: 0.5 };
  return JSON.stringify({
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    gen: state.gen ?? 3,
    activeDim,
    id: String(state.id),
    name: String(state.name || '未命名世界').slice(0, 60),
    seedText: String(state.seedText ?? ''),
    seed: (state.seed ?? state.world?.seed ?? 0) >>> 0,
    mode: state.mode === 'survival' ? 'survival' : state.mode === 'spectator' ? 'spectator' : 'creative',
    created: finite(state.created, now),
    updated: finite(state.updated, now),
    player: {
      x: finite(pos.x, 0.5),
      y: finite(pos.y, 90),
      z: finite(pos.z, 0.5),
      yaw: finite(state.player?.yaw, 0),
      pitch: finite(state.player?.pitch, 0),
    },
    time: finite(state.time, 0),
    dayCount: Math.max(0, Math.floor(finite(state.dayCount, 0))),
    health: Math.max(0, Math.min(20, finite(state.health, 20))),
    hunger: Math.max(0, Math.min(20, finite(state.hunger, 20))),
    temperature: Math.max(0, Math.min(100, finite(state.temperature, 50))),
    worldDifficulty: (state.worldDifficulty === 'peaceful' || state.worldDifficulty === 'hardcore') ? state.worldDifficulty : 'normal',
    survivalDifficulty: state.survivalDifficulty === 'full' ? 'full' : 'classic',
    spawn: state.spawn && Number.isFinite(state.spawn.x) && Number.isFinite(state.spawn.y) && Number.isFinite(state.spawn.z)
      ? (typeof state.spawn.dim === 'string' && state.spawn.dim.trim()
          ? { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z, dim: state.spawn.dim.trim() }
          : { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z })
      : null,
    dimensions,
    blockEntities,
    chunkEntities,
    hotbar: Array.isArray(state.hotbar) ? state.hotbar.slice(0, 9) : [1, 2, 3, 4, 5, 6, 7],
    inventory: state.inventory ?? null,
    equipment: state.equipment ?? null,
    discoveredRecipes: state.discoveredRecipes ? [...state.discoveredRecipes] : [],
    defeatedBosses: state.defeatedBosses ? [...state.defeatedBosses] : [],
    astralWings: Boolean(state.astralWings),
    waypoints: normalizeWaypoints(state.waypoints),
  });
}

export function validate(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: '存檔格式無效' };
  if (data.format !== SAVE_FORMAT && data.format !== LEGACY_SAVE_FORMAT) return { ok: false, error: '這不是 Above the World 存檔' };
  if (data.version !== 1 && data.version !== SAVE_VERSION) return { ok: false, error: `不支援的存檔版本（v${data.version}）` };
  if (typeof data.seed !== 'number' || !Number.isFinite(data.seed)) return { ok: false, error: '存檔缺少有效的世界種子' };
  if (!data.player || typeof data.player !== 'object') return { ok: false, error: '存檔缺少玩家資料' };
  for (const k of ['x', 'y', 'z']) {
    if (typeof data.player[k] !== 'number' || !Number.isFinite(data.player[k])) {
      return { ok: false, error: '存檔玩家座標無效' };
    }
  }
  const editsCheck = validatePairsMap(data.edits ?? (data.dimensions ? {} : null), '方塊修改資料');
  if (!editsCheck.ok) return editsCheck;

  if (data.dimensions !== undefined) {
    if (!data.dimensions || typeof data.dimensions !== 'object' || Array.isArray(data.dimensions)) {
      return { ok: false, error: '存檔多維度資料無效' };
    }
    for (const [dimId, dimObj] of Object.entries(data.dimensions)) {
      if (!/^[a-z0-9_]+$/.test(dimId) || !dimObj || typeof dimObj !== 'object' || Array.isArray(dimObj)) {
        return { ok: false, error: `存檔維度鍵無效：${dimId}` };
      }
      if (dimObj.edits !== undefined) {
        const c = validatePairsMap(dimObj.edits, `維度 ${dimId} 方塊修改`);
        if (!c.ok) return c;
      }
      if (dimObj.metaEdits !== undefined) {
        const m = validatePairsMap(dimObj.metaEdits, `維度 ${dimId} 詮釋資料`);
        if (!m.ok) return m;
      }
    }
  }
  return { ok: true };
}

export function migrateSave(data) {
  if (!data || typeof data !== 'object') return data;
  if (data.version === SAVE_VERSION && data.dimensions) return data;
  const activeDim = typeof data.activeDim === 'string' && data.activeDim.trim() ? data.activeDim.trim() : DEFAULT_DIM;
  const rawEdits = serializeEditMap(data.edits);
  const dimensions = data.dimensions && typeof data.dimensions === 'object'
    ? data.dimensions
    : { [DEFAULT_DIM]: { edits: rawEdits, metaEdits: {} } };
  const waypoints = normalizeWaypoints(data.waypoints).map(wp => (wp.dim ? wp : { ...wp, dim: DEFAULT_DIM }));
  return {
    ...data,
    version: SAVE_VERSION,
    activeDim,
    edits: dimensions[activeDim]?.edits ?? rawEdits,
    dimensions,
    blockEntities: BlockEntityStore.fromJSON(data.blockEntities).toJSON(),
    waypoints,
  };
}

export function deserialize(json) {
  let raw;
  try {
    raw = typeof json === 'string' ? JSON.parse(json) : json;
  } catch {
    return { ok: false, error: 'JSON 解析失敗，存檔可能已損毀' };
  }
  const check = validate(raw);
  if (!check.ok) return check;
  const wasV1 = raw.version === 1;
  const data = wasV1 ? migrateSave(raw) : raw;
  const activeDim = typeof data.activeDim === 'string' && data.activeDim.trim() ? data.activeDim.trim() : DEFAULT_DIM;
  const dimensions = {};
  if (data.dimensions && typeof data.dimensions === 'object') {
    for (const [dimId, dimObj] of Object.entries(data.dimensions)) {
      dimensions[dimId] = {
        edits: serializeEditMap(dimObj?.edits),
        metaEdits: serializeEditMap(dimObj?.metaEdits),
      };
    }
  }
  if (!dimensions[activeDim]) {
    dimensions[activeDim] = { edits: serializeEditMap(data.edits), metaEdits: {} };
  }

  return {
    ok: true,
    data: {
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      gen: Number.isInteger(data.gen) ? data.gen : 1,
      activeDim,
      id: String(data.id || `w_${Date.now().toString(36)}`),
      name: String(data.name || '未命名世界').slice(0, 60),
      seedText: String(data.seedText ?? ''),
      seed: data.seed >>> 0,
      mode: data.mode === 'survival' ? 'survival' : data.mode === 'spectator' ? 'spectator' : 'creative',
      created: finite(data.created, Date.now()),
      updated: finite(data.updated, Date.now()),
      player: {
        x: data.player.x,
        y: data.player.y,
        z: data.player.z,
        yaw: finite(data.player.yaw, 0),
        pitch: Math.max(-1.53, Math.min(1.53, finite(data.player.pitch, 0))),
      },
      time: finite(data.time, 0),
      dayCount: Math.max(0, Math.floor(finite(data.dayCount, 0))),
      health: Math.max(0, Math.min(20, finite(data.health, 20))),
      hunger: Math.max(0, Math.min(20, finite(data.hunger, 20))),
      temperature: Math.max(0, Math.min(100, finite(data.temperature, 50))),
      worldDifficulty: (data.worldDifficulty === 'peaceful' || data.worldDifficulty === 'hardcore') ? data.worldDifficulty : 'normal',
      survivalDifficulty: data.survivalDifficulty === 'full' ? 'full' : 'classic',
      spawn: data.spawn && Number.isFinite(data.spawn.x) && Number.isFinite(data.spawn.y) && Number.isFinite(data.spawn.z)
        ? (typeof data.spawn.dim === 'string' && data.spawn.dim.trim()
            ? { x: data.spawn.x, y: data.spawn.y, z: data.spawn.z, dim: data.spawn.dim.trim() }
            : { x: data.spawn.x, y: data.spawn.y, z: data.spawn.z })
        : null,
      edits: dimensions[activeDim]?.edits ?? serializeEditMap(data.edits),
      dimensions,
      blockEntities: BlockEntityStore.fromJSON(data.blockEntities).toJSON(),
      chunkEntities: (() => {
        const out = {};
        if (data.chunkEntities && typeof data.chunkEntities === 'object' && !Array.isArray(data.chunkEntities)) {
          for (const [k, list] of Object.entries(data.chunkEntities)) {
            if (Array.isArray(list) && list.length > 0) out[k] = list.slice(0, 8);
          }
        }
        return out;
      })(),
      hotbar: Array.isArray(data.hotbar) ? data.hotbar : [1, 2, 3, 4, 5, 6, 7],
      inventory: data.inventory ?? null,
      equipment: data.equipment && typeof data.equipment === 'object' ? data.equipment : null,
      discoveredRecipes: Array.isArray(data.discoveredRecipes) ? data.discoveredRecipes.filter(x => typeof x === 'string') : [],
      defeatedBosses: Array.isArray(data.defeatedBosses) ? data.defeatedBosses.filter(x => typeof x === 'string') : [],
      astralWings: Boolean(data.astralWings),
      waypoints: normalizeWaypoints(data.waypoints),
    },
  };
}

export function summaryOf(data) {
  return {
    id: data.id,
    name: data.name,
    seedText: data.seedText,
    updated: data.updated,
    mode: data.mode,
  };
}
