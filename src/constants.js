// 共用常數與座標工具（純邏輯，不碰 DOM）。
export const VERSION = '0.3.0';
export const SIZE = 16;
export const HEIGHT = 64;
export const SEA = 23;

// 方塊 ID 一旦定義就永不更改，只能往後新增。
export const B = Object.freeze({ Air: 0, Grass: 1, Dirt: 2, Stone: 3, Sand: 4, Wood: 5, Leaves: 6, Water: 7 });

export const NAMES = ['空氣', '草地', '泥土', '石頭', '沙子', '木材', '樹葉', '水'];
export const PALETTE = ['#000', '#72964e', '#8c654b', '#858c91', '#e2c78a', '#9d7350', '#537e4c', '#548ba6'];

export const SOLID = (b) => b !== B.Air && b !== B.Water;
export const key = (x, z) => `${x},${z}`;
export const chunkCoord = (x) => Math.floor(x / SIZE);
export const index = (x, y, z) => x + SIZE * (z + SIZE * y);
