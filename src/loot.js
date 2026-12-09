// 程序化寶箱戰利品表（依生態域、稀有度階層與座標決定性雜湊生成；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { hash } from './noise.js';

const COMMON_POOL = [
  [B.Planks, 6, 16],
  [B.Torch, 4, 12],
  [1000, 4, 10], // Stick
  [1002, 3, 8],  // Coal
  [1014, 2, 5],  // RawFish
  [1010, 4, 12], // Fiber
];

const UNCOMMON_POOL = [
  [1003, 2, 6],  // IronIngot
  [1004, 1, 4],  // GoldIngot
  [1006, 2, 6],  // CrystalShard
  [B.GlowCrystal, 1, 3],
  [1070, 1, 2],  // SeaBreezeSoup
  [1074, 1, 2],  // VitalityElixir
  [1026, 1, 1],  // IronPickaxe
  [1046, 8, 20], // Arrow
];

const RARE_POOL = [
  [1005, 1, 3],  // Diamond
  [1007, 1, 3],  // StarSteelIngot
  [1013, 2, 5],  // StarEssence
  [1016, 1, 1],  // AncientKeyShard
  [B.AmberBlock, 1, 3],
  [1076, 1, 1],  // AstrolabeMapScroll
  [1077, 1, 1],  // HomeRecallScroll
  [1062, 1, 1],  // HorizonGlider
  [1065, 1, 1],  // MagnetRing
];

export function generateChestLoot(tier = 1, biome = 'plains', seed = 0, wx = 0, wy = 64, wz = 0) {
  const slots = Array(27).fill(null);
  const picks = 4 + Math.min(4, Math.max(0, tier)) + Math.floor(hash(wx, wz, seed ^ wy) * 3);

  for (let i = 0; i < picks; i++) {
    const r = hash(wx + i * 17, wz - i * 31, seed ^ (wy * 97 + i));
    const pool = r > (0.86 - tier * 0.08) ? RARE_POOL : r > 0.42 ? UNCOMMON_POOL : COMMON_POOL;
    const idx = Math.floor(hash(wx + i * 7, wz + i * 13, seed ^ 0x55aa) * pool.length) % pool.length;
    const [id, minQ, maxQ] = pool[idx];
    const count = minQ + Math.floor(hash(wx * 3 + i, wz * 5 - i, seed ^ 0x99) * (maxQ - minQ + 1));

    const slotIdx = Math.floor(hash(wx + i * 53, wz + i * 41, seed ^ 0x3377) * 27) % 27;
    if (!slots[slotIdx]) {
      slots[slotIdx] = { id, count };
    } else {
      const empty = slots.findIndex(s => s === null);
      if (empty >= 0) slots[empty] = { id, count };
    }
  }

  if (biome === 'sunken_ruins' || biome === 'deep_ocean') {
    const empty = slots.findIndex(s => s === null);
    if (empty >= 0) slots[empty] = { id: B.SeaLanternBlock, count: 2 };
  } else if (biome === 'amber_canopy') {
    const empty = slots.findIndex(s => s === null);
    if (empty >= 0) slots[empty] = { id: B.AmberBlock, count: 2 };
  } else if (biome === 'wind_spires') {
    const empty = slots.findIndex(s => s === null);
    if (empty >= 0) slots[empty] = { id: B.SkyBlossom, count: 3 };
  } else if (biome === 'badlands') {
    const empty = slots.findIndex(s => s === null);
    if (empty >= 0) slots[empty] = { id: B.ObsidianBrick, count: 4 };
  } else if (biome === 'luminescent_mycelia') {
    const empty = slots.findIndex(s => s === null);
    if (empty >= 0) slots[empty] = { id: B.AstralCrystalBlock, count: 2 };
  }

  return slots;
}
