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
  aether_gale: Object.freeze({
    id: 'aether_gale',
    name: '天穹極風潮',
    enName: 'Aether Wind Tide',
    duration: 105,
    color: '#7cf8e2',
    dim: 'aetheris',
    desc: '氣流升力增強 · 經驗 +40% · 飄落天穹秘銀與星花',
    enDesc: 'Boosted glider lift · +40% XP · Aetherium & Sky Blossom drops',
  }),
  pyro_eruption: Object.freeze({
    id: 'pyro_eruption',
    name: '熾核炎雨潮',
    enName: 'Pyroclasm Ember Surge',
    duration: 95,
    color: '#ff8c42',
    dim: 'pyroclasm',
    desc: '火山餘燼爆發 · 經驗 +45% · 隨機掉落炎鋼與琥珀',
    enDesc: 'Volcanic ember surge · +45% XP · Pyrite & Amber drops',
  }),
  astral_convergence: Object.freeze({
    id: 'astral_convergence',
    name: '星淵萬象匯聚',
    enName: 'Astral Convergence',
    duration: 115,
    color: '#c692ff',
    dim: 'astral_rift',
    desc: '經驗 +60% · 附魔 -30% · 遺物極速冷卻 · 掉落星界耀石',
    enDesc: '+60% XP · -30% Enchant cost · Rapid Relic CD · Astralite drops',
  }),
});

export const WORLD_EVENT_IDS = Object.freeze(Object.keys(WORLD_EVENT_DEFS));

const METEOR_LOOT = Object.freeze([1013, 1136, 1006, 1005]);
const AETHER_GALE_LOOT = Object.freeze([79, 87, 1013, 1136]);
const PYRO_ERUPTION_LOOT = Object.freeze([81, 23, 76, 35]);
const ASTRAL_CONV_LOOT = Object.freeze([83, 1013, 1136, 1161]);

const DIM_EVENT_POOL = Object.freeze({
  overworld: Object.freeze(['meteor_shower', 'aurora_surge', 'mirage_caravan']),
  aetheris: Object.freeze(['aether_gale', 'aurora_surge', 'meteor_shower']),
  pyroclasm: Object.freeze(['pyro_eruption']),
  astral_rift: Object.freeze(['astral_convergence', 'aurora_surge']),
});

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
    if (!this.active) {
      return { xpMult: 1.0, enchantDiscount: 0, relicCdMult: 1.0, auroraBoost: 0, gliderLiftMult: 1.0 };
    }
    if (this.active.id === 'aurora_surge') {
      return { xpMult: 1.5, enchantDiscount: 0.25, relicCdMult: 1.35, auroraBoost: 0.85, gliderLiftMult: 1.0 };
    }
    if (this.active.id === 'aether_gale') {
      return { xpMult: 1.4, enchantDiscount: 0, relicCdMult: 1.15, auroraBoost: 0.35, gliderLiftMult: 1.35 };
    }
    if (this.active.id === 'pyro_eruption') {
      return { xpMult: 1.45, enchantDiscount: 0, relicCdMult: 1.2, auroraBoost: 0, gliderLiftMult: 1.15 };
    }
    if (this.active.id === 'astral_convergence') {
      return { xpMult: 1.6, enchantDiscount: 0.30, relicCdMult: 1.45, auroraBoost: 0.90, gliderLiftMult: 1.15 };
    }
    return { xpMult: 1.0, enchantDiscount: 0, relicCdMult: 1.0, auroraBoost: 0, gliderLiftMult: 1.0 };
  }

  trigger(eventId, playerPos = null, dim = 'overworld', opts = null) {
    const def = WORLD_EVENT_DEFS[eventId];
    if (!def) return null;
    const px = Number(playerPos?.x) || 0;
    const py = Number(playerPos?.y) || 68;
    const pz = Number(playerPos?.z) || 0;
    this.active = {
      id: def.id,
      dim: dim || def.dim || 'overworld',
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
      const pool = DIM_EVENT_POOL[activeDim];
      if (!bossActive && pool && pool.length > 0) {
        this.cooldown -= safeDt;
        if (this.cooldown <= 0) {
          const pick = pool[Math.floor(rng() * pool.length) % pool.length];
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

    const dropSpec = ev.id === 'meteor_shower' ? { pool: METEOR_LOOT, cd: 12, trail: true }
      : ev.id === 'aether_gale' ? { pool: AETHER_GALE_LOOT, cd: 12, trail: true }
        : ev.id === 'pyro_eruption' ? { pool: PYRO_ERUPTION_LOOT, cd: 11, trail: true }
          : ev.id === 'astral_convergence' ? { pool: ASTRAL_CONV_LOOT, cd: 13, trail: true }
            : null;

    if (dropSpec && playerPos && activeDim === ev.dim) {
      ev.dropTimer -= safeDt;
      if (ev.dropTimer <= 0) {
        ev.dropTimer = dropSpec.cd;
        const ang = rng() * Math.PI * 2;
        const dist = 7 + rng() * 9;
        const mx = playerPos.x + Math.cos(ang) * dist;
        const mz = playerPos.z + Math.sin(ang) * dist;
        const my = surfaceY(mx, mz, playerPos.y + 1.4);
        if (dropSpec.trail) ev.meteors.push({ x: mx, y: my, z: mz, age: 0 });
        const dropId = dropSpec.pool[Math.floor(rng() * dropSpec.pool.length) % dropSpec.pool.length];
        ctx?.onSpawnDrop?.(dropId, dropId === 1006 || dropId === 1013 ? 2 : 1, mx, my, mz, null);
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
      for (let i = 0; i < 4; i++) {
        const ph = (clock * 0.42 + i * 0.25) % 1;
        const sx = playerPos.x + (i - 1.5) * 16 + (1 - ph) * 24;
        const sy = playerPos.y + 42 - ph * 18;
        const sz = playerPos.z - 22 + (i % 2) * 44;
        pushQuadBox(pos, col, sx, sy, sz, 0.22, 0.85, 0.22, rgb);
      }
    } else if (this.active.id === 'aether_gale') {
      for (let i = 0; i < 14; i++) {
        const a = clock * 0.9 + (i / 14) * Math.PI * 2;
        const r = 18 + (i % 3) * 6;
        const x = playerPos.x + Math.cos(a) * r;
        const z = playerPos.z + Math.sin(a) * r;
        const y = playerPos.y + 8 + Math.sin(clock * 1.6 + i) * 6;
        pushQuadBox(pos, col, x, y, z, 1.6, 0.18, 0.42, i % 2 === 0 ? [0.56, 0.98, 0.92] : [1.0, 0.94, 0.62]);
      }
      for (const m of this.active.meteors) {
        const t = Math.max(0, Math.min(1, m.age / 2.2));
        pushQuadBox(pos, col, m.x, m.y + (1 - t) * 22, m.z, 0.28, 0.85, 0.28, [0.58, 0.98, 0.92]);
      }
    } else if (this.active.id === 'pyro_eruption') {
      for (let i = 0; i < 16; i++) {
        const ph = (clock * 0.65 + i * 0.19) % 1;
        const a = i * 1.9 + clock * 0.2;
        const r = 10 + (i % 4) * 5;
        const x = playerPos.x + Math.cos(a) * r;
        const z = playerPos.z + Math.sin(a) * r;
        const y = playerPos.y - 4 + ph * 26;
        pushQuadBox(pos, col, x, y, z, 0.26, 0.95, 0.26, i % 2 === 0 ? [1.0, 0.56, 0.14] : [1.0, 0.84, 0.28]);
      }
      for (const m of this.active.meteors) {
        const t = Math.max(0, Math.min(1, m.age / 2.2));
        pushQuadBox(pos, col, m.x, m.y + (1 - t) * 24, m.z, 0.36, 1.1, 0.36, [1.0, 0.42, 0.12]);
      }
    } else if (this.active.id === 'astral_convergence') {
      for (let i = 0; i < 16; i++) {
        const a = clock * 0.38 + (i / 16) * Math.PI * 2;
        const r = 20;
        const x = playerPos.x + Math.cos(a) * r;
        const z = playerPos.z + Math.sin(a) * r;
        const y = playerPos.y + 18 + Math.sin(a) * 6;
        pushQuadBox(pos, col, x, y, z, 0.55, 0.55, 0.55, i % 2 === 0 ? [0.78, 0.54, 1.0] : [0.46, 0.96, 1.0]);
        const b = -clock * 0.28 + (i / 16) * Math.PI * 2;
        pushQuadBox(pos, col, playerPos.x + Math.cos(b) * 26, playerPos.y + 22 + Math.cos(b) * 4, playerPos.z + Math.sin(b) * 26, 0.42, 0.9, 0.42, [1.0, 0.90, 0.58]);
      }
      for (const m of this.active.meteors) {
        const t = Math.max(0, Math.min(1, m.age / 2.2));
        pushQuadBox(pos, col, m.x, m.y + (1 - t) * 28, m.z, 0.30, 1.15, 0.30, [0.78, 0.56, 1.0]);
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
