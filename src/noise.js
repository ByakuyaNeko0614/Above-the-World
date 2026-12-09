// 種子化雜湊與 2D / 3D 值雜訊、FBM 與山脊雜訊（純邏輯，不碰 DOM）。
export function generateRandomSeed() {
  let num = 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    num = (buf[0] ^ buf[1]) >>> 0;
  } else {
    num = Math.floor(Math.random() * 0x100000000) >>> 0;
  }
  const body = num.toString(36).padStart(6, '0').slice(0, 7);
  return `atw-${body}`;
}

export function seedOf(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function hash(x, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 1442695041) ^ Math.imul(z, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, z, s, scale) {
  x /= scale;
  z /= scale;
  const a = Math.floor(x), b = Math.floor(z);
  let u = x - a, v = z - b;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s);
  return (p + (q - p) * u) * (1 - v) + (r + (t - r) * u) * v;
}

export function noise3(x, y, z, s, scale) {
  x /= scale;
  y /= scale;
  z /= scale;
  const ax = Math.floor(x), ay = Math.floor(y), az = Math.floor(z);
  let u = x - ax, v = y - ay, w = z - az;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const c000 = hash3(ax, ay, az, s),     c100 = hash3(ax + 1, ay, az, s);
  const c010 = hash3(ax, ay + 1, az, s), c110 = hash3(ax + 1, ay + 1, az, s);
  const c001 = hash3(ax, ay, az + 1, s), c101 = hash3(ax + 1, ay, az + 1, s);
  const c011 = hash3(ax, ay + 1, az + 1, s), c111 = hash3(ax + 1, ay + 1, az + 1, s);
  const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

export function fbm2(x, z, s, scale, octaves = 4) {
  let sum = 0, amp = 1, norm = 0, freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq, s ^ (i * 0x9e3779b9), scale) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function ridged2(x, z, s, scale, octaves = 3) {
  let sum = 0, amp = 1, norm = 0, freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2(x * freq, z * freq, s ^ (i * 0x7f4a7c15), scale) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
