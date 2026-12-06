// 共用常數與座標工具（純邏輯，不碰 DOM）。
export const VERSION = '1.7.0';
export const SIZE = 16;
export const HEIGHT = 192;
export const SEA = 64;
export const DEFAULT_DIM = 'overworld';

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
  DeepSlate: 22,
  GoldOre: 23,
  DiamondOre: 24,
  Terracotta: 25,
  RedSand: 26,
  JungleLog: 27,
  JungleLeaves: 28,
  BirchLog: 29,
  BirchLeaves: 30,
  CherryLog: 31,
  CherryLeaves: 32,
  Clay: 33,
  SavannaGrass: 34,
  GlowCrystal: 35,
  ArtisanBench: 36,
  Kiln: 37,
  ResonanceAltar: 38,
  Cauldron: 39,
  AstrolabeTable: 40,
  Chest: 41,
  Sign: 42,
  Campfire: 43,
  Bed: 44,
  Lantern: 45,
  WoodSlab: 46,
  StoneSlab: 47,
  WoodStairs: 48,
  StoneStairs: 49,
  BasaltPillar: 50,
  WoodFence: 51,
  WoodDoor: 52,
  Trapdoor: 53,
  WildFlower: 54,
  Torch: 55,
  Lava: 56,
  HotSpring: 57,
  Obsidian: 58,
  Windmill: 59,
  SolarCrystal: 60,
  ResonancePillar: 61,
  ResonancePrism: 62,
  LevitationPad: 63,
  BeamGate: 64,
  WarpPad: 65,
});

export const key = (x, z) => `${x},${z}`;
export const dimKey = (dim, cx, cz) => `${dim}:${cx},${cz}`;
export const chunkCoord = (x) => Math.floor(x / SIZE);
export const index = (x, y, z) => x + SIZE * (z + SIZE * y);
