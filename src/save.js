// 世界存檔序列化與驗證（純邏輯，不碰 DOM 與 localStorage）。
import { normalizeWaypoints } from './waypoints.js';
export const SAVE_FORMAT = 'beyond-the-horizon-save';
export const SAVE_VERSION = 1;
export const WORLDS_KEY = 'bth.worlds.v1';
export const worldKey = (id) => `bth.world.${id}`;

const finite = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

export function serialize(state) {
  const edits = {};
  if (state.world?.edits) {
    for (const [ck, map] of state.world.edits) {
      if (map.size > 0) edits[ck] = [...map.entries()];
    }
  } else if (state.edits && typeof state.edits === 'object') {
    for (const [ck, arr] of Object.entries(state.edits)) {
      if (Array.isArray(arr) && arr.length > 0) edits[ck] = arr;
    }
  }
  const now = Date.now();
  const pos = state.player?.pos ?? state.player ?? { x: 0.5, y: 40, z: 0.5 };
  return JSON.stringify({
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    gen: state.gen ?? 1,
    id: String(state.id),
    name: String(state.name || '未命名世界').slice(0, 60),
    seedText: String(state.seedText ?? ''),
    seed: (state.seed ?? state.world?.seed ?? 0) >>> 0,
    mode: state.mode === 'survival' ? 'survival' : 'creative',
    created: finite(state.created, now),
    updated: finite(state.updated, now),
    player: {
      x: finite(pos.x, 0.5),
      y: finite(pos.y, 40),
      z: finite(pos.z, 0.5),
      yaw: finite(state.player?.yaw, 0),
      pitch: finite(state.player?.pitch, 0),
    },
    time: finite(state.time, 0),
    health: Math.max(0, Math.min(20, finite(state.health, 20))),
    spawn: state.spawn && Number.isFinite(state.spawn.x) && Number.isFinite(state.spawn.y) && Number.isFinite(state.spawn.z)
      ? { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z }
      : null,
    edits,
    hotbar: Array.isArray(state.hotbar) ? state.hotbar.slice(0, 9) : [1, 2, 3, 4, 5, 6, 7],
    inventory: state.inventory ?? null,
    waypoints: normalizeWaypoints(state.waypoints),
  });
}

export function validate(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: '存檔格式無效' };
  if (data.format !== SAVE_FORMAT) return { ok: false, error: '這不是 Beyond the Horizon 存檔' };
  if (data.version !== SAVE_VERSION) return { ok: false, error: `不支援的存檔版本（v${data.version}）` };
  if (typeof data.seed !== 'number' || !Number.isFinite(data.seed)) return { ok: false, error: '存檔缺少有效的世界種子' };
  if (!data.player || typeof data.player !== 'object') return { ok: false, error: '存檔缺少玩家資料' };
  for (const k of ['x', 'y', 'z']) {
    if (typeof data.player[k] !== 'number' || !Number.isFinite(data.player[k])) {
      return { ok: false, error: '存檔玩家座標無效' };
    }
  }
  if (!data.edits || typeof data.edits !== 'object' || Array.isArray(data.edits)) {
    return { ok: false, error: '存檔方塊修改資料無效' };
  }
  for (const [ck, pairs] of Object.entries(data.edits)) {
    if (!/^-?\d+,-?\d+$/.test(ck) || !Array.isArray(pairs)) return { ok: false, error: `存檔區塊鍵無效：${ck}` };
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) || pair[0] < 0 || !Number.isInteger(pair[1]) || pair[1] < 0) {
        return { ok: false, error: '存檔方塊紀錄項目無效' };
      }
    }
  }
  return { ok: true };
}

export function deserialize(json) {
  let data;
  try {
    data = typeof json === 'string' ? JSON.parse(json) : json;
  } catch {
    return { ok: false, error: 'JSON 解析失敗，存檔可能已損毀' };
  }
  const check = validate(data);
  if (!check.ok) return check;
  return {
    ok: true,
    data: {
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      gen: Number.isInteger(data.gen) ? data.gen : 1,
      id: String(data.id || `w_${Date.now().toString(36)}`),
      name: String(data.name || '未命名世界').slice(0, 60),
      seedText: String(data.seedText ?? ''),
      seed: data.seed >>> 0,
      mode: data.mode === 'survival' ? 'survival' : 'creative',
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
      health: Math.max(0, Math.min(20, finite(data.health, 20))),
      spawn: data.spawn && Number.isFinite(data.spawn.x) && Number.isFinite(data.spawn.y) && Number.isFinite(data.spawn.z)
        ? { x: data.spawn.x, y: data.spawn.y, z: data.spawn.z }
        : null,
      edits: data.edits,
      hotbar: Array.isArray(data.hotbar) ? data.hotbar : [1, 2, 3, 4, 5, 6, 7],
      inventory: data.inventory ?? null,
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
