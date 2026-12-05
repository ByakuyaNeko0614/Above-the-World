// 共用常數與座標工具（純邏輯，不碰 DOM）。
export const VERSION = '0.8.0';
export const SIZE = 16;
export const HEIGHT = 96;
export const SEA = 32;

// 方塊 ID 一旦定義就永不更改，只能往後新增。
export const B = Object.freeze({
  Air: 0,
  Grass: 1,
  Dirt: 2,
  Stone: 3,
  Sand: 4,
  Log: 5,
  Wood: 5, // 舊版別名，維持相容
  Leaves: 6,
  Water: 7,
  Bedrock: 8,
  Cobblestone: 9,
  Planks: 10,
  Glass: 11,
  Snow: 12,
  Gravel: 13,
  CoalOre: 14,
  IronOre: 15,
  Cactus: 16,
  Sandstone: 17,
  Bricks: 18,
  Ice: 19,
  SpruceLog: 20,
  SpruceLeaves: 21,
});

export const key = (x, z) => `${x},${z}`;
export const chunkCoord = (x) => Math.floor(x / SIZE);
export const index = (x, y, z) => x + SIZE * (z + SIZE * y);
