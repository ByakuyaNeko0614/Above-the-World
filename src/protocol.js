// 多人連線同步協議、二進位移動封包、Chunk Delta 差異壓縮、房主權威驗證與 SDP 邀請碼編解碼（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, chunkCoord, index } from './constants.js';
import { BLOCKS, blockOf, isSolid } from './blocks.js';
import { DIMENSION_IDS } from './dimensions.js';
import { ANIM_STATES } from './models.js';
import { BODY, CROUCH_BODY, EYE, overlaps } from './physics.js';
import { normalizePlayerSkin, packSkin, unpackSkin } from './skins.js';

export const PROTOCOL_VERSION = 1;
export const MAX_REACH_DIST = 7.0;
export const DEFAULT_AOI_RADIUS = 96;
export const MAGIC_PLAYER_STATE = 0xA7;

export const MSG = Object.freeze({
  HELLO: 'HELLO',
  WELCOME: 'WELCOME',
  PEER_JOIN: 'PEER_JOIN',
  PEER_LEAVE: 'PEER_LEAVE',
  SKIN_UPDATE: 'SKIN_UPDATE',
  CHUNK_REQUEST: 'CHUNK_REQUEST',
  CHUNK_DELTAS: 'CHUNK_DELTAS',
  BLOCK_OP: 'BLOCK_OP',
  BLOCK_REJECT: 'BLOCK_REJECT',
  PLAYER_STATE: 'PLAYER_STATE',
  ENTITY_SYNC: 'ENTITY_SYNC',
  BOSS_SYNC: 'BOSS_SYNC',
  CHAT: 'CHAT',
  WAYPOINT_SHARE: 'WAYPOINT_SHARE',
  PERMISSION: 'PERMISSION',
  KICK: 'KICK',
  WORLD_SYNC: 'WORLD_SYNC',
  PING: 'PING',
  PONG: 'PONG',
  ROOM_CLOSED: 'ROOM_CLOSED',
});

const MODE_LIST = Object.freeze(['creative', 'survival', 'spectator']);
const EXT_ANIMS = Object.freeze([...ANIM_STATES, 'crouch']);

export function normalizePlayerName(raw, fallback = 'Explorer') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t\x00-\x1f]/g, '').trim().slice(0, 20);
  return cleaned || fallback;
}

export function encodePlayerStateBinary(st) {
  const buf = new ArrayBuffer(44);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const modeIdx = Math.max(0, MODE_LIST.indexOf(st?.mode || 'creative'));
  const animIdx = Math.max(0, EXT_ANIMS.indexOf(st?.anim || 'idle'));
  const dimIdx = Math.max(0, DIMENSION_IDS.indexOf(st?.dim || 'overworld'));
  const flags =
    (st?.crouching ? 1 : 0) |
    (st?.flying ? 2 : 0) |
    (st?.gliding ? 4 : 0) |
    ((modeIdx & 3) << 3);

  view.setUint8(0, MAGIC_PLAYER_STATE);
  view.setUint8(1, flags);
  view.setUint8(2, animIdx & 0xff);
  view.setUint8(3, dimIdx & 0xff);
  view.setUint32(4, (Number(st?.slot) || 0) >>> 0, true);
  view.setFloat32(8, Number(st?.x) || 0, true);
  view.setFloat32(12, Number(st?.y) || 0, true);
  view.setFloat32(16, Number(st?.z) || 0, true);
  const clampI16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
  const yawNorm = (((Number(st?.yaw) || 0) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  const pitchClamped = Math.max(-1.6, Math.min(1.6, Number(st?.pitch) || 0));
  view.setInt16(20, clampI16(yawNorm * 4000), true);
  view.setInt16(22, clampI16(pitchClamped * 10000), true);
  view.setInt16(24, clampI16((Number(st?.vx) || 0) * 256), true);
  view.setInt16(26, clampI16((Number(st?.vy) || 0) * 256), true);
  view.setInt16(28, clampI16((Number(st?.vz) || 0) * 256), true);
  view.setUint16(30, Math.max(0, Math.min(65535, Number(st?.heldId) || 0)), true);
  view.setUint8(32, Math.max(0, Math.min(255, Math.round((Number(st?.swing) || 0) * 255))));
  view.setUint8(33, PROTOCOL_VERSION);
  const phaseWrap = (((Number(st?.animPhase) || 0) % 600) + 600) % 600;
  view.setUint16(34, Math.round(phaseWrap * 100), true);
  view.setUint32(36, (Number(st?.t) || 0) >>> 0, true);
  view.setUint32(40, (Number(st?.seq) || 0) >>> 0, true);
  return bytes;
}

export function decodePlayerStateBinary(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : ArrayBuffer.isView(input)
        ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : null;
  if (!bytes || bytes.byteLength < 44 || bytes[0] !== MAGIC_PLAYER_STATE) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = view.getUint8(1);
  const animIdx = view.getUint8(2);
  const dimIdx = view.getUint8(3);
  const x = view.getFloat32(8, true);
  const y = view.getFloat32(12, true);
  const z = view.getFloat32(16, true);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return {
    type: MSG.PLAYER_STATE,
    slot: view.getUint32(4, true),
    crouching: (flags & 1) !== 0,
    flying: (flags & 2) !== 0,
    gliding: (flags & 4) !== 0,
    mode: MODE_LIST[(flags >> 3) & 3] || 'creative',
    anim: EXT_ANIMS[animIdx] || 'idle',
    dim: DIMENSION_IDS[dimIdx] || 'overworld',
    x,
    y,
    z,
    yaw: view.getInt16(20, true) / 4000,
    pitch: view.getInt16(22, true) / 10000,
    vx: view.getInt16(24, true) / 256,
    vy: view.getInt16(26, true) / 256,
    vz: view.getInt16(28, true) / 256,
    heldId: view.getUint16(30, true),
    swing: view.getUint8(32) / 255,
    animPhase: view.getUint16(34, true) / 100,
    t: view.getUint32(36, true),
    seq: view.getUint32(40, true),
  };
}

export function encodeMessage(msg, opts = null) {
  if (opts?.binary && msg && msg.type === MSG.PLAYER_STATE) {
    return encodePlayerStateBinary(msg);
  }
  return JSON.stringify(msg);
}

export function decodeMessage(raw) {
  if (raw instanceof Uint8Array || raw instanceof ArrayBuffer || ArrayBuffer.isView(raw)) {
    return decodePlayerStateBinary(raw);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return raw && typeof raw === 'object' ? raw : null;
}

export function extractChunkDelta(world, dim, cx, cz) {
  const d = DIMENSION_IDS.includes(dim) ? dim : (world?.activeDim || 'overworld');
  const ck = key(cx, cz);
  const { edits, meta } = typeof world?.getChunkEditsInDim === 'function'
    ? world.getChunkEditsInDim(d, cx, cz)
    : (() => {
        const bucket = world?.dimensions?.get?.(d);
        const e = bucket?.edits?.get?.(ck);
        const m = bucket?.metaEdits?.get?.(ck);
        return { edits: e ? [...e.entries()] : [], meta: m ? [...m.entries()] : [] };
      })();

  const blockEntities = [];
  if (world?.blockEntities?.map) {
    const x0 = cx * SIZE, x1 = x0 + SIZE - 1;
    const z0 = cz * SIZE, z1 = z0 + SIZE - 1;
    for (const [bk, ent] of world.blockEntities.map) {
      const colon = bk.indexOf(':');
      if (colon <= 0) continue;
      if (bk.slice(0, colon) !== d) continue;
      const [bx, by, bz] = bk.slice(colon + 1).split(',').map(Number);
      if (bx >= x0 && bx <= x1 && bz >= z0 && bz <= z1) {
        blockEntities.push([bx, by, bz, ent]);
      }
    }
  }

  return {
    dim: d,
    cx: Math.trunc(cx),
    cz: Math.trunc(cz),
    edits,
    meta,
    blockEntities,
  };
}

export function chunkDeltaByteSize(delta) {
  const str = JSON.stringify(delta);
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str).byteLength : str.length;
}

export function applyChunkDelta(world, delta) {
  if (!world || !delta || !DIMENSION_IDS.includes(delta.dim)) return 0;
  if (!Number.isInteger(delta.cx) || !Number.isInteger(delta.cz)) return 0;
  const d = delta.dim;
  const cx = delta.cx, cz = delta.cz;
  const ck = key(cx, cz);
  const bucket = world.getDimensionBucket(d);
  let applied = 0;

  if (Array.isArray(delta.edits)) {
    let eMap = bucket.edits.get(ck);
    if (!eMap && delta.edits.length > 0) {
      eMap = new Map();
      bucket.edits.set(ck, eMap);
    }
    const chunk = bucket.chunks.get(ck);
    for (const pair of delta.edits) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const idx = pair[0], b = pair[1];
      if (!Number.isInteger(idx) || idx < 0 || idx >= SIZE * SIZE * HEIGHT) continue;
      if (!Number.isInteger(b) || b < 0 || b >= BLOCKS.length) continue;
      if (!eMap.has(idx)) world.editCount++;
      eMap.set(idx, b);
      if (chunk) chunk.blocks[idx] = b;
      applied++;
    }
  }

  if (Array.isArray(delta.meta)) {
    let mMap = bucket.metaEdits.get(ck);
    const chunk = bucket.chunks.get(ck);
    for (const pair of delta.meta) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const idx = pair[0], v = pair[1] & 0xff;
      if (!Number.isInteger(idx) || idx < 0 || idx >= SIZE * SIZE * HEIGHT) continue;
      if (v === 0) {
        mMap?.delete(idx);
      } else {
        if (!mMap) {
          mMap = new Map();
          bucket.metaEdits.set(ck, mMap);
        }
        mMap.set(idx, v);
      }
      if (chunk) {
        if (!chunk.meta && v !== 0) chunk.meta = new Uint8Array(SIZE * SIZE * HEIGHT);
        if (chunk.meta) chunk.meta[idx] = v;
      }
      applied++;
    }
  }

  if (Array.isArray(delta.blockEntities) && world.blockEntities) {
    for (const entry of delta.blockEntities) {
      if (!Array.isArray(entry) || entry.length < 4) continue;
      const [bx, by, bz, ent] = entry;
      if (Number.isInteger(bx) && Number.isInteger(by) && Number.isInteger(bz) && ent && typeof ent === 'object') {
        world.blockEntities.set(d, bx, by, bz, ent);
        applied++;
      }
    }
  }

  if (applied > 0) {
    world.changes++;
    world.blockChanges++;
    const chunk = bucket.chunks.get(ck);
    if (chunk) {
      chunk.changeRev = (chunk.changeRev || 0) + 1;
      bucket.dirty.add(ck);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(cx + dx, cz + dz);
        if (bucket.chunks.has(nk)) bucket.dirty.add(nk);
      }
    }
  }
  return applied;
}

export function validateBlockOp(world, op, actor, peers = [], opts = {}) {
  if (!world || !op || typeof op !== 'object') return { ok: false, reason: 'invalid_op' };
  if (!actor) return { ok: false, reason: 'unknown_actor' };
  if (actor.role === 'visitor') return { ok: false, reason: 'visitor_readonly' };
  if (actor.mode === 'spectator') return { ok: false, reason: 'spectator_readonly' };

  const dim = op.dim || actor.dim || 'overworld';
  if (!DIMENSION_IDS.includes(dim)) return { ok: false, reason: 'invalid_dim' };
  const x = op.x, y = op.y, z = op.z, b = op.b;
  const meta = Number.isInteger(op.meta) ? (op.meta & 0xff) : 0;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return { ok: false, reason: 'invalid_coord' };
  if (y <= 0 || y >= HEIGHT) return { ok: false, reason: 'out_of_bounds' };
  if (!Number.isInteger(b) || b < 0 || b >= BLOCKS.length) return { ok: false, reason: 'invalid_block' };

  if (actor.dim && actor.dim !== dim) return { ok: false, reason: 'wrong_dim' };

  const maxReach = Number.isFinite(opts.maxReach) ? opts.maxReach : MAX_REACH_DIST;
  const aPos = actor.pos || actor;
  const ax = Number(aPos.x), ay = Number(aPos.y), az = Number(aPos.z);
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) {
    return { ok: false, reason: 'invalid_actor_pos' };
  }
  const dist = Math.hypot((x + 0.5) - ax, (y + 0.5) - (ay + EYE), (z + 0.5) - az);
  if (dist > maxReach) return { ok: false, reason: 'too_far' };

  const cur = typeof world.getInDim === 'function' ? world.getInDim(dim, x, y, z, B.Air) : world.get(x, y, z, B.Air);
  const curDef = cur > 0 ? blockOf(cur) : null;
  if (curDef && !curDef.breakable && curDef.render !== 'liquid') {
    return { ok: false, reason: 'unbreakable' };
  }
  if (b === B.Air) return { ok: true };
  if (!opts.isHost) {
    const newDef = blockOf(b);
    if (!newDef.breakable && newDef.render !== 'liquid') {
      return { ok: false, reason: 'unbreakable' };
    }
  }

  if (isSolid(b)) {
    const allPlayers = [actor];
    const list = typeof peers?.values === 'function' && !Array.isArray(peers) ? peers.values() : (Array.isArray(peers) ? peers : []);
    for (const p of list) {
      if (p && p !== actor) allPlayers.push(p);
    }
    for (const p of allPlayers) {
      if (!p || p.dead || p.mode === 'spectator') continue;
      if ((p.dim || 'overworld') !== dim) continue;
      const pPos = p.pos || p;
      const bodyH = p.crouching ? CROUCH_BODY : BODY;
      if (overlaps(pPos, x, y, z, b, meta, bodyH)) {
        return { ok: false, reason: 'player_overlap' };
      }
    }
  }

  return { ok: true };
}

export function isInAOI(observer, target, radius = DEFAULT_AOI_RADIUS) {
  if (!observer || !target) return false;
  const oDim = observer.dim || 'overworld';
  const tDim = target.dim || 'overworld';
  if (oDim !== tDim) return false;
  const ox = Number(observer.pos?.x ?? observer.x) || 0;
  const oz = Number(observer.pos?.z ?? observer.z) || 0;
  const tx = Number(target.pos?.x ?? target.x) || 0;
  const tz = Number(target.pos?.z ?? target.z) || 0;
  return Math.hypot(ox - tx, oz - tz) <= radius;
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const pad = (4 - (str.length % 4)) % 4;
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function minifySDP(sdp) {
  if (typeof sdp !== 'string') return '';
  return sdp
    .split(/\r?\n/)
    .filter(line => line && !line.startsWith('a=extmap:') && !line.startsWith('a=msid-semantic:'))
    .join('\r\n') + '\r\n';
}

export function compressSDPCode(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const slim = {
    v: PROTOCOL_VERSION,
    t: payload.type || 'offer',
    s: typeof payload.sdp === 'string' ? minifySDP(payload.sdp) : '',
    r: payload.roomName ? String(payload.roomName).slice(0, 32) : undefined,
    h: payload.hostName ? String(payload.hostName).slice(0, 20) : undefined,
  };
  const json = JSON.stringify(slim);
  const bytes = new TextEncoder().encode(json);
  return `ATW1:${bytesToBase64Url(bytes)}`;
}

export function decompressSDPCode(code) {
  if (typeof code !== 'string') return { ok: false, error: 'invalid_code' };
  const trimmed = code.trim();
  if (!trimmed.startsWith('ATW1:')) return { ok: false, error: 'invalid_prefix' };
  try {
    const bytes = base64UrlToBytes(trimmed.slice(5));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.s !== 'string' || !parsed.s) {
      return { ok: false, error: 'missing_sdp' };
    }
    return {
      ok: true,
      data: {
        v: parsed.v || 1,
        type: parsed.t === 'answer' ? 'answer' : 'offer',
        sdp: parsed.s,
        roomName: parsed.r || '',
        hostName: parsed.h || '',
      },
    };
  } catch {
    return { ok: false, error: 'decode_failed' };
  }
}

export function packProfilePayload(name, skin) {
  return {
    name: normalizePlayerName(name),
    skin: packSkin(normalizePlayerSkin(skin)),
  };
}

export function unpackProfilePayload(raw, fallbackId = 'peer') {
  const name = normalizePlayerName(raw?.name, fallbackId);
  const skin = raw?.skin ? unpackSkin(raw.skin) : normalizePlayerSkin(null);
  return { name, skin };
}
