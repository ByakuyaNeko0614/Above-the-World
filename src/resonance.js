// 原創共鳴晶能無線光束網路：風車/太陽/地熱採能、16 格點對點無線光束、邏輯稜鏡（OR/AND/NOT/PULSE）防迴圈求解與執行機械（純邏輯，不碰 DOM）。
import { B, HEIGHT, SIZE } from './constants.js';
import { isSolid } from './blocks.js';
import { unpackSky } from './lighting.js';

const NODE_BLOCKS = new Set([
  B.Windmill,
  B.SolarCrystal,
  B.ResonancePillar,
  B.ResonancePrism,
  B.LevitationPad,
  B.BeamGate,
  B.WarpPad,
  B.PoweredRail,
  B.PressurePlate,
  B.TimerRelay,
  B.SoundSensor,
  B.PistonDoor,
]);

const TIMER_DELAYS = [1, 2, 4, 8];
const nKey = (x, y, z) => `${x},${y},${z}`;

export class ResonanceNetwork {
  nodes = new Map();
  edges = [];
  warpCooldown = 0;
  soundPulses = [];
  timerStates = new Map();

  clear() {
    this.nodes.clear();
    this.edges.length = 0;
    this.soundPulses.length = 0;
    this.timerStates.clear();
  }

  emitSound(x, y, z, timeSec = 0, duration = 1.6) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const until = timeSec + duration;
    for (const p of this.soundPulses) {
      if (Math.hypot(p.x - x, p.y - y, p.z - z) < 1.2) {
        p.until = Math.max(p.until, until);
        return;
      }
    }
    this.soundPulses.push({ x, y, z, until });
    if (this.soundPulses.length > 24) this.soundPulses.shift();
  }

  hasClearLine(world, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 16.5 || dist < 0.5) return false;
    const steps = Math.ceil(dist * 2);
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      const sx = Math.floor(a.x + 0.5 + dx * f);
      const sy = Math.floor(a.y + 0.5 + dy * f);
      const sz = Math.floor(a.z + 0.5 + dz * f);
      if ((sx === a.x && sy === a.y && sz === a.z) || (sx === b.x && sy === b.y && sz === b.z)) continue;
      if (isSolid(world.get(sx, sy, sz)) && !NODE_BLOCKS.has(world.get(sx, sy, sz))) return false;
    }
    return true;
  }

  scanAndSolve(world, centerPos, env = null) {
    this.nodes.clear();
    this.edges.length = 0;
    if (!world || !centerPos) return;
    const daylight = env?.daylight ?? 1;
    const weather = env?.weather ?? 'clear';
    const timeSec = Number.isFinite(env?.timeSec) ? env.timeSec : 0;
    const pulseOn = Math.floor(timeSec * 2) % 2 === 0;
    const playerPos = env?.playerPos || null;
    const mobs = Array.isArray(env?.mobs) ? env.mobs : [];
    const carts = Array.isArray(env?.carts) ? env.carts : [];

    // 清除過期聲波事件
    for (let i = this.soundPulses.length - 1; i >= 0; i--) {
      if (this.soundPulses[i].until < timeSec) this.soundPulses.splice(i, 1);
    }

    // 1. 掃描已載入區塊中的共鳴節點（距玩家 64 格以內；依區塊 changeRev 快取跳過未變動區塊）
    const cx0 = Math.floor(centerPos.x), cy0 = Math.floor(centerPos.y), cz0 = Math.floor(centerPos.z);
    const activeDim = world.activeDim || 'overworld';
    for (const c of world.chunks.values()) {
      const ox = c.cx * SIZE, oz = c.cz * SIZE;
      if (Math.hypot(ox + 8 - cx0, oz + 8 - cz0) > 64) continue;
      const blocks = c.blocks;
      const hasRev = typeof c.changeRev === 'number';
      const rev = hasRev ? c.changeRev : (world.blockChanges ?? world.changes ?? -1);
      let found = c._resNodes;
      if (!found || c._resStamp !== rev) {
        found = [];
        for (let i = 0; i < blocks.length; i++) {
          if (NODE_BLOCKS.has(blocks[i])) found.push(i);
        }
        c._resNodes = found;
        c._resStamp = rev;
      }
      if (found.length === 0) continue;

      for (let k = 0; k < found.length; k++) {
        const i = found[k];
        const b = blocks[i];
        const lx = i & 15, lz = (i >> 4) & 15, ly = i >> 8;
        const wx = ox + lx, wz = oz + lz;
        const meta = c.meta ? c.meta[i] : 0;

        let source = false;
        if (b === B.Windmill) {
          const minWindY = (weather === 'rain' || weather === 'storm' || weather === 'sandstorm') ? 48 : 60;
          source = ly >= minWindY && !isSolid(world.get(wx, Math.min(HEIGHT - 1, ly + 1), wz));
        } else if (b === B.SolarCrystal) {
          const hasLightApi = typeof world.getLight === 'function';
          const sky = hasLightApi
            ? Math.max(
                unpackSky(world.getLight(wx, Math.min(HEIGHT - 1, ly + 1), wz)),
                unpackSky(world.getLight(wx, ly, wz)),
              )
            : 15;
          source = daylight > 0.45 && weather !== 'storm' && weather !== 'rain' && sky >= 12;
        } else if (b === B.ResonancePillar) {
          for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
            if (world.get(wx + dx, ly + dy, wz + dz) === B.Lava) { source = true; break; }
          }
        } else if (b === B.PressurePlate) {
          const px = wx + 0.5, pz = wz + 0.5;
          if (playerPos && Math.hypot(playerPos.x - px, playerPos.z - pz) <= 0.85 && playerPos.y >= ly - 0.15 && playerPos.y <= ly + 0.55) {
            source = true;
          }
          if (!source) {
            for (const m of mobs) {
              if (m && !m.dead && (!m.dim || m.dim === activeDim) && Math.hypot(m.x - px, m.z - pz) <= 0.85 && m.y >= ly - 0.15 && m.y <= ly + 0.55) { source = true; break; }
            }
          }
          if (!source) {
            for (const ct of carts) {
              if (ct && (!ct.dim || ct.dim === activeDim) && Math.hypot(ct.x - px, ct.z - pz) <= 0.95 && ct.y >= ly - 0.15 && ct.y <= ly + 0.55) { source = true; break; }
            }
          }
        } else if (b === B.SoundSensor) {
          const px = wx + 0.5, py = ly + 0.5, pz = wz + 0.5;
          for (const sp of this.soundPulses) {
            if (Math.hypot(sp.x - px, sp.y - py, sp.z - pz) <= 8.5) { source = true; break; }
          }
        }
        this.nodes.set(nKey(wx, ly, wz), {
          x: wx, y: ly, z: wz, b, meta, source, powered: source, inputs: [],
        });
      }
    }

    // 2. 建立最大 16 格且視線不被實心方塊遮斷的有向光束連線（動力軌僅相鄰串連）
    const arr = [...this.nodes.values()];
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      const aIsGen = a.b === B.Windmill || a.b === B.SolarCrystal || a.b === B.PressurePlate || a.b === B.SoundSensor || a.source;
      const aIsRelay = a.b === B.ResonancePillar || a.b === B.ResonancePrism || a.b === B.TimerRelay || a.b === B.PoweredRail;
      if (!aIsGen && !aIsRelay) continue;
      for (let j = 0; j < arr.length; j++) {
        if (i === j) continue;
        const b = arr[j];
        if (b.b === B.Windmill || b.b === B.SolarCrystal || b.b === B.PressurePlate || b.b === B.SoundSensor) continue;
        if (a.b === B.PoweredRail) {
          if (b.b !== B.PoweredRail) continue;
          if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 2.1) continue;
          b.inputs.push(a);
          this.edges.push([a, b]);
          continue;
        }
        if (this.hasClearLine(world, a, b)) {
          b.inputs.push(a);
          this.edges.push([a, b]);
        }
      }
    }

    // 3. 安全疊代鬆弛求解（固定上限輪數，天然免疫循環回饋迴路）
    // TimerRelay 僅讀取既有鎖存狀態參與鬆弛，待上游穩定後再統一更新正緣觸發
    for (let iter = 0; iter < 8; iter++) {
      let changed = false;
      for (const node of arr) {
        let next = node.source;
        if (node.b === B.ResonancePrism) {
          const mode = node.meta & 3; // 0:OR, 1:AND, 2:NOT, 3:PULSE
          const inCount = node.inputs.length;
          const onCount = node.inputs.filter(n => n.powered).length;
          if (mode === 0) next = next || onCount > 0;
          else if (mode === 1) next = inCount >= 2 ? onCount === inCount : onCount > 0;
          else if (mode === 2) next = onCount === 0;
          else next = onCount > 0 && pulseOn;
        } else if (node.b === B.TimerRelay) {
          const tk = nKey(node.x, node.y, node.z);
          const st = this.timerStates.get(tk);
          next = Boolean(st && timeSec >= st.fireAt && timeSec <= st.holdUntil);
        } else if (!node.source) {
          next = node.inputs.some(n => n.powered);
        }
        if (next !== node.powered) {
          node.powered = next;
          changed = true;
        }
      }
      if (!changed) break;
    }

    // 4. 上游訊號穩定後再偵測 TimerRelay 正緣觸發，避免首輪疊代誤將 wasIn 重置為 false
    let timerLatched = false;
    for (const node of arr) {
      if (node.b !== B.TimerRelay) continue;
      const delay = TIMER_DELAYS[node.meta & 3] ?? 1;
      const tk = nKey(node.x, node.y, node.z);
      const inOn = node.inputs.some(n => n.powered);
      let st = this.timerStates.get(tk);
      if (!st) {
        st = { wasIn: false, fireAt: Infinity, holdUntil: -Infinity };
        this.timerStates.set(tk, st);
      }
      if (inOn && !st.wasIn) {
        st.fireAt = timeSec + delay;
        st.holdUntil = st.fireAt + 1.2;
        timerLatched = true;
      }
      st.wasIn = inOn;
    }
    if (timerLatched) {
      for (const node of arr) {
        if (node.b === B.TimerRelay) {
          const st = this.timerStates.get(nKey(node.x, node.y, node.z));
          node.powered = Boolean(st && timeSec >= st.fireAt && timeSec <= st.holdUntil);
        }
      }
    }
  }

  isPowered(x, y, z) {
    return Boolean(this.nodes.get(nKey(x, y, z))?.powered);
  }

  applyActuators(world, player, dt, onWarp = null, onMetaChanged = null, opts = null) {
    if (this.warpCooldown > 0) this.warpCooldown = Math.max(0, this.warpCooldown - dt);
    const px = Math.floor(player.pos.x), py = Math.floor(player.pos.y), pz = Math.floor(player.pos.z);

    // 同步光束門禁閘門與活塞重型閘門開關狀態
    for (const node of this.nodes.values()) {
      if (node.b === B.BeamGate || node.b === B.PistonDoor) {
        const curMeta = world.getMeta(node.x, node.y, node.z);
        const baseDir = curMeta & 3;
        const wantMeta = baseDir | (node.powered ? 4 : 0);
        if (curMeta !== wantMeta) {
          world.setMeta(node.x, node.y, node.z, wantMeta);
          onMetaChanged?.(node.x, node.y, node.z, wantMeta);
        }
      }
    }

    if (opts?.skipPlayer) return;

    // 浮力升降台：站在上方 6 格內穩定抬升
    for (let dy = 0; dy <= 6; dy++) {
      if (world.get(px, py - dy, pz) === B.LevitationPad && this.isPowered(px, py - dy, pz)) {
        player.vy = 5.4;
        player.grounded = false;
        player.fallStartY = player.pos.y;
        break;
      }
    }

    // 共鳴傳送陣：站立其上瞬移至最近另一個供能的傳送陣（支援腳下 py 或 py-1）
    const padY = (world.get(px, py, pz) === B.WarpPad && this.isPowered(px, py, pz))
      ? py
      : (world.get(px, py - 1, pz) === B.WarpPad && this.isPowered(px, py - 1, pz) ? py - 1 : null);
    if (this.warpCooldown <= 0 && padY !== null) {
      let best = null, bestDist = Infinity;
      for (const node of this.nodes.values()) {
        if (node.b !== B.WarpPad || !node.powered) continue;
        if (node.x === px && node.y === padY && node.z === pz) continue;
        const d = Math.hypot(node.x - px, node.y - padY, node.z - pz);
        if (d < 64 && d < bestDist) {
          bestDist = d;
          best = node;
        }
      }
      if (best) {
        opts?.onBeforeWarp?.(best);
        player.pos = { x: best.x + 0.5, y: best.y + 0.65, z: best.z + 0.5 };
        player.vy = 0;
        player.fallStartY = player.pos.y;
        this.warpCooldown = 2.0;
        onWarp?.(best);
      }
    }
  }

  buildGeometry(timeSec = 0) {
    if (!this.edges.length) return { positions: new Float32Array(0), colors: new Float32Array(0) };
    const pos = [], col = [];
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 5.0);
    const seen = new Set();
    for (const [a, b] of this.edges) {
      if (!a.powered) continue;
      const ka = nKey(a.x, a.y, a.z), kb = nKey(b.x, b.y, b.z);
      const pairKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      const sx = a.x + 0.5, sy = a.y + 0.55, sz = a.z + 0.5;
      const ex = b.x + 0.5, ey = b.y + 0.55, ez = b.z + 0.5;
      pos.push(
        sx - 0.04, sy, sz, sx + 0.04, sy, sz, ex, ey, ez,
        sx, sy - 0.04, sz, sx, sy + 0.04, sz, ex, ey, ez,
      );
      for (let k = 0; k < 6; k++) col.push(0.32 * pulse, 0.94 * pulse, 0.96 * pulse);
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
