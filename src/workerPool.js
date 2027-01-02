// Web Worker 執行緒池、視錐串流調度與單一共享 Blob URL 生命週期管理。
import { key, chunkCoord } from './constants.js';
import { computeChunkLight } from './lighting.js';
import { meshChunk } from './mesh.js';

function spawnWorkers(count) {
  const pool = [];
  let blobUrl = null;
  if (typeof window !== 'undefined' && typeof window.__ATW_WORKER_SRC__ === 'string') {
    blobUrl = URL.createObjectURL(new Blob([window.__ATW_WORKER_SRC__], { type: 'text/javascript' }));
  }
  for (let i = 0; i < count; i++) {
    try {
      const w = blobUrl
        ? new Worker(blobUrl)
        : new Worker('worker.js', { type: 'module' });
      pool.push({ w, busy: 0 });
    } catch {
      if (blobUrl && i === 0) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
      break;
    }
  }
  return { pool, blobUrl };
}

export function createWorkerPool(state, renderer, callbacks = {}) {
  const desiredPool = Math.max(1, Math.min(3, ((typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 2) || 2) - 1));
  const { pool: workerPool, blobUrl: workerBlobUrl } = spawnWorkers(desiredPool);
  const inFlightWorker = new Map();
  const pendingUploads = [];
  const pendingUploadKeys = new Set();
  const borderStale = new Set();
  const inFlightDirty = new Set();
  let targetSet = new Set();
  let disposed = false;

  if (workerBlobUrl && typeof window !== 'undefined' && typeof window.__ATW_WORKER_SRC__ === 'string') {
    try { delete window.__ATW_WORKER_SRC__; } catch { /* noop */ }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const slot of workerPool) {
      try { slot.w.terminate(); } catch { /* noop */ }
    }
    if (workerBlobUrl) {
      try { URL.revokeObjectURL(workerBlobUrl); } catch { /* noop */ }
    }
  }

  if (typeof addEventListener === 'function') {
    addEventListener('beforeunload', dispose);
  }

  function broadcast(msg) {
    if (msg && (msg.type === 'edit' || msg.type === 'meta') && typeof msg.x === 'number' && typeof msg.z === 'number') {
      const cx = chunkCoord(msg.x), cz = chunkCoord(msg.z);
      const lx = msg.x - cx * 16, lz = msg.z - cz * 16;
      const dxList = lx === 0 ? [-1, 0] : lx === 15 ? [0, 1] : [0];
      const dzList = lz === 0 ? [-1, 0] : lz === 15 ? [0, 1] : [0];
      for (const dx of dxList) {
        for (const dz of dzList) {
          const nk = key(cx + dx, cz + dz);
          if (state.inFlight.has(nk) || pendingUploadKeys.has(nk)) inFlightDirty.add(nk);
        }
      }
    }
    for (const slot of workerPool) slot.w.postMessage(msg);
  }

  function ensureNeighborLights(c) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nb = state.world.chunks.get(key(c.cx + dx, c.cz + dz));
        if (nb && !nb.light) computeChunkLight(state.world, nb);
      }
    }
    if (!c.light) computeChunkLight(state.world, c);
  }

  for (const slot of workerPool) {
    slot.w.onmessage = (e) => {
      const m = e.data;
      if (!m || m.type !== 'built') return;
      if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) return;
      slot.busy = Math.max(0, slot.busy - 1);
      const k = key(m.cx, m.cz);
      state.inFlight.delete(k);
      inFlightWorker.delete(k);
      if (!targetSet.has(k)) return;
      if (!pendingUploadKeys.has(k)) {
        pendingUploadKeys.add(k);
        pendingUploads.push({ k, m });
      }
    };
    slot.w.onerror = () => {
      const idx = workerPool.indexOf(slot);
      if (idx >= 0) workerPool.splice(idx, 1);
      try { slot.w.terminate(); } catch { /* noop */ }
      for (const [ck, owner] of inFlightWorker) {
        if (owner === slot) {
          inFlightWorker.delete(ck);
          state.inFlight.delete(ck);
        }
      }
      if (workerPool.length === 0) {
        pendingUploads.length = 0;
        pendingUploadKeys.clear();
        inFlightDirty.clear();
        borderStale.clear();
      }
    };
  }

  function syncReset() {
    state.worldGenId++;
    state.inFlight.clear();
    state.streamed.clear();
    inFlightWorker.clear();
    pendingUploads.length = 0;
    pendingUploadKeys.clear();
    borderStale.clear();
    inFlightDirty.clear();
    targetSet = new Set();
    callbacks.onResetCache?.();
    for (const slot of workerPool) slot.busy = 0;
    if (!workerPool.length) return;
    state.world.dirty.clear();
    const dimensions = {};
    for (const [dimId, bucket] of state.world.dimensions) {
      const edits = {};
      for (const [ck, m] of bucket.edits) if (m.size > 0) edits[ck] = [...m.entries()];
      const metaEdits = {};
      for (const [ck, m] of bucket.metaEdits) if (m.size > 0) metaEdits[ck] = [...m.entries()];
      dimensions[dimId] = { edits, metaEdits };
    }
    broadcast({
      type: 'reset',
      seed: state.world.seed,
      activeDim: state.world.activeDim,
      dimensions,
    });
  }

  function updateTargets(radius = callbacks.getRadius?.() ?? 4) {
    const cx = chunkCoord(state.player.pos.x), cz = chunkCoord(state.player.pos.z);
    const k = `${state.world.activeDim}:${cx},${cz},${radius}`;
    if (k === state.targetKey) return;
    state.targetKey = k;
    state.ready = false;
    state.targets = state.world.target(state.player.pos.x, state.player.pos.z, radius);
    targetSet = new Set(state.targets.map(tg => key(tg.cx, tg.cz)));
    for (let i = pendingUploads.length - 1; i >= 0; i--) {
      const pk = pendingUploads[i].k;
      if (!targetSet.has(pk)) {
        pendingUploads.splice(i, 1);
        pendingUploadKeys.delete(pk);
      }
    }
    for (const bk of borderStale) {
      if (!targetSet.has(bk)) borderStale.delete(bk);
    }
    for (const ik of inFlightDirty) {
      if (!targetSet.has(ik)) inFlightDirty.delete(ik);
    }
    for (const [ck, c] of state.world.chunks) {
      if (!targetSet.has(ck)) {
        callbacks.onChunkUnload?.(c.cx, c.cz);
        renderer.remove(ck);
        state.world.unload(c.cx, c.cz, { markNeighbors: false });
        state.inFlight.delete(ck);
        state.streamed.delete(ck);
        inFlightWorker.delete(ck);
        pendingUploadKeys.delete(ck);
        borderStale.delete(ck);
        inFlightDirty.delete(ck);
        broadcast({ type: 'unload', dim: state.world.activeDim, cx: c.cx, cz: c.cz });
      }
    }
  }

  function pickNextBuildTarget() {
    const pcx = chunkCoord(state.player.pos.x), pcz = chunkCoord(state.player.pos.z);
    const d = state.player.direction();
    const fl = Math.hypot(d.x, d.z) || 1;
    const fx = d.x / fl, fz = d.z / fl;
    let best = null, bestScore = Infinity;
    for (const a of state.targets) {
      const ak = key(a.cx, a.cz);
      if (state.streamed.has(ak) || state.inFlight.has(ak) || pendingUploadKeys.has(ak)) continue;
      const dx = a.cx - pcx, dz = a.cz - pcz;
      const dist = Math.hypot(dx, dz) || 1;
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      const score = a.d - dot * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  function hasPendingWork() {
    if (state.ready && pendingUploads.length === 0 && state.world.dirty.size === 0 && state.inFlight.size === 0) {
      return false;
    }
    return !state.ready ||
      pendingUploads.length > 0 ||
      state.world.dirty.size > 0 ||
      (workerPool.length > 0 &&
        state.inFlight.size < workerPool.length * 2 &&
        state.targets.some(a => {
          const ak = key(a.cx, a.cz);
          return !state.streamed.has(ak) && !state.inFlight.has(ak) && !pendingUploadKeys.has(ak);
        }));
  }

  function scheduleChunkJob() {
    const t0 = performance.now();
    let didWork = false;
    if (workerPool.length > 0) {
      const maxUploads = !state.ready ? 4 : 2;
      for (let u = 0; u < maxUploads && pendingUploads.length > 0; u++) {
        const job = pendingUploads.shift();
        pendingUploadKeys.delete(job.k);
        const m = job.m;
        if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) continue;
        const isStale = inFlightDirty.delete(job.k);
        state.world.putChunk(m.cx, m.cz, m.blocks, isStale ? null : (m.light ?? null), m.meta ?? null, m.chests ?? null);
        renderer.put(job.k, { cx: m.cx, cz: m.cz, opaque: m.opaque, water: m.water });
        state.streamed.add(job.k);
        if (isStale) state.world.dirty.add(job.k);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nk = key(m.cx + dx, m.cz + dz);
          if (borderStale.delete(nk) && state.world.chunks.has(nk)) {
            state.world.dirty.add(nk);
          }
        }
        didWork = true;
      }
      const maxInFlight = workerPool.length * 2;
      while (state.inFlight.size < maxInFlight) {
        const next = pickNextBuildTarget();
        if (!next) break;
        const slot = workerPool.reduce((a, b) => (a.busy <= b.busy ? a : b));
        const nk = key(next.cx, next.cz);
        state.inFlight.add(nk);
        inFlightWorker.set(nk, slot);
        slot.busy++;
        slot.w.postMessage({ type: 'build', genId: state.worldGenId, dim: state.world.activeDim, cx: next.cx, cz: next.cz });
      }
      const neighborReady = state.targets.find(a => {
        const ak = key(a.cx, a.cz);
        if (!state.world.dirty.has(ak) || !state.world.chunks.has(ak) || !state.streamed.has(ak)) return false;
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) => {
          const nk = key(a.cx + x, a.cz + z);
          return state.world.chunks.has(nk) || !targetSet.has(nk);
        });
      });
      const fallbackDirty = !neighborReady && state.targets.every(a => state.world.chunks.has(key(a.cx, a.cz)))
        ? state.targets.map(a => key(a.cx, a.cz)).find(dk => state.world.dirty.has(dk))
        : null;
      const dk = neighborReady ? key(neighborReady.cx, neighborReady.cz) : fallbackDirty;
      if (dk) {
        state.world.dirty.delete(dk);
        const c = state.world.chunks.get(dk);
        if (c) {
          const hasMissingNb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(
            ([dx, dz]) => !state.world.chunks.has(key(c.cx + dx, c.cz + dz))
          );
          if (hasMissingNb) borderStale.add(dk);
          else borderStale.delete(dk);
          ensureNeighborLights(c);
          renderer.put(dk, meshChunk(state.world, c));
          state.streamed.add(dk);
          didWork = true;
        }
      }
      state.ready = pendingUploads.length === 0 &&
        state.targets.every(a => state.streamed.has(key(a.cx, a.cz))) &&
        state.world.dirty.size === 0 &&
        state.inFlight.size === 0;
    } else {
      const neighborReady = state.targets.find(a =>
        state.world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          state.world.chunks.has(key(a.cx + x, a.cz + z)) || !state.targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      if (neighborReady) {
        const k = key(neighborReady.cx, neighborReady.cz);
        state.world.dirty.delete(k);
        const c = state.world.chunks.get(k);
        if (c) {
          ensureNeighborLights(c);
          renderer.put(k, meshChunk(state.world, c));
          didWork = true;
        }
      } else {
        const missing = state.targets.find(a => !state.world.chunks.has(key(a.cx, a.cz)));
        if (missing) { state.world.load(missing.cx, missing.cz); didWork = true; }
        else if (state.world.dirty.size) {
          const k = state.targets.map(a => key(a.cx, a.cz)).find(dk => state.world.dirty.has(dk));
          if (k) {
            state.world.dirty.delete(k);
            const c = state.world.chunks.get(k);
            if (c) {
              ensureNeighborLights(c);
              renderer.put(k, meshChunk(state.world, c));
              didWork = true;
            }
          }
        }
      }
      state.ready = state.targets.every(a => state.world.chunks.has(key(a.cx, a.cz))) && state.world.dirty.size === 0;
    }
    if (didWork) {
      state.lastJob = performance.now() - t0;
      state.maxJob = Math.max(state.maxJob, state.lastJob);
    }
  }

  return {
    get count() {
      return workerPool.length;
    },
    broadcast,
    syncReset,
    updateTargets,
    pickNextBuildTarget,
    hasPendingWork,
    scheduleChunkJob,
    dispose,
  };
}
