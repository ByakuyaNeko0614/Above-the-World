// 方塊登錄表（純邏輯，不碰 DOM）。ID 永久固定，不可變更。
import { B } from './constants.js';

export const BLOCKS = Object.freeze([
  Object.freeze({ id: 0,  key: 'Air',          name: '空氣',     tiles: { top: 0,  side: 0,  bottom: 0  }, solid: false, render: 'none',        hardness: 0,    drop: 0,            breakable: false, placeable: false }),
  Object.freeze({ id: 1,  key: 'Grass',        name: '草地',     tiles: { top: 0,  side: 1,  bottom: 2  }, solid: true,  render: 'opaque',      hardness: 0.6,  drop: B.Dirt,       breakable: true,  placeable: true  }),
  Object.freeze({ id: 2,  key: 'Dirt',         name: '泥土',     tiles: { top: 2,  side: 2,  bottom: 2  }, solid: true,  render: 'opaque',      hardness: 0.5,  drop: B.Dirt,       breakable: true,  placeable: true  }),
  Object.freeze({ id: 3,  key: 'Stone',        name: '石頭',     tiles: { top: 3,  side: 3,  bottom: 3  }, solid: true,  render: 'opaque',      hardness: 1.5,  drop: B.Cobblestone,breakable: true,  placeable: true  }),
  Object.freeze({ id: 4,  key: 'Sand',         name: '沙子',     tiles: { top: 4,  side: 4,  bottom: 4  }, solid: true,  render: 'opaque',      hardness: 0.5,  drop: B.Sand,       breakable: true,  placeable: true  }),
  Object.freeze({ id: 5,  key: 'Log',          name: '原木',     tiles: { top: 6,  side: 5,  bottom: 6  }, solid: true,  render: 'opaque',      hardness: 1.2,  drop: B.Log,        breakable: true,  placeable: true  }),
  Object.freeze({ id: 6,  key: 'Leaves',       name: '樹葉',     tiles: { top: 7,  side: 7,  bottom: 7  }, solid: true,  render: 'cutout',      hardness: 0.25, drop: B.Leaves,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 7,  key: 'Water',        name: '水',       tiles: { top: 8,  side: 8,  bottom: 8  }, solid: false, render: 'liquid',      hardness: 0,    drop: 0,            breakable: false, placeable: false }),
  Object.freeze({ id: 8,  key: 'Bedrock',      name: '基岩',     tiles: { top: 9,  side: 9,  bottom: 9  }, solid: true,  render: 'opaque',      hardness: -1,   drop: 0,            breakable: false, placeable: false }),
  Object.freeze({ id: 9,  key: 'Cobblestone',  name: '鵝卵石',   tiles: { top: 10, side: 10, bottom: 10 }, solid: true,  render: 'opaque',      hardness: 1.6,  drop: B.Cobblestone,breakable: true,  placeable: true  }),
  Object.freeze({ id: 10, key: 'Planks',       name: '木板',     tiles: { top: 11, side: 11, bottom: 11 }, solid: true,  render: 'opaque',      hardness: 1.0,  drop: B.Planks,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 11, key: 'Glass',        name: '玻璃',     tiles: { top: 12, side: 12, bottom: 12 }, solid: true,  render: 'cutout',      hardness: 0.3,  drop: 0,            breakable: true,  placeable: true  }),
  Object.freeze({ id: 12, key: 'Snow',         name: '雪塊',     tiles: { top: 13, side: 13, bottom: 13 }, solid: true,  render: 'opaque',      hardness: 0.4,  drop: B.Snow,       breakable: true,  placeable: true  }),
  Object.freeze({ id: 13, key: 'Gravel',       name: '礫石',     tiles: { top: 14, side: 14, bottom: 14 }, solid: true,  render: 'opaque',      hardness: 0.6,  drop: B.Gravel,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 14, key: 'CoalOre',      name: '煤礦',     tiles: { top: 15, side: 15, bottom: 15 }, solid: true,  render: 'opaque',      hardness: 2.0,  drop: B.CoalOre,    breakable: true,  placeable: true  }),
  Object.freeze({ id: 15, key: 'IronOre',      name: '鐵礦',     tiles: { top: 16, side: 16, bottom: 16 }, solid: true,  render: 'opaque',      hardness: 2.5,  drop: B.IronOre,    breakable: true,  placeable: true  }),
  Object.freeze({ id: 16, key: 'Cactus',       name: '仙人掌',   tiles: { top: 18, side: 17, bottom: 18 }, solid: true,  render: 'opaque',      hardness: 0.4,  drop: B.Cactus,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 17, key: 'Sandstone',    name: '砂岩',     tiles: { top: 20, side: 19, bottom: 20 }, solid: true,  render: 'opaque',      hardness: 1.0,  drop: B.Sandstone,  breakable: true,  placeable: true  }),
  Object.freeze({ id: 18, key: 'Bricks',       name: '紅磚',     tiles: { top: 21, side: 21, bottom: 21 }, solid: true,  render: 'opaque',      hardness: 1.8,  drop: B.Bricks,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 19, key: 'Ice',          name: '冰',       tiles: { top: 22, side: 22, bottom: 22 }, solid: true,  render: 'translucent', hardness: 0.5,  drop: 0,            breakable: true,  placeable: true  }),
  Object.freeze({ id: 20, key: 'SpruceLog',    name: '雲杉原木', tiles: { top: 24, side: 23, bottom: 24 }, solid: true,  render: 'opaque',      hardness: 1.2,  drop: B.SpruceLog,  breakable: true,  placeable: true  }),
  Object.freeze({ id: 21, key: 'SpruceLeaves', name: '雲杉葉',   tiles: { top: 25, side: 25, bottom: 25 }, solid: true,  render: 'cutout',      hardness: 0.25, drop: B.SpruceLeaves,breakable: true, placeable: true  }),
  Object.freeze({ id: 22, key: 'DeepSlate',    name: '深板岩',   tiles: { top: 26, side: 26, bottom: 26 }, solid: true,  render: 'opaque',      hardness: 2.4,  drop: B.DeepSlate,   breakable: true,  placeable: true  }),
  Object.freeze({ id: 23, key: 'GoldOre',      name: '金礦',     tiles: { top: 27, side: 27, bottom: 27 }, solid: true,  render: 'opaque',      hardness: 2.6,  drop: B.GoldOre,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 24, key: 'DiamondOre',   name: '鑽石礦',   tiles: { top: 28, side: 28, bottom: 28 }, solid: true,  render: 'opaque',      hardness: 3.2,  drop: B.DiamondOre,  breakable: true,  placeable: true  }),
  Object.freeze({ id: 25, key: 'Terracotta',   name: '陶瓦',     tiles: { top: 29, side: 29, bottom: 29 }, solid: true,  render: 'opaque',      hardness: 1.3,  drop: B.Terracotta,  breakable: true,  placeable: true  }),
  Object.freeze({ id: 26, key: 'RedSand',      name: '紅沙',     tiles: { top: 30, side: 30, bottom: 30 }, solid: true,  render: 'opaque',      hardness: 0.5,  drop: B.RedSand,     breakable: true,  placeable: true  }),
  Object.freeze({ id: 27, key: 'JungleLog',    name: '叢林原木', tiles: { top: 32, side: 31, bottom: 32 }, solid: true,  render: 'opaque',      hardness: 1.2,  drop: B.JungleLog,   breakable: true,  placeable: true  }),
  Object.freeze({ id: 28, key: 'JungleLeaves', name: '叢林葉',   tiles: { top: 33, side: 33, bottom: 33 }, solid: true,  render: 'cutout',      hardness: 0.25, drop: B.JungleLeaves,breakable: true,  placeable: true  }),
  Object.freeze({ id: 29, key: 'BirchLog',     name: '樺木原木', tiles: { top: 35, side: 34, bottom: 35 }, solid: true,  render: 'opaque',      hardness: 1.2,  drop: B.BirchLog,    breakable: true,  placeable: true  }),
  Object.freeze({ id: 30, key: 'BirchLeaves',  name: '樺木葉',   tiles: { top: 36, side: 36, bottom: 36 }, solid: true,  render: 'cutout',      hardness: 0.25, drop: B.BirchLeaves, breakable: true,  placeable: true  }),
  Object.freeze({ id: 31, key: 'CherryLog',    name: '櫻花原木', tiles: { top: 38, side: 37, bottom: 38 }, solid: true,  render: 'opaque',      hardness: 1.2,  drop: B.CherryLog,   breakable: true,  placeable: true  }),
  Object.freeze({ id: 32, key: 'CherryLeaves', name: '櫻花葉',   tiles: { top: 39, side: 39, bottom: 39 }, solid: true,  render: 'cutout',      hardness: 0.25, drop: B.CherryLeaves,breakable: true,  placeable: true  }),
  Object.freeze({ id: 33, key: 'Clay',         name: '黏土',     tiles: { top: 40, side: 40, bottom: 40 }, solid: true,  render: 'opaque',      hardness: 0.6,  drop: B.Clay,        breakable: true,  placeable: true  }),
  Object.freeze({ id: 34, key: 'SavannaGrass', name: '莽原草地', tiles: { top: 41, side: 42, bottom: 2  }, solid: true,  render: 'opaque',      hardness: 0.6,  drop: B.Dirt,        breakable: true,  placeable: true  }),
  Object.freeze({ id: 35, key: 'GlowCrystal',  name: '發光晶石', tiles: { top: 43, side: 43, bottom: 43 }, solid: true,  render: 'opaque',      hardness: 0.9,  drop: B.GlowCrystal, breakable: true,  placeable: true  }),
]);

export const DEFAULT_HOTBAR = [B.Grass, B.Dirt, B.Stone, B.Cobblestone, B.Planks, B.Log, B.Glass, B.Sand, B.Bricks];

export const blockOf = (id) => BLOCKS[id] ?? BLOCKS[0];
export const isSolid = (id) => blockOf(id).solid;
export const isOpaque = (id) => blockOf(id).render === 'opaque';
export const blockName = (id) => blockOf(id).name;

// 面索引：0:+X, 1:-X, 2:+Y(top), 3:-Y(bottom), 4:+Z, 5:-Z
export function blockTile(id, face) {
  const t = blockOf(id).tiles;
  return face === 2 ? t.top : face === 3 ? t.bottom : t.side;
}
