// 種子化雜湊與值雜訊（純邏輯，不碰 DOM）。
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
