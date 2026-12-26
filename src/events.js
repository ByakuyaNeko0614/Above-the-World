// 限時奇遇天氣事件系統：星墜流星雨、極光星潮、綠洲黑市商隊（純邏輯，不碰 DOM）。

export const WORLD_EVENT_DEFS = Object.freeze({
  meteor_shower: Object.freeze({
    id: 'meteor_shower',
    name: '星墜流星雨',
    enName: 'Meteor Shower',
    duration: 95,
    color: '#ffd26b',
    desc: '流星墜落帶來星塵與青金晶礦掉落',
    enDesc: 'Falling meteors drop Starlight Dust & Lapis gems',
  }),
  aurora_surge: Object.freeze({
    id: 'aurora_surge',
    name: '極光星潮',
    enName: 'Aurora Surge',
    duration: 110,
    color: '#7cf6e8',
    desc: '經驗 +50% · 附魔門檻 -25% · 遺物冷卻加快',
    enDesc: '+50% XP · -25% Enchant cost · Faster Relic CD',
  }),
  mirage_caravan: Object.freeze({
    id: 'mirage_caravan',
    name: '綠洲黑市商隊',
    enName: 'Oasis Mirage Caravan',
    duration: 120,
    color: '#e8a8ff',
    desc: '附近出現發光商隊寶箱補給空投',
    enDesc: 'Rare mirage supply cache spawned nearby',
  }),
});

export const WORLD_EVENT_IDS = Object.freeze(Object.keys(WORLD_EVENT_DEFS));

const METEOR_LOOT = Object.freeze([1013, 1136, 1006, 1005]);

function hexToRgb(hex) {
  const clean = typeof hex === 'string' && hex.length >= 7 ? hex : '#ffd26b';
  return [
    parseInt(clean.slice(1, 3), 16) / 255,
    parseInt(clean.slice(3, 5), 16) / 255,
    parseInt(clean.slice(5, 7), 16) / 255,
  ];
}

function pushQuadBox(pos, col, cx, cy, cz, hx, hy, hz, rgb) {
  const faces = [
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  for (const fc of faces) {
    const q = fc.map(c => [cx + c[0] * hx, cy + c[1] * hy, cz + c[2] * hz]);
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(rgb[0], rgb[1], rgb[2]);
  }
}

export class WorldEventSystem {
  active = null;
  cooldown = 280;
  clock = 0;

  clear() {
    this.active = null;
    this.cooldown = 280;
  }

  getActive() {
    return this.active;
  }

  getHudInfo() {
    if (!this.active) return null;
    const def = WORLD_EVENT_DEFS[this.active.id];
    if (!def) return null;
    return {
      ...def,
      remaining: Math.max(0, Math.ceil(this.active.remaining)),
      cachePos: this.active.cachePos ? { ...this.active.cachePos } : null,
    };
  }

  getModifiers() {
    if (!this.active || this.active.id !== 'aurora_surge') {
      return { xpMult: 1.0, enchantDiscount: 0, relicCdMult: 1.0, auroraBoost: 0 };
    }
    return { xpMult: 1.5, enchantDiscount: 0.25, relicCdMult: 1.35, auroraBoost: 0.85 };
  }

  trigger(eventId, playerPos = null, dim = 'overworld', opts = null) {
    const def = WORLD_EVENT_DEFS[eventId];
    if (!def) return null;
    const px = Number(playerPos?.x) || 0;
    const py = Number(playerPos?.y) || 68;
    const pz = Number(playerPos?.z) || 0;
    this.active = {
      id: def.id,
      dim: dim || 'overworld',
      remaining: def.duration,
      dropTimer: 6,
      cacheSpawned: false,
      cachePos: def.id === 'mirage_caravan'
        ? { x: px + 11.5, y: py + 1.2, z: pz + 7.5 }
        : null,
      meteors: [],
    };
    this.cooldown = 300;
    if (opts?.onStart) opts.onStart(def);
    return def;
  }

  stop() {
    const prev = this.active ? WORLD_EVENT_DEFS[this.active.id] : null;
    this.active = null;
    this.cooldown = 280;
    return prev;
  }

  step(dt, ctx = null) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (safeDt <= 0) return;
    this.clock += safeDt;

    const activeDim = ctx?.dim || 'overworld';
    const playerPos = ctx?.playerPos || null;
    const bossActive = Boolean(ctx?.bossActive);
    const rng = typeof ctx?.rng === 'function' ? ctx.rng : Math.random;

    if (!this.active) {
      if (!bossActive && (activeDim === 'overworld' || activeDim === 'aetheris')) {
        this.cooldown -= safeDt;
        if (this.cooldown <= 0) {
          const pick = WORLD_EVENT_IDS[Math.floor(rng() * WORLD_EVENT_IDS.length) % WORLD_EVENT_IDS.length];
          const def = this.trigger(pick, playerPos, activeDim);
          if (def) ctx?.onEventStart?.(def);
        }
      }
      return;
    }

    const ev = this.active;
    ev.remaining -= safeDt;

    for (let i = ev.meteors.length - 1; i >= 0; i--) {
      ev.meteors[i].age += safeDt;
      if (ev.meteors[i].age >= 2.2) ev.meteors.splice(i, 1);
    }

    const surfaceY = (wx, wz, fallbackY) => {
      const w = ctx?.world;
      if (!w || typeof w.get !== 'function') return fallbackY;
      const bx = Math.floor(wx), bz = Math.floor(wz);
      const startY = Math.min(190, Math.floor(fallbackY + 24));
      const minY = Math.max(2, Math.floor(fallbackY - 24));
      for (let y = startY; y >= minY; y--) {
        if (w.get(bx, y, bz) !== 0) return y + 1.25;
      }
      return fallbackY;
    };

    if (ev.id === 'meteor_shower' && playerPos && activeDim === ev.dim) {
      ev.dropTimer -= safeDt;
      if (ev.dropTimer <= 0) {
        ev.dropTimer = 12;
        const ang = rng() * Math.PI * 2;
        const dist = 8 + rng() * 8;
        const mx = playerPos.x + Math.cos(ang) * dist;
        const mz = playerPos.z + Math.sin(ang) * dist;
        const my = surfaceY(mx, mz, playerPos.y + 1.4);
        ev.meteors.push({ x: mx, y: my, z: mz, age: 0 });
        const dropId = METEOR_LOOT[Math.floor(rng() * METEOR_LOOT.length) % METEOR_LOOT.length];
        ctx?.onSpawnDrop?.(dropId, dropId === 1006 ? 2 : 1, mx, my, mz, null);
      }
    }

    if (ev.id === 'mirage_caravan' && !ev.cacheSpawned && playerPos && activeDim === ev.dim) {
      ev.cacheSpawned = true;
      const cx = playerPos.x + 11.5;
      const cz = playerPos.z + 7.5;
      const cp = ev.cachePos || { x: cx, y: surfaceY(cx, cz, playerPos.y + 1.2), z: cz };
      ev.cachePos = cp;
      ctx?.onSpawnDrop?.(1112, 6, cp.x, cp.y, cp.z, null);
      ctx?.onSpawnDrop?.(1136, 3, cp.x + 0.5, cp.y, cp.z, null);
      ctx?.onSpawnDrop?.(1139, 1, cp.x - 0.4, cp.y, cp.z + 0.4, { id: 1139, count: 1, enchants: { sharpness: 3, unbreaking: 2 } });
      ctx?.onSpawnDrop?.(1116, 1, cp.x, cp.y, cp.z - 0.5, null);
    }

    if (ev.remaining <= 0) {
      const def = WORLD_EVENT_DEFS[ev.id];
      this.active = null;
      this.cooldown = 280;
      if (def) ctx?.onEventEnd?.(def);
    }
  }

  buildGeometry(playerPos, activeDim = 'overworld', clock = this.clock) {
    if (!this.active || this.active.dim !== activeDim || !playerPos) {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const pos = [];
    const col = [];
    const def = WORLD_EVENT_DEFS[this.active.id];
    const rgb = hexToRgb(def?.color);

    if (this.active.id === 'meteor_shower') {
      for (const m of this.active.meteors) {
        const t = Math.max(0, Math.min(1, m.age / 2.2));
        const h = (1 - t) * 34;
        const ox = m.x + (1 - t) * 14;
        const oz = m.z - (1 - t) * 8;
        pushQuadBox(pos, col, ox, m.y + h, oz, 0.35, 1.35, 0.35, [1.0, 0.84, 0.42]);
        pushQuadBox(pos, col, ox + 1.1, m.y + h + 2.4, oz - 0.6, 0.16, 0.9, 0.16, [1.0, 0.64, 0.24]);
      }
      // 常駐高空斜掠流星
      for (let i = 0; i < 4; i++) {
        const ph = (clock * 0.42 + i * 0.25) % 1;
        const sx = playerPos.x + (i - 1.5) * 16 + (1 - ph) * 24;
        const sy = playerPos.y + 42 - ph * 18;
        const sz = playerPos.z - 22 + (i % 2) * 44;
        pushQuadBox(pos, col, sx, sy, sz, 0.22, 0.85, 0.22, rgb);
      }
    } else if (this.active.id === 'aurora_surge') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + clock * 0.06;
        const r = 24 + (i % 3) * 8;
        const x = playerPos.x + Math.cos(a) * r;
        const z = playerPos.z + Math.sin(a) * r;
        const y = playerPos.y + 26 + Math.sin(clock * 1.4 + i) * 3.5;
        const c = i % 2 === 0 ? [0.36, 0.98, 0.88] : [0.68, 0.56, 1.0];
        pushQuadBox(pos, col, x, y, z, 2.2, 4.8, 0.18, c);
      }
    } else if (this.active.id === 'mirage_caravan' && this.active.cachePos) {
      const cp = this.active.cachePos;
      const pulse = 0.72 + 0.28 * Math.sin(clock * 4.5);
      pushQuadBox(pos, col, cp.x, cp.y + 12, cp.z, 0.22 * pulse + 0.1, 12.0, 0.22 * pulse + 0.1, [0.95, 0.72, 1.0]);
      pushQuadBox(pos, col, cp.x, cp.y + 0.6, cp.z, 0.55, 0.55, 0.55, [1.0, 0.84, 0.42]);
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
