// 原創共鳴晶能無線光束網路：風車/太陽/地熱採能、16 格點對點無線光束、邏輯稜鏡（OR/AND/NOT/PULSE）防迴圈求解與執行機械（純邏輯，不碰 DOM）。
import { B, HEIGHT, SIZE } from './constants.js';
import { isSolid } from './blocks.js';

const NODE_BLOCKS = new Set([
  B.Windmill,
  B.SolarCrystal,
  B.ResonancePillar,
  B.ResonancePrism,
  B.LevitationPad,
  B.BeamGate,
  B.WarpPad,
]);

const nKey = (x, y, z) => `${x},${y},${z}`;

export class ResonanceNetwork {
  nodes = new Map();
  edges = [];
  warpCooldown = 0;

  clear() {
    this.nodes.clear();
    this.edges.length = 0;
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
    this.clear();
    if (!world || !centerPos) return;
    const daylight = env?.daylight ?? 1;
    const weather = env?.weather ?? 'clear';
    const pulseOn = Math.floor((env?.timeSec ?? 0) * 2) % 2 === 0;

    // 1. 掃描已載入區塊中的共鳴節點（距玩家 64 格以內；依 world.blockChanges ?? world.changes 快取跳過空區塊）
    const cx0 = Math.floor(centerPos.x), cy0 = Math.floor(centerPos.y), cz0 = Math.floor(centerPos.z);
    const stampVal = world.blockChanges ?? world.changes;
    const hasStamp = typeof stampVal === 'number';
    const stamp = hasStamp ? stampVal : -1;
    for (const c of world.chunks.values()) {
      const ox = c.cx * SIZE, oz = c.cz * SIZE;
      if (Math.hypot(ox + 8 - cx0, oz + 8 - cz0) > 64) continue;
      const blocks = c.blocks;
      let found = c._resNodes;
      if (!found || !hasStamp || c._resStamp !== stamp) {
        found = [];
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i];
          if (b >= 59 && b <= 65) found.push(i);
        }
        c._resNodes = found;
        c._resStamp = stamp;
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
          source = daylight > 0.45 && weather !== 'storm' && weather !== 'rain';
        } else if (b === B.ResonancePillar) {
          for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
            if (world.get(wx + dx, ly + dy, wz + dz) === B.Lava) { source = true; break; }
          }
        }
        this.nodes.set(nKey(wx, ly, wz), {
          x: wx, y: ly, z: wz, b, meta, source, powered: source, inputs: [],
        });
      }
    }

    // 2. 建立最大 16 格且視線不被實心方塊遮斷的有向光束連線
    const arr = [...this.nodes.values()];
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      const aIsGen = a.b === B.Windmill || a.b === B.SolarCrystal || a.source;
      const aIsRelay = a.b === B.ResonancePillar || a.b === B.ResonancePrism;
      if (!aIsGen && !aIsRelay) continue;
      for (let j = 0; j < arr.length; j++) {
        if (i === j) continue;
        const b = arr[j];
        if (b.b === B.Windmill || b.b === B.SolarCrystal) continue;
        if (this.hasClearLine(world, a, b)) {
          b.inputs.push(a);
          this.edges.push([a, b]);
        }
      }
    }

    // 3. 安全疊代鬆弛求解（固定上限輪數，天然免疫循環回饋迴路）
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
  }

  isPowered(x, y, z) {
    return Boolean(this.nodes.get(nKey(x, y, z))?.powered);
  }

  applyActuators(world, player, dt, onWarp = null, onMetaChanged = null) {
    if (this.warpCooldown > 0) this.warpCooldown = Math.max(0, this.warpCooldown - dt);
    const px = Math.floor(player.pos.x), py = Math.floor(player.pos.y), pz = Math.floor(player.pos.z);

    // 同步光束門禁閘門開關狀態
    for (const node of this.nodes.values()) {
      if (node.b === B.BeamGate) {
        const wantMeta = node.powered ? 4 : 0;
        if ((world.getMeta(node.x, node.y, node.z) & 4) !== wantMeta) {
          world.setMeta(node.x, node.y, node.z, wantMeta);
          onMetaChanged?.(node.x, node.y, node.z, wantMeta);
        }
      }
    }

    // 浮力升降台：站在上方 6 格內穩定抬升
    for (let dy = 0; dy <= 6; dy++) {
      if (world.get(px, py - dy, pz) === B.LevitationPad && this.isPowered(px, py - dy, pz)) {
        player.vy = 5.4;
        player.grounded = false;
        player.fallStartY = player.pos.y;
        break;
      }
    }

    // 共鳴傳送陣：站立其上瞬移至最近另一個供能的傳送陣
    if (this.warpCooldown <= 0 && world.get(px, py, pz) === B.WarpPad && this.isPowered(px, py, pz)) {
      let best = null, bestDist = Infinity;
      for (const node of this.nodes.values()) {
        if (node.b !== B.WarpPad || !node.powered) continue;
        if (node.x === px && node.y === py && node.z === pz) continue;
        const d = Math.hypot(node.x - px, node.y - py, node.z - pz);
        if (d < 64 && d < bestDist) {
          bestDist = d;
          best = node;
        }
      }
      if (best) {
        player.pos = { x: best.x + 0.5, y: best.y + 0.65, z: best.z + 0.5 };
        player.vy = 0;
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
