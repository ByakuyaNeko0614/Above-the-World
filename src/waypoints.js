// 路標（Waypoint）資料正規化、增刪與方位計算（純邏輯，不碰 DOM）。

export const MAX_WAYPOINTS = 32;

export const WAYPOINT_COLORS = Object.freeze(['#e6bd80', '#8ad8ff', '#ff8f8f', '#c8e6a4', '#d8b4ff']);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

let nextSeq = 1;

function validColor(color, index) {
  if (typeof color === 'string') {
    const trimmed = color.trim();
    if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  }
  return WAYPOINT_COLORS[index % WAYPOINT_COLORS.length];
}

function makeUniqueId(preferred, seen) {
  if (typeof preferred === 'string') {
    const trimmed = preferred.trim().slice(0, 64);
    if (trimmed && !seen.has(trimmed)) return trimmed;
  }
  let candidate;
  do {
    candidate = `wp_${Date.now().toString(36)}_${(nextSeq++).toString(36)}`;
  } while (seen.has(candidate));
  return candidate;
}

function normalizeOne(raw, index, seen) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.x !== 'number' || !Number.isFinite(raw.x)) return null;
  if (typeof raw.z !== 'number' || !Number.isFinite(raw.z)) return null;
  const y = typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : 0;
  const id = makeUniqueId(raw.id, seen);
  seen.add(id);
  const nameRaw = typeof raw.name === 'string' ? raw.name.trim() : '';
  const name = nameRaw ? nameRaw.slice(0, 40) : `路標 ${index + 1}`;
  const color = validColor(raw.color, index);
  const wp = { id, name, x: raw.x, y, z: raw.z, color };
  if (typeof raw.dim === 'string' && raw.dim.trim()) wp.dim = raw.dim.trim().slice(0, 32);
  return wp;
}

/**
 * 將任意來源的路標陣列正規化為合法且數量不超過 MAX_WAYPOINTS 的陣列。
 */
export function normalizeWaypoints(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length && out.length < MAX_WAYPOINTS; i++) {
    const wp = normalizeOne(raw[i], out.length, seen);
    if (wp) out.push(wp);
  }
  return out;
}

/**
 * 回傳新增路標後的新陣列（不修改原陣列；已達 MAX_WAYPOINTS 或座標無效時原樣回傳正規化複本）。
 */
export function addWaypoint(list, entry) {
  const base = normalizeWaypoints(list);
  if (base.length >= MAX_WAYPOINTS) return base;
  const seen = new Set(base.map(w => w.id));
  const wp = normalizeOne(entry, base.length, seen);
  if (!wp) return base;
  return [...base, wp];
}

/**
 * 依 id 移除路標並回傳新陣列（不修改原陣列）。
 */
export function removeWaypoint(list, id) {
  if (!Array.isArray(list)) return [];
  return list.filter(w => w && w.id !== id);
}

/**
 * 計算從 (fromX, fromZ) 面朝 yaw（前向為 (-sin(yaw), -cos(yaw))）時，目標路標的水平距離與相對方位角（弧度，0 為正前方，正值為右側，範圍 [-π, π]）。
 */
export function waypointBearing(fromX, fromZ, yaw, wp) {
  if (!wp || !Number.isFinite(fromX) || !Number.isFinite(fromZ) || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) {
    return { dist: 0, relAngle: 0 };
  }
  const dx = wp.x - fromX;
  const dz = wp.z - fromZ;
  const dist = Math.hypot(dx, dz);
  if (dist === 0) return { dist: 0, relAngle: 0 };
  const y = Number.isFinite(yaw) ? yaw : 0;
  const fwd = dx * (-Math.sin(y)) + dz * (-Math.cos(y));
  const rgt = dx * Math.cos(y) + dz * (-Math.sin(y));
  return {
    dist,
    relAngle: Math.atan2(rgt || 0, fwd || 0),
  };
}
