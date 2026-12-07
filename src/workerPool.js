// Web Worker 執行緒池、視錐串流調度與單一共享 Blob URL 生命週期管理。
import { key, chunkCoord } from './constants.js';
import { computeChunkLight } from './lighting.js';
import { meshChunk } from './mesh.js';

function spawnWorkers(count) {
  const pool = [];
  let blobUrl = null;
  if (typeof window !== 'undefined' && typeof window.__BTH_WORKER_SRC__ === 'string') {
    blobUrl = URL.createObjectURL(new Blob([window.__BTH_WORKER_SRC__], { type: 'text/javascript' }));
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
  let disposed = false;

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
    for (const slot of workerPool) slot.w.postMessage(msg);
  }

  for (const slot of workerPool) {
    slot.w.onmessage = (e) => {
      const m = e.data;
      if (!m || m.type !== 'built') return;
      slot.busy = Math.max(0, slot.busy - 1);
      const k = key(m.cx, m.cz);
      state.inFlight.delete(k);
      inFlightWorker.delete(k);
      if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) return;
      if (!state.targets.some(tg => tg.cx === m.cx && tg.cz === m.cz)) return;
      pendingUploads.push({ k, m });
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
    };
  }

  function syncReset() {
    state.worldGenId++;
    state.inFlight.clear();
    state.streamed.clear();
    inFlightWorker.clear();
    pendingUploads.length = 0;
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
    const want = new Set(state.targets.map(tg => key(tg.cx, tg.cz)));
    for (const [ck, c] of state.world.chunks) {
      if (!want.has(ck)) {
        renderer.remove(ck);
        state.world.unload(c.cx, c.cz);
        state.inFlight.delete(ck);
        state.streamed.delete(ck);
        inFlightWorker.delete(ck);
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
      if (state.streamed.has(ak) || state.inFlight.has(ak)) continue;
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
    return !state.ready ||
      pendingUploads.length > 0 ||
      state.world.dirty.size > 0 ||
      (workerPool.length > 0 &&
        state.inFlight.size < workerPool.length * 2 &&
        state.targets.some(a => !state.streamed.has(key(a.cx, a.cz)) && !state.inFlight.has(key(a.cx, a.cz))));
  }

  function scheduleChunkJob() {
    const t0 = performance.now();
    let didWork = false;
    if (workerPool.length > 0) {
      const maxUploads = !state.ready ? 4 : 2;
      for (let u = 0; u < maxUploads && pendingUploads.length > 0; u++) {
        const job = pendingUploads.shift();
        const m = job.m;
        if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) continue;
        state.world.putChunk(m.cx, m.cz, m.blocks, m.light ?? null, m.meta ?? null, m.chests ?? null);
        renderer.put(job.k, { cx: m.cx, cz: m.cz, opaque: m.opaque, water: m.water });
        state.streamed.add(job.k);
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
      const neighborReady = state.targets.find(a =>
        state.world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          state.world.chunks.has(key(a.cx + x, a.cz + z)) || !state.targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      const fallbackDirty = !neighborReady && state.targets.every(a => state.world.chunks.has(key(a.cx, a.cz)))
        ? state.targets.map(a => key(a.cx, a.cz)).find(dk => state.world.dirty.has(dk))
        : null;
      const dk = neighborReady ? key(neighborReady.cx, neighborReady.cz) : fallbackDirty;
      if (dk) {
        state.world.dirty.delete(dk);
        const c = state.world.chunks.get(dk);
        if (c) {
          if (!c.light) computeChunkLight(state.world, c);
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
          if (!c.light) computeChunkLight(state.world, c);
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
              if (!c.light) computeChunkLight(state.world, c);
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
