// WebGL 2 分級原創光影渲染器：Low/Medium/High/Ultra、大氣 Sky Dome＋雙月極光、風格化水體、1024×1024 PCF 陰影、Bloom＋God Rays＋ACES。
import { SIZE, HEIGHT, SEA } from './constants.js';
import { POS_SCALE } from './mesh.js';
import { buildAtlases } from './textures.js';
import { SHADER_PRESETS, buildMainShaders, buildSkyShaders, buildShadowShaders, buildPostShaders } from './shaders.js';

export const SKY = [.72, .83, .86];
const SHADOW_RES = 2048;

const HIGHLIGHT_EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];

export function highlight(h, out = new Float32Array(72), box = null) {
  const pad = 0.003;
  const x0 = (box ? box[0] : 0) - pad, y0 = (box ? box[1] : 0) - pad, z0 = (box ? box[2] : 0) - pad;
  const x1 = (box ? box[3] : 1) + pad, y1 = (box ? box[4] : 1) + pad, z1 = (box ? box[5] : 1) + pad;
  const p = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
  for (let i = 0; i < HIGHLIGHT_EDGES.length; i++) {
    const k = HIGHLIGHT_EDGES[i] * 3;
    out[i * 3] = p[k] + h.x;
    out[i * 3 + 1] = p[k + 1] + h.y;
    out[i * 3 + 2] = p[k + 2] + h.z;
  }
  return out;
}

function crackTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 32);
  const segs = [
    [[14, 16, 18, 14], [16, 14, 16, 19]],
    [[10, 14, 18, 18], [16, 10, 14, 21], [15, 16, 22, 13]],
    [[8, 12, 20, 19], [16, 7, 13, 24], [15, 16, 25, 11], [11, 18, 8, 24]],
    [[6, 10, 22, 21], [17, 5, 12, 26], [15, 16, 27, 9], [11, 18, 6, 26], [19, 17, 25, 25]],
    [[4, 8, 25, 22], [18, 3, 11, 28], [15, 15, 29, 7], [11, 17, 4, 28], [19, 17, 27, 27], [9, 6, 15, 13]],
    [[3, 6, 27, 24], [18, 2, 10, 30], [14, 15, 30, 5], [10, 17, 3, 29], [20, 16, 29, 28], [7, 4, 15, 14], [22, 12, 28, 19], [6, 19, 14, 24]],
    [[2, 4, 29, 26], [19, 1, 9, 31], [13, 14, 31, 3], [9, 16, 2, 30], [20, 15, 30, 29], [5, 2, 15, 15], [22, 11, 30, 19], [4, 18, 15, 26], [14, 22, 22, 30], [24, 3, 20, 12]],
    [[1, 2, 30, 28], [20, 0, 8, 32], [12, 13, 32, 2], [8, 15, 1, 31], [20, 14, 31, 30], [3, 1, 15, 16], [22, 10, 31, 20], [2, 17, 16, 28], [13, 21, 23, 31], [25, 1, 19, 13], [4, 9, 13, 7], [16, 25, 12, 31]],
  ];
  for (let st = 0; st < 8; st++) {
    const ox = st * 32;
    ctx.fillStyle = `rgba(10, 18, 18, ${(0.10 + st * 0.045).toFixed(2)})`;
    ctx.fillRect(ox, 0, 32, 32);
    ctx.lineCap = 'square';
    ctx.strokeStyle = 'rgba(245, 250, 245, 0.35)';
    ctx.lineWidth = 2.2;
    for (const [x0, y0, x1, y1] of segs[st]) {
      ctx.beginPath();
      ctx.moveTo(ox + x0, y0);
      ctx.lineTo(ox + x1, y1);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(12, 18, 20, 0.92)';
    ctx.lineWidth = 1.6;
    for (const [x0, y0, x1, y1] of segs[st]) {
      ctx.beginPath();
      ctx.moveTo(ox + x0, y0);
      ctx.lineTo(ox + x1, y1);
      ctx.stroke();
    }
  }
  return c;
}

const CRACK_FACES = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
];

function crackGeometry(h, box, stage, out = new Float32Array(180)) {
  const pad = 0.004;
  const x0 = h.x + (box ? box[0] : 0) - pad, y0 = h.y + (box ? box[1] : 0) - pad, z0 = h.z + (box ? box[2] : 0) - pad;
  const x1 = h.x + (box ? box[3] : 1) + pad, y1 = h.y + (box ? box[4] : 1) + pad, z1 = h.z + (box ? box[5] : 1) + pad;
  const u0 = (stage + 0.02) / 8, u1 = (stage + 0.98) / 8;
  const v0 = 0.02, v1 = 0.98;
  const uvQuad = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
  const tris = [0, 1, 2, 0, 2, 3];
  let idx = 0;
  for (let f = 0; f < 6; f++) {
    const face = CRACK_FACES[f];
    for (let k = 0; k < 6; k++) {
      const qi = tris[k];
      const q = face[qi];
      out[idx++] = q[0] ? x1 : x0;
      out[idx++] = q[1] ? y1 : y0;
      out[idx++] = q[2] ? z1 : z0;
      out[idx++] = uvQuad[qi][0];
      out[idx++] = uvQuad[qi][1];
    }
  }
  return out;
}

const SKY_STOPS = [
  [0.00, [0.96, 0.58, 0.40], 0.56],
  [0.08, [0.92, 0.76, 0.68], 0.84],
  [0.16, [0.72, 0.86, 0.91], 0.96],
  [0.25, [0.70, 0.87, 0.93], 1.00],
  [0.36, [0.74, 0.86, 0.89], 0.94],
  [0.45, [0.94, 0.66, 0.48], 0.76],
  [0.50, [0.90, 0.44, 0.46], 0.52],
  [0.58, [0.14, 0.16, 0.30], 0.30],
  [0.75, [0.05, 0.09, 0.19], 0.24],
  [0.92, [0.14, 0.16, 0.30], 0.30],
  [1.00, [0.96, 0.58, 0.40], 0.56],
];

const DIM_SKY_STOPS = {
  overworld: SKY_STOPS,
  aetheris: [
    [0.00, [0.98, 0.74, 0.82], 0.66],
    [0.15, [0.74, 0.93, 0.96], 0.96],
    [0.35, [0.76, 0.94, 0.97], 1.00],
    [0.48, [0.98, 0.72, 0.84], 0.70],
    [0.62, [0.18, 0.30, 0.48], 0.38],
    [0.78, [0.12, 0.26, 0.42], 0.34],
    [0.92, [0.24, 0.34, 0.54], 0.42],
    [1.00, [0.98, 0.74, 0.82], 0.66],
  ],
  pyroclasm: [
    [0.00, [0.52, 0.16, 0.08], 0.30],
    [0.25, [0.76, 0.28, 0.11], 0.36],
    [0.50, [0.52, 0.16, 0.08], 0.30],
    [0.75, [0.28, 0.07, 0.06], 0.26],
    [1.00, [0.52, 0.16, 0.08], 0.30],
  ],
  astral_rift: [
    [0.00, [0.14, 0.13, 0.32], 0.28],
    [0.25, [0.22, 0.16, 0.42], 0.34],
    [0.50, [0.14, 0.13, 0.32], 0.28],
    [0.75, [0.06, 0.08, 0.20], 0.22],
    [1.00, [0.14, 0.13, 0.32], 0.28],
  ],
};

export function skyState(time, dimId = 'overworld') {
  const t = ((time % 1) + 1) % 1;
  const stops = DIM_SKY_STOPS[dimId] || SKY_STOPS;
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0, l0] = stops[i], [t1, c1, l1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return {
        sky: [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k],
        daylight: l0 + (l1 - l0) * k,
      };
    }
  }
  return { sky: SKY, daylight: 1 };
}

function mulMat4(p, v, o = new Float32Array(16)) {
  o.fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++)
        o[c * 4 + r] += p[k * 4 + r] * v[c * 4 + k];
  return o;
}

function matrix(eye, d, aspect, far, fov = 70, out = null) {
  const z = [-d.x, -d.y, -d.z], l = Math.hypot(z[0], z[2]) || 1,
    x = [z[2] / l, 0, -z[0] / l],
    y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]],
    dot = (a) => a[0] * eye.x + a[1] * eye.y + a[2] * eye.z;
  const v = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1],
    f = 1 / Math.tan(fov * Math.PI / 360), near = .07,
    p = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  return mulMat4(p, v, out || new Float32Array(16));
}

function invMat4(m, inv = new Float32Array(16)) {
  inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
  let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (!det) {
    inv.set([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    return inv;
  }
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

function shadowMatrix(eye, sunDir, out = null) {
  let fx = -sunDir.x, fy = -sunDir.y, fz = -sunDir.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  const up = Math.abs(fy) > 0.96 ? [0, 0, 1] : [0, 1, 0];
  let rx = fy * up[2] - fz * up[1], ry = fz * up[0] - fx * up[2], rz = fx * up[1] - fy * up[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

  const half = 44, near = 2, far = 210;
  const texelWorld = (half * 2) / SHADOW_RES;
  const px = rx * eye.x + ry * eye.y + rz * eye.z;
  const py = ux * eye.x + uy * eye.y + uz * eye.z;
  const sx = Math.round(px / texelWorld) * texelWorld;
  const sy = Math.round(py / texelWorld) * texelWorld;
  const pz = fx * eye.x + fy * eye.y + fz * eye.z;
  const cx = rx * sx + ux * sy + fx * pz;
  const cy = ry * sx + uy * sy + fy * pz;
  const cz = rz * sx + uz * sy + fz * pz;
  const lx = cx - fx * 90, ly = cy - fy * 90, lz = cz - fz * 90;

  const v = [
    rx, ux, -fx, 0,
    ry, uy, -fy, 0,
    rz, uz, -fz, 0,
    -(rx * lx + ry * ly + rz * lz),
    -(ux * lx + uy * ly + uz * lz),
    (fx * lx + fy * ly + fz * lz),
    1,
  ];
  const invSpan = 1 / half, dz = -2 / (far - near), tz = -(far + near) / (far - near);
  const o = [invSpan, 0, 0, 0, 0, invSpan, 0, 0, 0, 0, dz, 0, 0, 0, tz, 1];
  return mulMat4(o, v, out || new Float32Array(16));
}

function billboardQuad(eye, dir, dist, size, out = new Float32Array(18)) {
  const cx = eye.x + dir.x * dist, cy = eye.y + dir.y * dist, cz = eye.z + dir.z * dist;
  const rl = Math.hypot(dir.z, dir.x) || 1;
  const rx = -dir.z / rl, rz = dir.x / rl;
  const ux = -dir.y * rz, uy = dir.x * rz - dir.z * rx, uz = dir.y * rx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  const sx = rx * size, sz = rz * size;
  const vx = (ux / ul) * size, vy = (uy / ul) * size, vz = (uz / ul) * size;
  out[0] = cx - sx - vx; out[1] = cy - vy; out[2] = cz - sz - vz;
  out[3] = cx + sx - vx; out[4] = cy - vy; out[5] = cz + sz - vz;
  out[6] = cx + sx + vx; out[7] = cy + vy; out[8] = cz + sz + vz;
  out[9] = cx - sx - vx; out[10] = cy - vy; out[11] = cz - sz - vz;
  out[12] = cx + sx + vx; out[13] = cy + vy; out[14] = cz + sz + vz;
  out[15] = cx - sx + vx; out[16] = cy + vy; out[17] = cz - sz + vz;
  return out;
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const val = (gx, gy) => {
    let h = Math.imul(gx & 7, 374761393) ^ Math.imul(gy & 7, 668265263) ^ 4242;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (u) => u * u * (3 - 2 * u);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const gx = x / 4, gy = y / 4;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      const u = sm(gx - ix), v = sm(gy - iy);
      const n = (val(ix, iy) * (1 - u) + val(ix + 1, iy) * u) * (1 - v)
              + (val(ix, iy + 1) * (1 - u) + val(ix + 1, iy + 1) * u) * v;
      if (n > 0.56) {
        const a = Math.min(0.82, (n - 0.56) * 2.4);
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function cloudQuad(cx, cz, y, half, uOff, vOff, out = new Float32Array(30)) {
  out[0] = cx - half; out[1] = y; out[2] = cz - half; out[3] = uOff;     out[4] = vOff;
  out[5] = cx + half; out[6] = y; out[7] = cz - half; out[8] = uOff + 2; out[9] = vOff;
  out[10] = cx + half; out[11] = y; out[12] = cz + half; out[13] = uOff + 2; out[14] = vOff + 2;
  out[15] = cx - half; out[16] = y; out[17] = cz - half; out[18] = uOff;     out[19] = vOff;
  out[20] = cx + half; out[21] = y; out[22] = cz + half; out[23] = uOff + 2; out[24] = vOff + 2;
  out[25] = cx - half; out[26] = y; out[27] = cz + half; out[28] = uOff;     out[29] = vOff + 2;
  return out;
}

function starGeometry(count = 64) {
  const data = [];
  let s = 0x517cc1b7;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const phi = rnd() * Math.PI * 2;
    const dy = 0.06 + rnd() * 0.92;
    const h = Math.sqrt(Math.max(0, 1 - dy * dy));
    const dx = Math.cos(phi) * h, dz = Math.sin(phi) * h;
    const rx = -Math.sin(phi), rz = Math.cos(phi);
    const ux = -dy * rz, uy = h, uz = dy * rx;
    const sz = 0.0026 + rnd() * 0.0022;
    const b = 0.68 + rnd() * 0.32;
    const tint = rnd();
    const cr = tint < 0.2 ? b * 0.85 : b;
    const cg = tint < 0.2 ? b * 0.92 : tint > 0.8 ? b * 0.93 : b;
    const cb = tint > 0.8 ? b * 0.80 : b;
    const pushV = (sx, su) => {
      data.push(dx + rx * sx + ux * su, dy + uy * su, dz + rz * sx + uz * su, cr, cg, cb);
    };
    pushV(-sz, -sz); pushV(sz, -sz); pushV(sz, sz);
    pushV(-sz, -sz); pushV(sz, sz);  pushV(-sz, sz);
  }
  return new Float32Array(data);
}

function computeFog(r, fogMode, underwater) {
  if (underwater === true) return [2, 24];
  if (fogMode === 'off') return [9999, 10000];
  if (fogMode === 'normal') return [Math.max(16, r * 16 * 0.65), r * 16 + 8];
  return [Math.max(24, r * 16 * 0.88), r * 16 + 22];
}

function uploadBucket(g, m, ox, oz) {
  if (!m || !m.indices.length) return { vao: null, buffers: [], count: 0, bounds: null, bytes: 0, indexType: g.UNSIGNED_SHORT };
  const vao = g.createVertexArray(), buffers = [];
  g.bindVertexArray(vao);
  const vertCount = Math.floor(m.positions.length / 3);
  let lightArr = m.light;
  if (!lightArr || lightArr.length < vertCount * 4) {
    lightArr = new Uint8Array(vertCount * 4);
    for (let i = 0; i < vertCount; i++) lightArr[i * 4] = 255;
  }
  const spec = [
    [0, m.positions, 3, g.SHORT, false],
    [1, m.uv, 2, g.UNSIGNED_BYTE, false],
    [2, m.colors, 3, g.UNSIGNED_BYTE, true],
    [3, lightArr, 4, g.UNSIGNED_BYTE, true],
  ];
  for (const [loc, arr, n, type, norm] of spec) {
    const b = g.createBuffer();
    buffers.push(b);
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.bufferData(g.ARRAY_BUFFER, arr, g.STATIC_DRAW);
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, n, type, norm, 0, 0);
  }
  const b = g.createBuffer();
  buffers.push(b);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b);
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.indices, g.STATIC_DRAW);
  g.bindVertexArray(null);

  let bounds;
  if (Array.isArray(m.bounds) && m.bounds.length === 6) {
    bounds = [m.bounds[0] + ox, m.bounds[1], m.bounds[2] + oz, m.bounds[3] + ox, m.bounds[4], m.bounds[5] + oz];
  } else {
    bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.positions.length; i += 3) {
      const vx = m.positions[i] * POS_SCALE + ox, vy = m.positions[i + 1] * POS_SCALE, vz = m.positions[i + 2] * POS_SCALE + oz;
      if (vx < bounds[0]) bounds[0] = vx;
      if (vy < bounds[1]) bounds[1] = vy;
      if (vz < bounds[2]) bounds[2] = vz;
      if (vx > bounds[3]) bounds[3] = vx;
      if (vy > bounds[4]) bounds[4] = vy;
      if (vz > bounds[5]) bounds[5] = vz;
    }
  }
  return {
    vao,
    buffers,
    count: m.indices.length,
    indexType: m.indices instanceof Uint16Array ? g.UNSIGNED_SHORT : g.UNSIGNED_INT,
    bounds,
    bytes: m.positions.byteLength + m.uv.byteLength + m.colors.byteLength + lightArr.byteLength + m.indices.byteLength,
  };
}

function freeBucket(g, b) {
  if (!b) return;
  for (const buf of b.buffers) g.deleteBuffer(buf);
  if (b.vao) g.deleteVertexArray(b.vao);
}

export class Renderer {
  canvas;
  name = 'WebGL 2';
  active = true;
  g;
  preset = 'high';
  program = null;
  skyProgram = null;
  shadowProgram = null;
  bloomProgram = null;
  compProgram = null;
  tex;
  emissiveTex;
  materialTex;
  cloudTex;
  crackTex;
  dummyTex;
  dummyShadowTex = null;
  tileSize = 32;
  chunks = new Map();
  line;
  lineBuffer;
  crackVao;
  crackBuf;
  cloudVao;
  cloudBuffer;
  starVao;
  starBuffer;
  starVertCount = 0;
  extraVao;
  extraPosBuf;
  extraColBuf;
  vmVao;
  vmPosBuf;
  vmColBuf;
  decalVao;
  decalPosBuf;
  decalColBuf;
  shadowCasterVao;
  shadowCasterBuf;
  dropVao;
  dropPosBuf;
  dropUvBuf;
  dropColBuf;
  dropLightBuf;
  dropIdxBuf;
  emptyVao;
  shadowFbo = null;
  shadowTex = null;
  postFbo = null;
  postColorTex = null;
  postDepthRb = null;
  bloomFbo = null;
  bloomTex = null;
  postW = 0;
  postH = 0;
  loc = {};
  skyLoc = {};
  shLoc = {};
  bloomLoc = {};
  compLoc = {};
  _vp = new Float32Array(16);
  _invVp = new Float32Array(16);
  _lightVp = new Float32Array(16);
  _ident = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  _billboard = new Float32Array(18);
  _cloud = new Float32Array(30);
  _hl = new Float32Array(72);
  _crack = new Float32Array(180);
  _planes = Array.from({ length: 6 }, () => new Float32Array(4));
  _dynCap = new Map();
  _shadowDirty = true;
  _shadowMeta = null;

  constructor(canvas, opts = null) {
    this.canvas = canvas;
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'default' });
    if (!g) throw Error('此裝置無法建立 WebGL 2。請開啟瀏覽器硬體加速。');
    this.g = g;
    this.init(opts);
  }

  _uploadDynBuf(target, buf, data) {
    const g = this.g;
    g.bindBuffer(target, buf);
    const need = data.byteLength;
    const curCap = this._dynCap.get(buf) || 0;
    if (need <= curCap) {
      g.bufferSubData(target, 0, data);
    } else {
      const nextCap = Math.max(need, curCap > 0 ? curCap * 2 : need);
      if (nextCap > need) {
        g.bufferData(target, nextCap, g.DYNAMIC_DRAW);
        g.bufferSubData(target, 0, data);
      } else {
        g.bufferData(target, data, g.DYNAMIC_DRAW);
      }
      this._dynCap.set(buf, nextCap);
    }
  }

  compileProgram(vsSrc, fsSrc) {
    const g = this.g;
    let vs = null, fs = null, p = null;
    try {
      const compile = (type, s) => {
        const sh = g.createShader(type);
        g.shaderSource(sh, s);
        g.compileShader(sh);
        if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
          const msg = g.getShaderInfoLog(sh) || 'shader';
          g.deleteShader(sh);
          throw Error(msg);
        }
        return sh;
      };
      vs = compile(g.VERTEX_SHADER, vsSrc);
      fs = compile(g.FRAGMENT_SHADER, fsSrc);
      p = g.createProgram();
      g.attachShader(p, vs);
      g.attachShader(p, fs);
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) {
        const msg = g.getProgramInfoLog(p) || 'link';
        throw Error(msg);
      }
      g.deleteShader(vs);
      g.deleteShader(fs);
      return p;
    } catch (err) {
      if (p) g.deleteProgram(p);
      if (vs) g.deleteShader(vs);
      if (fs) g.deleteShader(fs);
      throw err;
    }
  }

  init(opts = null) {
    const g = this.g;
    this._dynCap.clear();
    const mkAtlasTex = () => {
      const tx = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tx);
      for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return tx;
    };

    this.tex = mkAtlasTex();
    this.emissiveTex = mkAtlasTex();
    this.materialTex = mkAtlasTex();

    this.dummyTex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.dummyTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);

    this.dummyShadowTex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.dummyShadowTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, 1, 1, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
    const tmpFbo = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, tmpFbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.dummyShadowTex, 0);
    g.clearDepth(1.0);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.deleteFramebuffer(tmpFbo);

    if (!opts?.deferAtlas) {
      this.setAtlases(buildAtlases());
    }

    this.cloudTex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.cloudTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cloudTexture());
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT);

    this.crackTex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.crackTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, crackTexture());
    for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);

    // 附屬著色器（Sky Dome、Shadow Depth、Bloom/ACES）
    const skyS = buildSkyShaders();
    this.skyProgram = this.compileProgram(skyS.vs, skyS.fs);
    this.skyLoc = {
      invVP: g.getUniformLocation(this.skyProgram, 'uInvVP'),
      eye: g.getUniformLocation(this.skyProgram, 'uEye'),
      sunDir: g.getUniformLocation(this.skyProgram, 'uSunDir'),
      skyColor: g.getUniformLocation(this.skyProgram, 'uSkyColor'),
      daylight: g.getUniformLocation(this.skyProgram, 'uDaylight'),
      time: g.getUniformLocation(this.skyProgram, 'uTime'),
      aurora: g.getUniformLocation(this.skyProgram, 'uAurora'),
      lightning: g.getUniformLocation(this.skyProgram, 'uLightning'),
      dimId: g.getUniformLocation(this.skyProgram, 'uDimId'),
      worldTime: g.getUniformLocation(this.skyProgram, 'uWorldTime'),
      rainMist: g.getUniformLocation(this.skyProgram, 'uRainMist'),
    };

    const shS = buildShadowShaders();
    this.shadowProgram = this.compileProgram(shS.vs, shS.fs);
    g.useProgram(this.shadowProgram);
    g.uniform1i(g.getUniformLocation(this.shadowProgram, 'tex'), 0);
    this.shLoc = {
      lightVP: g.getUniformLocation(this.shadowProgram, 'uLightVP'),
      origin: g.getUniformLocation(this.shadowProgram, 'uOrigin'),
      posScale: g.getUniformLocation(this.shadowProgram, 'uPosScale'),
      packUV: g.getUniformLocation(this.shadowProgram, 'uPackUV'),
      tileSize: g.getUniformLocation(this.shadowProgram, 'uTileSize'),
    };

    const postS = buildPostShaders();
    this.bloomProgram = this.compileProgram(postS.vs, postS.fsBloom);
    g.useProgram(this.bloomProgram);
    g.uniform1i(g.getUniformLocation(this.bloomProgram, 'uSceneTex'), 4);
    this.bloomLoc = { texel: g.getUniformLocation(this.bloomProgram, 'uTexel') };

    this.compProgram = this.compileProgram(postS.vs, postS.fsComp);
    g.useProgram(this.compProgram);
    g.uniform1i(g.getUniformLocation(this.compProgram, 'uSceneTex'), 4);
    g.uniform1i(g.getUniformLocation(this.compProgram, 'uBloomTex'), 5);
    this.compLoc = {
      sunScreen: g.getUniformLocation(this.compProgram, 'uSunScreen'),
      godRays: g.getUniformLocation(this.compProgram, 'uGodRays'),
      underwater: g.getUniformLocation(this.compProgram, 'uUnderwater'),
      time: g.getUniformLocation(this.compProgram, 'uTime'),
    };

    this.emptyVao = g.createVertexArray();
    if (!opts?.deferPreset) {
      this.setPreset(this.preset);
    }

    g.enable(g.DEPTH_TEST);
    g.enable(g.CULL_FACE);
    g.clearColor(...SKY, 1);

    this.line = g.createVertexArray();
    this.lineBuffer = g.createBuffer();
    g.bindVertexArray(this.line);
    g.bindBuffer(g.ARRAY_BUFFER, this.lineBuffer);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);

    this.crackVao = g.createVertexArray();
    this.crackBuf = g.createBuffer();
    g.bindVertexArray(this.crackVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.crackBuf);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 20, 0);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1, 2, g.FLOAT, false, 20, 12);

    this.cloudVao = g.createVertexArray();
    this.cloudBuffer = g.createBuffer();
    g.bindVertexArray(this.cloudVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.cloudBuffer);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 20, 0);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1, 2, g.FLOAT, false, 20, 12);

    const stars = starGeometry(64);
    this.starVertCount = stars.length / 6;
    this.starVao = g.createVertexArray();
    this.starBuffer = g.createBuffer();
    g.bindVertexArray(this.starVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.starBuffer);
    g.bufferData(g.ARRAY_BUFFER, stars, g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0);
    g.enableVertexAttribArray(2);
    g.vertexAttribPointer(2, 3, g.FLOAT, false, 24, 12);

    const mkPosColVao = () => {
      const vao = g.createVertexArray();
      const posBuf = g.createBuffer();
      const colBuf = g.createBuffer();
      g.bindVertexArray(vao);
      g.bindBuffer(g.ARRAY_BUFFER, posBuf);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
      g.bindBuffer(g.ARRAY_BUFFER, colBuf);
      g.enableVertexAttribArray(2);
      g.vertexAttribPointer(2, 3, g.FLOAT, false, 0, 0);
      return { vao, posBuf, colBuf };
    };
    const ext = mkPosColVao();
    this.extraVao = ext.vao;
    this.extraPosBuf = ext.posBuf;
    this.extraColBuf = ext.colBuf;
    const vm = mkPosColVao();
    this.vmVao = vm.vao;
    this.vmPosBuf = vm.posBuf;
    this.vmColBuf = vm.colBuf;
    const dec = mkPosColVao();
    this.decalVao = dec.vao;
    this.decalPosBuf = dec.posBuf;
    this.decalColBuf = dec.colBuf;

    this.shadowCasterVao = g.createVertexArray();
    this.shadowCasterBuf = g.createBuffer();
    g.bindVertexArray(this.shadowCasterVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.shadowCasterBuf);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);

    this.dropVao = g.createVertexArray();
    this.dropPosBuf = g.createBuffer();
    this.dropUvBuf = g.createBuffer();
    this.dropColBuf = g.createBuffer();
    this.dropLightBuf = g.createBuffer();
    this.dropIdxBuf = g.createBuffer();
    g.bindVertexArray(this.dropVao);
    g.bindBuffer(g.ARRAY_BUFFER, this.dropPosBuf);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ARRAY_BUFFER, this.dropUvBuf);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(1, 2, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ARRAY_BUFFER, this.dropColBuf);
    g.enableVertexAttribArray(2);
    g.vertexAttribPointer(2, 3, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ARRAY_BUFFER, this.dropLightBuf);
    g.enableVertexAttribArray(3);
    g.vertexAttribPointer(3, 4, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.dropIdxBuf);
    g.bindVertexArray(null);
  }

  freeShadowResources() {
    const g = this.g;
    if (this.shadowFbo) { g.deleteFramebuffer(this.shadowFbo); this.shadowFbo = null; }
    if (this.shadowTex) { g.deleteTexture(this.shadowTex); this.shadowTex = null; }
  }

  freePostResources() {
    const g = this.g;
    if (this.postFbo) { g.deleteFramebuffer(this.postFbo); this.postFbo = null; }
    if (this.postColorTex) { g.deleteTexture(this.postColorTex); this.postColorTex = null; }
    if (this.postDepthRb) { g.deleteRenderbuffer(this.postDepthRb); this.postDepthRb = null; }
    if (this.bloomFbo) { g.deleteFramebuffer(this.bloomFbo); this.bloomFbo = null; }
    if (this.bloomTex) { g.deleteTexture(this.bloomTex); this.bloomTex = null; }
    this.postW = 0;
    this.postH = 0;
  }

  ensureShadowResources() {
    if (this.shadowFbo) return true;
    const g = this.g;
    const tex = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, SHADOW_RES, SHADOW_RES, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
    const fbo = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, tex, 0);
    g.drawBuffers([g.NONE]);
    g.readBuffer(g.NONE);
    const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    if (!ok) {
      g.deleteFramebuffer(fbo);
      g.deleteTexture(tex);
      return false;
    }
    this.shadowFbo = fbo;
    this.shadowTex = tex;
    return true;
  }

  ensurePostResources(w, h) {
    if (this.postFbo && this.postW === w && this.postH === h) return true;
    this.freePostResources();
    const g = this.g;
    const hasFloat = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'));
    const attempts = hasFloat ? [true, false] : [false];
    for (const hdr of attempts) {
      const intFmt = hdr ? g.RGBA16F : g.RGBA8;
      const type = hdr ? g.HALF_FLOAT : g.UNSIGNED_BYTE;
      const mkCol = (cw, ch) => {
        const tx = g.createTexture();
        g.bindTexture(g.TEXTURE_2D, tx);
        g.texImage2D(g.TEXTURE_2D, 0, intFmt, cw, ch, 0, g.RGBA, type, null);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
        return tx;
      };
      const sceneTex = mkCol(w, h);
      const rb = g.createRenderbuffer();
      g.bindRenderbuffer(g.RENDERBUFFER, rb);
      g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, w, h);
      const pf = g.createFramebuffer();
      g.bindFramebuffer(g.FRAMEBUFFER, pf);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sceneTex, 0);
      g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb);
      const ok1 = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;

      const bw = Math.max(1, Math.floor(w / 4)), bh = Math.max(1, Math.floor(h / 4));
      const bTex = mkCol(bw, bh);
      const bf = g.createFramebuffer();
      g.bindFramebuffer(g.FRAMEBUFFER, bf);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, bTex, 0);
      const ok2 = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;

      g.bindFramebuffer(g.FRAMEBUFFER, null);
      if (ok1 && ok2) {
        this.postFbo = pf;
        this.postColorTex = sceneTex;
        this.postDepthRb = rb;
        this.bloomFbo = bf;
        this.bloomTex = bTex;
        this.postW = w;
        this.postH = h;
        return true;
      }
      g.deleteFramebuffer(pf); g.deleteTexture(sceneTex); g.deleteRenderbuffer(rb);
      g.deleteFramebuffer(bf); g.deleteTexture(bTex);
    }
    return false;
  }

  setPreset(preset) {
    const clean = SHADER_PRESETS.includes(preset) ? preset : 'low';
    this.preset = clean;
    const g = this.g;
    if (g.isContextLost?.()) return;
    if (this.program) {
      g.deleteProgram(this.program);
      this.program = null;
    }
    const mainS = buildMainShaders(clean);
    const p = this.compileProgram(mainS.vs, mainS.fs);
    this.program = p;
    g.useProgram(p);
    g.uniform1i(g.getUniformLocation(p, 'tex'), 0);
    g.uniform1i(g.getUniformLocation(p, 'uEmissiveTex'), 1);
    g.uniform1i(g.getUniformLocation(p, 'uMaterialTex'), 2);
    const shLoc = g.getUniformLocation(p, 'uShadowMap');
    if (shLoc) g.uniform1i(shLoc, 3);
    this.loc = {
      matrix: g.getUniformLocation(p, 'vp'),
      eye: g.getUniformLocation(p, 'eye'),
      origin: g.getUniformLocation(p, 'uOrigin'),
      posScale: g.getUniformLocation(p, 'uPosScale'),
      packUV: g.getUniformLocation(p, 'uPackUV'),
      tileSize: g.getUniformLocation(p, 'uTileSize'),
      fog: g.getUniformLocation(p, 'fog'),
      mode: g.getUniformLocation(p, 'mode'),
      daylight: g.getUniformLocation(p, 'daylight'),
      sky: g.getUniformLocation(p, 'sky'),
      flatColor: g.getUniformLocation(p, 'flatColor'),
      time: g.getUniformLocation(p, 'uTime'),
      sea: g.getUniformLocation(p, 'uSea'),
      sunDir: g.getUniformLocation(p, 'uSunDir'),
      seasonTint: g.getUniformLocation(p, 'uSeasonTint'),
      lightning: g.getUniformLocation(p, 'uLightning'),
      rainMist: g.getUniformLocation(p, 'uRainMist'),
      lightVP: g.getUniformLocation(p, 'uLightVP'),
      wind: g.getUniformLocation(p, 'uWind'),
      shadowEnabled: g.getUniformLocation(p, 'uShadowEnabled'),
      dimAmbient: g.getUniformLocation(p, 'uDimAmbient'),
      nightVision: g.getUniformLocation(p, 'uNightVision'),
      heldLightPos: g.getUniformLocation(p, 'uHeldLightPos'),
      heldLightCol: g.getUniformLocation(p, 'uHeldLightCol'),
      compLightPos: g.getUniformLocation(p, 'uCompLightPos'),
      compLightCol: g.getUniformLocation(p, 'uCompLightCol'),
    };
    const tier = SHADER_PRESETS.indexOf(clean);
    this._shadowDirty = true;
    this._shadowMeta = null;
    if (tier >= 2) this.ensureShadowResources();
    else this.freeShadowResources();
    if (tier < 3) this.freePostResources();
  }

  setAtlases(atlases) {
    if (!atlases) return;
    const g = this.g;
    if (g.isContextLost?.()) return;
    this.tileSize = Number(atlases.tileSize) || 32;
    if (atlases.albedo) {
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, this.tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.albedo);
    }
    if (atlases.emissive) {
      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, this.emissiveTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.emissive);
    }
    if (atlases.material) {
      g.activeTexture(g.TEXTURE2);
      g.bindTexture(g.TEXTURE_2D, this.materialTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, atlases.material);
    }
    g.activeTexture(g.TEXTURE0);
  }

  restore(opts = null) {
    this.chunks.clear();
    this.program = null;
    this._shadowDirty = true;
    this._shadowMeta = null;
    this.freeShadowResources();
    this.freePostResources();
    this.init(opts);
  }

  resize(w, h, r) {
    if (this.g.isContextLost?.()) return;
    this.canvas.width = Math.max(1, Math.round(w * r));
    this.canvas.height = Math.max(1, Math.round(h * r));
    this.g.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  put(k, m) {
    if (this.g.isContextLost?.()) return;
    this.remove(k);
    const [cx, cz] = k.split(',').map(Number);
    const ox = (m.cx ?? cx) * SIZE, oz = (m.cz ?? cz) * SIZE;
    const opaque = uploadBucket(this.g, m.opaque, ox, oz);
    const water = uploadBucket(this.g, m.water, ox, oz);
    this.chunks.set(k, { ox, oz, opaque, water, bytes: opaque.bytes + water.bytes });
    this._shadowDirty = true;
  }

  remove(k) {
    const c = this.chunks.get(k);
    if (!c) return;
    freeBucket(this.g, c.opaque);
    freeBucket(this.g, c.water);
    this.chunks.delete(k);
    this._shadowDirty = true;
  }

  draw(eye, d, h, r, fov = 70, time = 0.25, cloudSec = 0, fogMode = 'far', underwater = false, extraGeom = null, env = null) {
    const g = this.g;
    if (g.isContextLost?.()) return { calls: 0, triangles: 0, bytes: 0, chunks: 0 };
    const tier = SHADER_PRESETS.indexOf(this.preset);
    const dimCfg = env?.dim ?? null;
    const hasSun = dimCfg ? dimCfg.hasSun !== false : true;
    const cloudY = dimCfg?.cloudY ?? (HEIGHT - 16);
    const dimName = dimCfg?.id || 'overworld';
    const { sky: baseSky, daylight: baseDaylight } = skyState(time, dimName);
    const lightning = Math.max(0, Math.min(1, Number(env?.lightning) || 0));
    const rainMist = Math.max(0, Math.min(1, Number(env?.rainMist) || 0));
    const seasonTint = env?.season?.tint ?? [1, 1, 1];
    const auroraStrength = env?.aurora ?? dimCfg?.aurora ?? 0.65;

    let sky = underwater === true ? [0.09, 0.32, 0.42] : [...baseSky];
    let daylight = baseDaylight;
    if (underwater !== true && !hasSun) {
      daylight = dimName === 'pyroclasm' ? Math.max(0.28, baseDaylight) : Math.max(0.22, baseDaylight);
    }
    if (underwater !== true && lightning > 0) {
      sky = [Math.min(1, sky[0] + lightning * 0.45), Math.min(1, sky[1] + lightning * 0.5), Math.min(1, sky[2] + lightning * 0.65)];
    }
    let fogRange = computeFog(r, fogMode, underwater);
    const playerSky = env?.playerSkyLight ?? 15;
    if (underwater !== true && (!dimCfg || dimCfg.id === 'overworld') && eye.y < 42 && playerSky < 5) {
      const caveBlend = Math.min(1, Math.max(0, (42 - eye.y) / 14)) * Math.min(1, Math.max(0, (5 - playerSky) / 5));
      const caveSky = [0.04, 0.05, 0.08];
      sky = [
        sky[0] + (caveSky[0] - sky[0]) * caveBlend,
        sky[1] + (caveSky[1] - sky[1]) * caveBlend,
        sky[2] + (caveSky[2] - sky[2]) * caveBlend,
      ];
      daylight = baseDaylight + (0.28 - baseDaylight) * caveBlend;
      if (fogMode !== 'off') {
        fogRange = [
          fogRange[0] + (14 - fogRange[0]) * caveBlend,
          fogRange[1] + (54 - fogRange[1]) * caveBlend,
        ];
      }
    }

    const far = Math.max(340, r * 16 + 144);
    const vp = matrix(eye, d, this.canvas.width / this.canvas.height, far, fov, this._vp);
    const planes = this._planes;
    let pi = 0;
    for (let j = 0; j < 3; j++) {
      for (const sign of [-1, 1]) {
        const pl = planes[pi++];
        pl[0] = vp[3] + sign * vp[j];
        pl[1] = vp[7] + sign * vp[4 + j];
        pl[2] = vp[11] + sign * vp[8 + j];
        pl[3] = vp[15] + sign * vp[12 + j];
      }
    }
    const period = 20 * Math.PI;
    const tWrap = Number.isFinite(cloudSec) ? ((cloudSec % period) + period) % period : 0;

    const skyDist = Math.min(far * 0.72, 260);
    const theta = time * Math.PI * 2;
    const sl = Math.hypot(Math.cos(theta), Math.sin(theta), 0.42);
    const sunDir = hasSun
      ? { x: Math.cos(theta) / sl, y: Math.sin(theta) / sl, z: 0.42 / sl }
      : { x: 0, y: -1, z: 0 };
    const moonDir = { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z };

    let calls = 0, triangles = 0, bytes = 0;

    // 避免 shadow / post FBO 貼圖同時綁在取樣單元產生 Feedback loop
    g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, this.dummyShadowTex || this.dummyTex);
    g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, this.dummyTex);
    g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, this.dummyTex);

    // 0. High/Ultra：2048×2048 太陽單級聯深度陰影貼圖 Pass（位移／地形／日角／玩家動態變動才重繪）
    const canShadow = hasSun && tier >= 2 && sunDir.y > 0.04 && (playerSky > 1 || eye.y > 24) && this.ensureShadowResources();
    const shadowFade = canShadow ? Math.min(1, (sunDir.y - 0.04) / 0.14) : 0;
    const shadowActive = shadowFade > 0.01;
    let lightVP = null;
    if (shadowActive) {
      const ss = this._shadowMeta;
      const chg = env?.worldChanges ?? -1;
      const dynShadowKey = env?.shadowCastersKey ?? '';
      const shadowCasters = extraGeom?.shadowCasters;
      const sunDot = ss ? (sunDir.x * ss.sx + sunDir.y * ss.sy + sunDir.z * ss.sz) : 0;
      const moved = ss ? Math.hypot(eye.x - ss.ex, eye.y - ss.ey, eye.z - ss.ez) : 999;
      if (this._shadowDirty || !ss || moved > 0.25 || sunDot < 0.999992 || chg !== ss.chg || dynShadowKey !== ss.dynShadowKey) {
        lightVP = shadowMatrix(eye, sunDir, this._lightVp);
        this._shadowMeta = { ex: eye.x, ey: eye.y, ez: eye.z, sx: sunDir.x, sy: sunDir.y, sz: sunDir.z, chg, dynShadowKey };
        this._shadowDirty = false;
        g.bindFramebuffer(g.FRAMEBUFFER, this.shadowFbo);
        g.viewport(0, 0, SHADOW_RES, SHADOW_RES);
        g.clear(g.DEPTH_BUFFER_BIT);
        g.useProgram(this.shadowProgram);
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, this.tex);
        g.uniformMatrix4fv(this.shLoc.lightVP, false, lightVP);
        g.uniform1f(this.shLoc.posScale, POS_SCALE);
        g.uniform1i(this.shLoc.packUV, 1);
        g.uniform1f(this.shLoc.tileSize, this.tileSize);
        g.cullFace(g.BACK);
        g.enable(g.POLYGON_OFFSET_FILL);
        g.polygonOffset(1.1, 2.0);
        for (const c of this.chunks.values()) {
          if (!c.opaque.count) continue;
          if (Math.hypot(c.ox + 8 - eye.x, c.oz + 8 - eye.z) > 64) continue;
          g.uniform3f(this.shLoc.origin, c.ox, 0, c.oz);
          g.bindVertexArray(c.opaque.vao);
          g.drawElements(g.TRIANGLES, c.opaque.count, c.opaque.indexType, 0);
          calls++;
        }
        if (shadowCasters && shadowCasters.length >= 9) {
          const scPos = shadowCasters instanceof Float32Array ? shadowCasters : new Float32Array(shadowCasters);
          const scVerts = Math.floor(scPos.length / 9) * 3;
          if (scVerts > 0) {
            g.uniform3f(this.shLoc.origin, 0, 0, 0);
            g.uniform1f(this.shLoc.posScale, 1.0);
            g.uniform1i(this.shLoc.packUV, 0);
            g.disable(g.CULL_FACE);
            g.bindVertexArray(this.shadowCasterVao);
            this._uploadDynBuf(g.ARRAY_BUFFER, this.shadowCasterBuf, scPos);
            g.drawArrays(g.TRIANGLES, 0, scVerts);
            g.enable(g.CULL_FACE);
            calls++;
          }
        }
        g.disable(g.POLYGON_OFFSET_FILL);
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        g.viewport(0, 0, this.canvas.width, this.canvas.height);
      } else {
        lightVP = this._lightVp;
      }
    }

    // Ultra：離屏場景渲染至 postFbo
    const usePost = tier >= 3 && this.ensurePostResources(this.canvas.width, this.canvas.height);
    if (usePost) {
      g.bindFramebuffer(g.FRAMEBUFFER, this.postFbo);
      g.viewport(0, 0, this.postW, this.postH);
    }

    g.clearColor(sky[0], sky[1], sky[2], 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);

    // Medium+：四大維度專屬大氣／夢幻 Sky Dome
    if (tier >= 1 && underwater !== true) {
      const dimInt = dimName === 'aetheris' ? 1 : dimName === 'pyroclasm' ? 2 : dimName === 'astral_rift' ? 3 : 0;
      g.disable(g.DEPTH_TEST);
      g.depthMask(false);
      g.useProgram(this.skyProgram);
      g.uniformMatrix4fv(this.skyLoc.invVP, false, invMat4(vp, this._invVp));
      g.uniform3f(this.skyLoc.eye, eye.x, eye.y, eye.z);
      g.uniform3f(this.skyLoc.sunDir, sunDir.x, sunDir.y, sunDir.z);
      g.uniform3f(this.skyLoc.skyColor, sky[0], sky[1], sky[2]);
      g.uniform1f(this.skyLoc.daylight, daylight);
      g.uniform1f(this.skyLoc.time, tWrap);
      g.uniform1f(this.skyLoc.aurora, auroraStrength);
      g.uniform1f(this.skyLoc.lightning, lightning);
      if (this.skyLoc.dimId) g.uniform1i(this.skyLoc.dimId, dimInt);
      if (this.skyLoc.worldTime) g.uniform1f(this.skyLoc.worldTime, ((time % 1) + 1) % 1);
      if (this.skyLoc.rainMist) g.uniform1f(this.skyLoc.rainMist, rainMist);
      g.bindVertexArray(this.emptyVao);
      g.drawArrays(g.TRIANGLES, 0, 3);
      calls++;
      g.depthMask(true);
      g.enable(g.DEPTH_TEST);
    }

    g.useProgram(this.program);
    g.uniformMatrix4fv(this.loc.matrix, false, vp);
    g.uniform3f(this.loc.eye, eye.x, eye.y, eye.z);
    g.uniform2f(this.loc.fog, fogRange[0], fogRange[1]);
    g.uniform1f(this.loc.daylight, daylight);
    g.uniform3f(this.loc.sky, sky[0], sky[1], sky[2]);
    g.uniform1f(this.loc.time, tWrap);
    g.uniform1f(this.loc.tileSize, this.tileSize);
    if (this.loc.sea) g.uniform1f(this.loc.sea, dimCfg ? dimCfg.sea : SEA);
    if (this.loc.sunDir) g.uniform3f(this.loc.sunDir, sunDir.x, sunDir.y, sunDir.z);
    if (this.loc.dimAmbient) {
      const da = dimCfg?.id === 'pyroclasm'
        ? [0.24, 0.10, 0.06]
        : dimCfg?.id === 'astral_rift'
          ? [0.10, 0.14, 0.28]
          : [0.0, 0.0, 0.0];
      g.uniform3f(this.loc.dimAmbient, da[0], da[1], da[2]);
    }
    if (this.loc.seasonTint) g.uniform3f(this.loc.seasonTint, seasonTint[0], seasonTint[1], seasonTint[2]);
    if (this.loc.lightning) g.uniform1f(this.loc.lightning, lightning);
    if (this.loc.rainMist) g.uniform1f(this.loc.rainMist, rainMist);
    if (this.loc.wind) g.uniform1f(this.loc.wind, 1.0 + rainMist * 1.4);
    if (this.loc.shadowEnabled) g.uniform1f(this.loc.shadowEnabled, shadowFade);
    if (this.loc.nightVision) g.uniform1f(this.loc.nightVision, Math.max(0, Math.min(1, Number(env?.nightVision) || 0)));
    const hl = env?.heldLight;
    if (this.loc.heldLightPos) {
      if (hl && hl.range > 0) g.uniform4f(this.loc.heldLightPos, hl.x, hl.y, hl.z, hl.range);
      else g.uniform4f(this.loc.heldLightPos, 0, 0, 0, 0);
    }
    if (this.loc.heldLightCol) {
      const hc = hl?.color;
      if (hl && hl.range > 0 && hc) g.uniform3f(this.loc.heldLightCol, hc[0], hc[1], hc[2]);
      else g.uniform3f(this.loc.heldLightCol, 0, 0, 0);
    }
    const cl = env?.companionLight;
    if (this.loc.compLightPos) {
      if (cl && cl.range > 0) g.uniform4f(this.loc.compLightPos, cl.x, cl.y, cl.z, cl.range);
      else g.uniform4f(this.loc.compLightPos, 0, 0, 0, 0);
    }
    if (this.loc.compLightCol) {
      const cc = cl?.color;
      if (cl && cl.range > 0 && cc) g.uniform3f(this.loc.compLightCol, cc[0], cc[1], cc[2]);
      else g.uniform3f(this.loc.compLightCol, 0, 0, 0);
    }
    if (this.loc.lightVP) {
      g.uniformMatrix4fv(this.loc.lightVP, false, lightVP || this._ident);
    }

    // Low 階保留簡易 billboard 星空／太陽／主月亮；Medium+ 由大氣 Sky Dome 繪製圓盤日暈、銀河、流星與雙月
    if (tier === 0) {
      g.disable(g.DEPTH_TEST);
      g.disable(g.CULL_FACE);
      g.depthMask(false);
      if (!underwater && (!hasSun || baseDaylight < 0.45) && dimCfg?.id !== 'pyroclasm' && this.starVertCount > 0) {
        g.uniform3f(this.loc.origin, eye.x, eye.y, eye.z);
        g.uniform1f(this.loc.posScale, skyDist);
        g.uniform1i(this.loc.packUV, 0);
        g.uniform1i(this.loc.mode, 6);
        g.bindVertexArray(this.starVao);
        g.drawArrays(g.TRIANGLES, 0, this.starVertCount);
        calls++;
        triangles += this.starVertCount / 3;
      }
      g.uniform3f(this.loc.origin, 0, 0, 0);
      g.uniform1f(this.loc.posScale, 1);
      g.uniform1i(this.loc.packUV, 0);
      g.uniform1i(this.loc.mode, 2);
      g.bindVertexArray(this.line);
      if (hasSun && sunDir.y > -0.2) {
        g.uniform3f(this.loc.flatColor, 1.0, 0.95, 0.76);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.lineBuffer, billboardQuad(eye, sunDir, skyDist, 9 * skyDist / 180, this._billboard));
        g.drawArrays(g.TRIANGLES, 0, 6);
        calls++;
      }
      if (hasSun && moonDir.y > -0.2) {
        g.uniform3f(this.loc.flatColor, 0.84, 0.90, 0.98);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.lineBuffer, billboardQuad(eye, moonDir, skyDist, 7 * skyDist / 180, this._billboard));
        g.drawArrays(g.TRIANGLES, 0, 6);
        calls++;
      }
      g.depthMask(true);
      g.enable(g.CULL_FACE);
      g.enable(g.DEPTH_TEST);
    }

    const visible = (b) => b.count > 0 && !planes.some(p =>
      p[0] * b.bounds[p[0] >= 0 ? 3 : 0] + p[1] * b.bounds[p[1] >= 0 ? 4 : 1] + p[2] * b.bounds[p[2] >= 0 ? 5 : 2] + p[3] < 0);

    // 1. 不透明 / cutout
    g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, shadowActive ? this.shadowTex : (this.dummyShadowTex || this.dummyTex));
    g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, this.materialTex);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.emissiveTex);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform1i(this.loc.mode, 0);
    g.uniform1f(this.loc.posScale, POS_SCALE);
    g.uniform1i(this.loc.packUV, 1);
    for (const c of this.chunks.values()) {
      bytes += c.bytes;
      if (!visible(c.opaque)) continue;
      g.uniform3f(this.loc.origin, c.ox, 0, c.oz);
      g.bindVertexArray(c.opaque.vao);
      g.drawElements(g.TRIANGLES, c.opaque.count, c.opaque.indexType, 0);
      calls++;
      triangles += c.opaque.count / 3;
    }

    // 1b. 額外動態幾何（野生生物、粒子與天氣）
    if (extraGeom && extraGeom.positions && extraGeom.colors) {
      const pos = extraGeom.positions instanceof Float32Array ? extraGeom.positions : new Float32Array(extraGeom.positions);
      const col = extraGeom.colors instanceof Float32Array ? extraGeom.colors : new Float32Array(extraGeom.colors);
      const vertCount = Math.floor(Math.min(pos.length, col.length) / 9) * 3;
      if (vertCount > 0) {
        g.uniform3f(this.loc.origin, 0, 0, 0);
        g.uniform1f(this.loc.posScale, 1);
        g.uniform1i(this.loc.packUV, 0);
        g.uniform1i(this.loc.mode, 5);
        g.bindVertexArray(this.extraVao);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.extraPosBuf, pos);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.extraColBuf, col);
        g.disable(g.CULL_FACE);
        g.drawArrays(g.TRIANGLES, 0, vertCount);
        g.enable(g.CULL_FACE);
        calls++;
        triangles += vertCount / 3;
      }
    }

    // 1c. 貼圖迷你方塊 3D 掉落物（mode == 8）
    const td = extraGeom?.texturedDrops;
    if (td && td.indices && td.indices.length > 0) {
      const tdPos = td.positions instanceof Float32Array ? td.positions : new Float32Array(td.positions);
      const tdUv = td.uv instanceof Float32Array ? td.uv : new Float32Array(td.uv);
      const tdCol = td.colors instanceof Float32Array ? td.colors : new Float32Array(td.colors);
      const tdLt = td.light instanceof Float32Array ? td.light : new Float32Array(td.light);
      const tdIdx = (td.indices instanceof Uint16Array || td.indices instanceof Uint32Array)
        ? td.indices
        : new Uint16Array(td.indices);
      g.uniform3f(this.loc.origin, 0, 0, 0);
      g.uniform1f(this.loc.posScale, 1.0);
      g.uniform1i(this.loc.packUV, 1);
      g.uniform1i(this.loc.mode, 8);
      g.enable(g.BLEND);
      g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
      g.bindVertexArray(this.dropVao);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.dropPosBuf, tdPos);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.dropUvBuf, tdUv);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.dropColBuf, tdCol);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.dropLightBuf, tdLt);
      this._uploadDynBuf(g.ELEMENT_ARRAY_BUFFER, this.dropIdxBuf, tdIdx);
      g.drawElements(g.TRIANGLES, tdIdx.length, tdIdx instanceof Uint32Array ? g.UNSIGNED_INT : g.UNSIGNED_SHORT, 0);
      g.disable(g.BLEND);
      calls++;
      triangles += tdIdx.length / 3;
    }

    // 1d. 玩家接地柔和接觸陰影（mode == 9，適用於全光影分級與室內洞窟）
    const sd = extraGeom?.shadowDecals;
    if (sd && sd.positions && sd.colors && sd.positions.length >= 9) {
      const sdPos = sd.positions instanceof Float32Array ? sd.positions : new Float32Array(sd.positions);
      const sdCol = sd.colors instanceof Float32Array ? sd.colors : new Float32Array(sd.colors);
      const sdVerts = Math.floor(Math.min(sdPos.length, sdCol.length) / 9) * 3;
      if (sdVerts > 0) {
        g.uniform3f(this.loc.origin, 0, 0, 0);
        g.uniform1f(this.loc.posScale, 1);
        g.uniform1i(this.loc.packUV, 0);
        g.uniform1i(this.loc.mode, 9);
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        g.depthMask(false);
        g.disable(g.CULL_FACE);
        g.enable(g.POLYGON_OFFSET_FILL);
        g.polygonOffset(-2.0, -2.0);
        g.bindVertexArray(this.decalVao);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.decalPosBuf, sdPos);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.decalColBuf, sdCol);
        g.drawArrays(g.TRIANGLES, 0, sdVerts);
        g.disable(g.POLYGON_OFFSET_FILL);
        g.enable(g.CULL_FACE);
        g.depthMask(true);
        g.disable(g.BLEND);
        calls++;
        triangles += sdVerts / 3;
      }
    }

    // 2. 高空雲層（雲穹浮界位於下方雲海 y=18；封閉地底與星淵裂境關閉雲層）
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    if (cloudY > 0) {
      g.uniform3f(this.loc.origin, 0, 0, 0);
      g.uniform1f(this.loc.posScale, 1);
      g.uniform1i(this.loc.packUV, 0);
      g.uniform1i(this.loc.mode, 4);
      g.bindTexture(g.TEXTURE_2D, this.cloudTex);
      g.disable(g.CULL_FACE);
      g.bindVertexArray(this.cloudVao);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.cloudBuffer, cloudQuad(eye.x, eye.z, cloudY, Math.max(260, r * 24), cloudSec * 0.005 + eye.x / 200, cloudSec * 0.002 + eye.z / 200, this._cloud));
      g.drawArrays(g.TRIANGLES, 0, 6);
      calls++;
      triangles += 2;
      g.enable(g.CULL_FACE);
    }

    // 3. 半透明水體與冰（雙面繪製）
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.uniform1i(this.loc.mode, 3);
    g.uniform1f(this.loc.posScale, POS_SCALE);
    g.uniform1i(this.loc.packUV, 1);
    g.disable(g.CULL_FACE);
    for (const c of this.chunks.values()) {
      if (!visible(c.water)) continue;
      g.uniform3f(this.loc.origin, c.ox, 0, c.oz);
      g.bindVertexArray(c.water.vao);
      g.drawElements(g.TRIANGLES, c.water.count, c.water.indexType, 0);
      calls++;
      triangles += c.water.count / 3;
    }
    g.enable(g.CULL_FACE);
    g.depthMask(true);
    g.disable(g.BLEND);

    if (h) {
      const mineProgress = Number(env?.mineProgress) || 0;
      if (mineProgress > 0.01) {
        const stage = Math.min(7, Math.floor(mineProgress * 8));
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, this.crackTex);
        g.uniform3f(this.loc.origin, 0, 0, 0);
        g.uniform1f(this.loc.posScale, 1);
        g.uniform1i(this.loc.packUV, 0);
        g.uniform1i(this.loc.mode, 7);
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        g.depthMask(false);
        g.enable(g.POLYGON_OFFSET_FILL);
        g.polygonOffset(-1, -1);
        g.bindVertexArray(this.crackVao);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.crackBuf, crackGeometry(h, env?.highlightBox ?? null, stage, this._crack));
        g.drawArrays(g.TRIANGLES, 0, 36);
        g.disable(g.POLYGON_OFFSET_FILL);
        g.depthMask(true);
        g.disable(g.BLEND);
        calls++;
        triangles += 12;
      }
      g.uniform3f(this.loc.origin, 0, 0, 0);
      g.uniform1f(this.loc.posScale, 1);
      g.uniform1i(this.loc.packUV, 0);
      g.uniform1i(this.loc.mode, 1);
      g.bindVertexArray(this.line);
      this._uploadDynBuf(g.ARRAY_BUFFER, this.lineBuffer, highlight(h, this._hl, env?.highlightBox ?? null));
      g.drawArrays(g.LINES, 0, 24);
      calls++;
    }

    // 3b. 第一人稱 3D 手持裝備／32×32 貼圖方塊／挖掘揮臂（獨立清空深度緩衝避免穿牆）
    const vm = extraGeom?.viewmodel;
    const hasVmTex = Boolean(vm?.textured && vm.textured.indices && vm.textured.indices.length > 0);
    const hasVmMesh = Boolean(vm && vm.positions && vm.colors && vm.positions.length >= 9);
    if (hasVmTex || hasVmMesh) {
      g.clear(g.DEPTH_BUFFER_BIT);
      if (hasVmMesh) {
        const vmPos = vm.positions instanceof Float32Array ? vm.positions : new Float32Array(vm.positions);
        const vmCol = vm.colors instanceof Float32Array ? vm.colors : new Float32Array(vm.colors);
        const vmVerts = Math.floor(Math.min(vmPos.length, vmCol.length) / 9) * 3;
        if (vmVerts > 0) {
          g.uniform3f(this.loc.origin, 0, 0, 0);
          g.uniform1f(this.loc.posScale, 1);
          g.uniform1i(this.loc.packUV, 0);
          g.uniform1i(this.loc.mode, 10);
          g.disable(g.CULL_FACE);
          g.bindVertexArray(this.vmVao);
          this._uploadDynBuf(g.ARRAY_BUFFER, this.vmPosBuf, vmPos);
          this._uploadDynBuf(g.ARRAY_BUFFER, this.vmColBuf, vmCol);
          g.drawArrays(g.TRIANGLES, 0, vmVerts);
          g.enable(g.CULL_FACE);
          calls++;
          triangles += vmVerts / 3;
        }
      }
      if (hasVmTex) {
        const vt = vm.textured;
        const vtPos = vt.positions instanceof Float32Array ? vt.positions : new Float32Array(vt.positions);
        const vtUv = vt.uv instanceof Float32Array ? vt.uv : new Float32Array(vt.uv);
        const vtCol = vt.colors instanceof Float32Array ? vt.colors : new Float32Array(vt.colors);
        const vtLt = vt.light instanceof Float32Array ? vt.light : new Float32Array(vt.light);
        const vtIdx = (vt.indices instanceof Uint16Array || vt.indices instanceof Uint32Array) ? vt.indices : new Uint16Array(vt.indices);
        g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, this.materialTex);
        g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.emissiveTex);
        g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.tex);
        g.uniform3f(this.loc.origin, 0, 0, 0);
        g.uniform1f(this.loc.posScale, 1.0);
        g.uniform1i(this.loc.packUV, 1);
        g.uniform1i(this.loc.mode, 8);
        g.enable(g.BLEND);
        g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
        g.bindVertexArray(this.dropVao);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.dropPosBuf, vtPos);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.dropUvBuf, vtUv);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.dropColBuf, vtCol);
        this._uploadDynBuf(g.ARRAY_BUFFER, this.dropLightBuf, vtLt);
        this._uploadDynBuf(g.ELEMENT_ARRAY_BUFFER, this.dropIdxBuf, vtIdx);
        g.drawElements(g.TRIANGLES, vtIdx.length, vtIdx instanceof Uint32Array ? g.UNSIGNED_INT : g.UNSIGNED_SHORT, 0);
        g.disable(g.BLEND);
        calls++;
        triangles += vtIdx.length / 3;
      }
    }

    // Ultra 後處理：1/4 解析度 Bloom 萃取 + 螢幕空間 God Rays + ACES 色調映射
    if (usePost) {
      g.disable(g.DEPTH_TEST);
      g.depthMask(false);
      g.bindVertexArray(this.emptyVao);

      const bw = Math.max(1, Math.floor(this.postW / 4)), bh = Math.max(1, Math.floor(this.postH / 4));
      g.bindFramebuffer(g.FRAMEBUFFER, this.bloomFbo);
      g.viewport(0, 0, bw, bh);
      g.useProgram(this.bloomProgram);
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, this.postColorTex);
      g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, this.dummyTex);
      g.uniform2f(this.bloomLoc.texel, 1 / this.postW, 1 / this.postH);
      g.drawArrays(g.TRIANGLES, 0, 3);
      calls++;

      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.viewport(0, 0, this.canvas.width, this.canvas.height);
      g.useProgram(this.compProgram);
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, this.postColorTex);
      g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, this.bloomTex);
      const sxWorld = eye.x + sunDir.x * 120, syWorld = eye.y + sunDir.y * 120, szWorld = eye.z + sunDir.z * 120;
      const clipX = vp[0] * sxWorld + vp[4] * syWorld + vp[8] * szWorld + vp[12];
      const clipY = vp[1] * sxWorld + vp[5] * syWorld + vp[9] * szWorld + vp[13];
      const clipW = vp[3] * sxWorld + vp[7] * syWorld + vp[11] * szWorld + vp[15];
      const faceDot = d.x * sunDir.x + d.y * sunDir.y + d.z * sunDir.z;
      const sunScreenX = clipW > 0.001 ? (clipX / clipW) * 0.5 + 0.5 : 0.5;
      const sunScreenY = clipW > 0.001 ? (clipY / clipW) * 0.5 + 0.5 : 0.5;
      const skyAtten = Math.min(1, Math.max(0, (playerSky - 2) / 10));
      const godStr = (underwater !== true && clipW > 0.001 && sunDir.y > -0.1 && faceDot > 0.15)
        ? Math.min(1.0, faceDot * 0.9 * (daylight > 0.25 && daylight < 0.78 ? 1.15 : 0.65)) * skyAtten
        : 0;
      g.uniform2f(this.compLoc.sunScreen, sunScreenX, sunScreenY);
      g.uniform1f(this.compLoc.godRays, godStr);
      g.uniform1f(this.compLoc.underwater, underwater === true ? 1.0 : 0.0);
      g.uniform1f(this.compLoc.time, tWrap);
      g.drawArrays(g.TRIANGLES, 0, 3);
      calls++;

      g.activeTexture(g.TEXTURE0);
      g.depthMask(true);
      g.enable(g.DEPTH_TEST);
    }

    g.bindVertexArray(null);
    return { calls, triangles, bytes };
  }

  getViewProj() {
    return this._vp;
  }

  dispose() {
    for (const k of this.chunks.keys()) this.remove(k);
    const g = this.g;
    this.freeShadowResources();
    this.freePostResources();
    this._dynCap.clear();
    if (this.emptyVao) g.deleteVertexArray(this.emptyVao);
    if (this.shadowCasterBuf) g.deleteBuffer(this.shadowCasterBuf);
    if (this.shadowCasterVao) g.deleteVertexArray(this.shadowCasterVao);
    g.deleteBuffer(this.extraPosBuf);
    g.deleteBuffer(this.extraColBuf);
    g.deleteVertexArray(this.extraVao);
    if (this.vmPosBuf) g.deleteBuffer(this.vmPosBuf);
    if (this.vmColBuf) g.deleteBuffer(this.vmColBuf);
    if (this.vmVao) g.deleteVertexArray(this.vmVao);
    if (this.decalPosBuf) g.deleteBuffer(this.decalPosBuf);
    if (this.decalColBuf) g.deleteBuffer(this.decalColBuf);
    if (this.decalVao) g.deleteVertexArray(this.decalVao);
    if (this.dropPosBuf) g.deleteBuffer(this.dropPosBuf);
    if (this.dropUvBuf) g.deleteBuffer(this.dropUvBuf);
    if (this.dropColBuf) g.deleteBuffer(this.dropColBuf);
    if (this.dropLightBuf) g.deleteBuffer(this.dropLightBuf);
    if (this.dropIdxBuf) g.deleteBuffer(this.dropIdxBuf);
    if (this.dropVao) g.deleteVertexArray(this.dropVao);
    g.deleteBuffer(this.starBuffer);
    g.deleteVertexArray(this.starVao);
    g.deleteBuffer(this.lineBuffer);
    g.deleteVertexArray(this.line);
    if (this.crackBuf) g.deleteBuffer(this.crackBuf);
    if (this.crackVao) g.deleteVertexArray(this.crackVao);
    g.deleteBuffer(this.cloudBuffer);
    g.deleteVertexArray(this.cloudVao);
    if (this.crackTex) g.deleteTexture(this.crackTex);
    g.deleteTexture(this.cloudTex);
    if (this.dummyShadowTex) g.deleteTexture(this.dummyShadowTex);
    g.deleteTexture(this.dummyTex);
    g.deleteTexture(this.materialTex);
    g.deleteTexture(this.emissiveTex);
    g.deleteTexture(this.tex);
    if (this.program) g.deleteProgram(this.program);
    if (this.skyProgram) g.deleteProgram(this.skyProgram);
    if (this.shadowProgram) g.deleteProgram(this.shadowProgram);
    if (this.bloomProgram) g.deleteProgram(this.bloomProgram);
    if (this.compProgram) g.deleteProgram(this.compProgram);
  }
}
