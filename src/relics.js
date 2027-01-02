// 七大 Boss 傳奇遺物主動技能系統（按 X 施放、獨立冷卻與 3D 特效；純邏輯，不碰 DOM）。
import { isSolid } from './blocks.js';

export const RELIC_SKILLS = Object.freeze({
  1090: Object.freeze({ id: 'grove_bloom',      name: '古林綻放',   enName: 'Grove Bloom',      cooldown: 16, color: [0.34, 0.90, 0.50], desc: '回復 +8 生命並震退周圍敵人', enDesc: 'Heal +8 HP and push back nearby foes' }),
  1091: Object.freeze({ id: 'grove_bloom',      name: '古林綻放',   enName: 'Grove Bloom',      cooldown: 14, color: [0.34, 0.90, 0.50], desc: '回復 +8 生命並震退周圍敵人', enDesc: 'Heal +8 HP and push back nearby foes' }),
  1092: Object.freeze({ id: 'tidal_dash',       name: '幽海突進',   enName: 'Tidal Surge',      cooldown: 10, color: [0.24, 0.84, 1.0],  desc: '向前高速水浪衝刺並擊傷路徑敵人', enDesc: 'Hydro-surge forward damaging foes in path' }),
  1093: Object.freeze({ id: 'forge_burst',      name: '熾核爆轟',   enName: 'Forge Burst',      cooldown: 14, color: [1.0, 0.44, 0.14],  desc: '釋放火焰衝擊波重創周圍敵怪', enDesc: 'Unleash molten shockwave blasting nearby foes' }),
  1094: Object.freeze({ id: 'astral_blink',     name: '星穹折躍',   enName: 'Astral Blink',     cooldown: 9,  color: [0.76, 0.48, 1.0],  desc: '朝準心方向安全瞬移最多 14 格', enDesc: 'Teleport safely up to 14 blocks ahead' }),
  1095: Object.freeze({ id: 'zephyr_gale',      name: '御風旋嵐',   enName: 'Zephyr Gale',      cooldown: 11, color: [0.64, 0.96, 0.94], desc: '捲起上升氣流躍空並吹飛敵人', enDesc: 'Launch upward on a gale and knock foes away' }),
  1096: Object.freeze({ id: 'prism_aegis',      name: '稜鏡護盾',   enName: 'Prism Aegis',      cooldown: 18, color: [0.46, 0.98, 0.96], desc: '獲得 6 秒 55% 減傷晶盾並射出 6 道晶束', enDesc: '6s 55% damage shield and 6 prism shards' }),
  1097: Object.freeze({ id: 'obsidian_quake',   name: '黑曜震碎',   enName: 'Obsidian Quake',   cooldown: 16, color: [0.84, 0.36, 0.24], desc: '大地重擊暈眩周圍敵怪並造成高額傷害', enDesc: 'Seismic slam stunning and damaging nearby foes' }),
});

function pushBox(pos, col, cx, cy, cz, hx, hy, hz, rgb) {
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

export function findEquippedRelic(state) {
  if (!state) return null;
  const selSlot = state.mode === 'survival' ? state.inventory?.[Math.max(0, (state.selected || 1) - 1)] : null;
  const selId = state.mode === 'survival' ? (selSlot?.id || 0) : (state.hotbar?.[Math.max(0, (state.selected || 1) - 1)] || 0);
  if (RELIC_SKILLS[selId]) return { itemId: selId, skill: RELIC_SKILLS[selId] };

  for (const k of ['acc1', 'acc2']) {
    const id = state.equipment?.[k]?.id || 0;
    if (RELIC_SKILLS[id]) return { itemId: id, skill: RELIC_SKILLS[id] };
  }
  if (Array.isArray(state.inventory)) {
    for (const s of state.inventory) {
      if (s?.id && RELIC_SKILLS[s.id]) return { itemId: s.id, skill: RELIC_SKILLS[s.id] };
    }
  }
  if (state.mode === 'creative' && Array.isArray(state.hotbar)) {
    for (const id of state.hotbar) {
      if (RELIC_SKILLS[id]) return { itemId: id, skill: RELIC_SKILLS[id] };
    }
  }
  return null;
}

export class RelicSystem {
  cooldowns = new Map();
  vfx = [];
  prismAegisUntil = 0;
  clock = 0;

  clear() {
    this.cooldowns.clear();
    this.vfx.length = 0;
    this.prismAegisUntil = 0;
  }

  getCooldown(skillId) {
    return Math.max(0, this.cooldowns.get(skillId) || 0);
  }

  step(dt) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    this.clock += safeDt;
    for (const [k, v] of this.cooldowns) {
      const next = v - safeDt;
      if (next <= 0) this.cooldowns.delete(k);
      else this.cooldowns.set(k, next);
    }
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      this.vfx[i].age += safeDt;
      if (this.vfx[i].age >= this.vfx[i].duration) this.vfx.splice(i, 1);
    }
  }

  trigger(state, world, mobSystem = null, bossManager = null, opts = null) {
    const explicitId = Number(opts?.itemId) || 0;
    const found = (explicitId && RELIC_SKILLS[explicitId])
      ? { itemId: explicitId, skill: RELIC_SKILLS[explicitId] }
      : findEquippedRelic(state);
    if (!found) return { ok: false, reason: 'no_relic' };
    const { itemId, skill } = found;
    if (this.getCooldown(skill.id) > 0) {
      return { ok: false, reason: 'cooldown', waitSec: Math.ceil(this.getCooldown(skill.id)), skill };
    }
    const cd = state.mode === 'creative' ? Math.min(2.5, skill.cooldown) : skill.cooldown;
    this.cooldowns.set(skill.id, cd);

    const p = state.player;
    const pos = p?.pos || { x: 0, y: 65, z: 0 };
    const dir = typeof p?.direction === 'function' ? p.direction() : { x: 0, y: 0, z: -1 };
    const dim = world?.activeDim || 'overworld';
    let hits = 0;

    const dealAoE = (rad, dmg, knock = 6.0, stun = 0) => {
      if (mobSystem?.mobs) {
        for (const m of mobSystem.mobs) {
          if (!m || m.dead || !m.hostile || (m.dim && m.dim !== dim)) continue;
          const dist = Math.hypot(m.x - pos.x, m.z - pos.z);
          if (dist <= rad) {
            const dx = (m.x - pos.x) / Math.max(0.2, dist);
            const dz = (m.z - pos.z) / Math.max(0.2, dist);
            const res = mobSystem.damageMob(m, { damage: dmg }, { x: dx * knock, z: dz * knock });
            if (res.killed) opts?.onMobKilled?.(m, res);
            if (stun > 0 && !res.killed) m.stunTimer = Math.max(m.stunTimer || 0, stun);
            hits++;
          }
        }
      }
      const boss = bossManager?.getActiveBoss?.();
      if (boss && !boss.dead && (!boss.dim || boss.dim === dim)) {
        if (Math.hypot(boss.x - pos.x, boss.z - pos.z) <= rad + 1.5) {
          const bRes = bossManager.damageBoss(dmg, { weaponId: itemId, precomputed: true }, pos, { defeatedBosses: state.defeatedBosses });
          if (bRes.killed) opts?.onBossKilled?.(bRes);
          hits++;
        }
      }
    };

    if (skill.id === 'grove_bloom') {
      state.health = Math.min(20, (state.health || 0) + 8);
      dealAoE(7.0, 12, 8.5, 0);
    } else if (skill.id === 'tidal_dash') {
      const hLen = Math.hypot(dir.x, dir.z) || 1;
      p.vx = (dir.x / hLen) * 14.0;
      p.vz = (dir.z / hLen) * 14.0;
      p.vy = Math.max(p.vy || 0, 3.2);
      dealAoE(6.5, 16, 7.0, 0);
    } else if (skill.id === 'forge_burst') {
      dealAoE(7.5, 22, 8.0, 0);
    } else if (skill.id === 'astral_blink') {
      opts?.onBeforeTeleport?.();
      let tx = pos.x, ty = pos.y, tz = pos.z;
      const maxH = world?.activeDim === 'pyroclasm' ? 125 : 190;
      for (let d = 1; d <= 14; d += 0.5) {
        const cx = pos.x + dir.x * d;
        const cy = Math.max(1, Math.min(maxH, pos.y + Math.max(-2, Math.min(6, dir.y * d))));
        const cz = pos.z + dir.z * d;
        if (world) {
          let blocked = false;
          for (const ox of [-0.25, 0.25]) {
            for (const oz of [-0.25, 0.25]) {
              if (isSolid(world.get(Math.floor(cx + ox), Math.floor(cy), Math.floor(cz + oz)))
                || isSolid(world.get(Math.floor(cx + ox), Math.floor(cy + 1), Math.floor(cz + oz)))) {
                blocked = true;
                break;
              }
            }
            if (blocked) break;
          }
          if (blocked) break;
        }
        tx = cx; ty = cy; tz = cz;
      }
      p.pos = { x: tx, y: ty, z: tz };
      p.fallStartY = ty;
    } else if (skill.id === 'zephyr_gale') {
      p.vy = 11.5;
      p.grounded = false;
      p.fallStartY = pos.y + 4;
      dealAoE(7.5, 10, 11.0, 0);
    } else if (skill.id === 'prism_aegis') {
      this.prismAegisUntil = this.clock + 6.0;
      state.prismAegisUntil = (opts?.nowSec || this.clock) + 6.0;
      dealAoE(8.0, 14, 5.5, 0);
    } else if (skill.id === 'obsidian_quake') {
      dealAoE(8.0, 24, 9.0, 2.2);
    }

    this.vfx.push({
      id: skill.id,
      dim,
      x: p.pos.x,
      y: p.pos.y,
      z: p.pos.z,
      color: skill.color,
      age: 0,
      duration: skill.id === 'prism_aegis' ? 1.1 : 0.85,
    });
    if (this.vfx.length > 8) this.vfx.shift();
    return { ok: true, itemId, skill, hits };
  }

  buildGeometry(activeDim = 'overworld') {
    const pos = [];
    const col = [];
    for (const e of this.vfx) {
      if (activeDim && e.dim && e.dim !== activeDim) continue;
      const t = Math.max(0, Math.min(1, e.age / Math.max(0.05, e.duration)));
      const fade = 1 - t;
      const rad = 1.2 + t * 6.5;
      const segs = 10;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + t * 4;
        const px = e.x + Math.cos(a) * rad;
        const pz = e.z + Math.sin(a) * rad;
        const py = e.y + (e.id === 'zephyr_gale' ? t * 3.5 : 0.4 + Math.sin(t * Math.PI) * 1.1);
        pushBox(pos, col, px, py, pz, 0.24 * fade + 0.08, 0.24 * fade + 0.08, 0.24 * fade + 0.08, e.color);
      }
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
