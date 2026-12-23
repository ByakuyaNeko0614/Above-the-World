import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, HEIGHT, SEA, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player } from '../src/physics.js';
import { createInventory, addItem } from '../src/inventory.js';
import { miningSpeed, damageTool, computeArmorStats } from '../src/items.js';
import { computeWeaponHit, applyIncomingDamage } from '../src/combat.js';
import { tillGround, waterFarmlandArea, plantCrop, stepFarming, harvestCrop, ranchInteract } from '../src/farming.js';
import { ENCHANTMENTS, countNearbyBookshelves, generateEnchantOffers, applyEnchantOffer, combineEnchantedItems, grantXp, xpForNextLevel } from '../src/enchanting.js';
import { RELIC_SKILLS, RelicSystem, findEquippedRelic } from '../src/relics.js';
import { VehicleSystem } from '../src/vehicles.js';
import { ACHIEVEMENT_DEFS, SEASONAL_FESTIVALS, CodexSystem, getActiveFestival, buildFestivalGeometry } from '../src/codex.js';
import { buildFirstPersonViewmodel, buildWaypointBeaconsGeometry } from '../src/viewmodel.js';
import { BossManager } from '../src/bosses.js';

function flatWorld(floorY = 64) {
  const w = new World(310);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      const light = new Uint16Array(SIZE * SIZE * HEIGHT);
      light.fill(0xf000);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
          blocks[index(x, floorY, z)] = B.Grass;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks, light });
    }
  }
  return w;
}

test('v3.1 農耕畜牧：開墾、灌溉、季節成長、時運收穫與馴服動物採集冷卻', () => {
  const w = flatWorld(64);
  assert.equal(tillGround(w, 4, 64, 4), true);
  assert.equal(w.get(4, 64, 4), B.Farmland);
  const watered = waterFarmlandArea(w, 4, 64, 4, 1);
  assert.ok(watered.length >= 1);
  assert.equal(w.getMeta(4, 64, 4) & 1, 1);

  assert.equal(plantCrop(w, 4, 65, 4, 1120), true);
  assert.equal(w.get(4, 65, 4), B.CropWheat);
  const ups = stepFarming(w, 2.5, { x: 4.5, y: 65, z: 4.5 }, 'autumn', 'rain', { force: true, rng: () => 0.01 });
  assert.ok(ups.some(u => u.block === B.CropWheat && u.meta === 1));

  w.setMeta(4, 65, 4, 3);
  const res = harvestCrop(w, 4, 65, 4, 3, true, () => 0.9);
  assert.equal(res.mature, true);
  assert.ok(res.drops[0][1] >= 6, '時運 + 豐收祭雙倍產量應顯著提高');

  const cow = { id: 'm1', type: 'deer', tamed: true, hostile: false, dead: false };
  const milk = ranchInteract(cow, 1009, 10);
  assert.equal(milk.ok, true);
  assert.equal(milk.drops[0][0], 1128);
  assert.equal(ranchInteract(cow, 1009, 20).reason, 'cooldown');
  const feed = ranchInteract(cow, 1140, 60);
  assert.equal(feed.ok, true);
  assert.equal(feed.consume, true);
});

test('v3.1 Minecraft 式附魔系統：書櫃加成、3 階附魔選項、XP/青金消耗、修補與鐵砧合併', () => {
  const w = flatWorld(64);
  for (let i = 0; i < 6; i++) w.set(2 + (i % 5), 65, 6, B.Planks);
  assert.ok(countNearbyBookshelves(w, 4, 65, 4) >= 4);

  const pick = { id: 1029, count: 1, dur: 400, maxDur: 920 };
  const offers = generateEnchantOffers(pick, 12, 999);
  assert.equal(offers.length, 3);
  assert.ok(offers[2].minLevel > offers[0].minLevel);

  const inv = createInventory();
  addItem(inv, 1136, 10);
  const st = { mode: 'survival', xp: 0, xpLevel: 30, enchantSeed: 999, inventory: inv, equipment: {}, selected: 1 };
  const app = applyEnchantOffer(pick, offers[2], inv, st, 0);
  assert.equal(app.ok, true);
  assert.ok(Object.keys(pick.enchants || {}).length >= 1);

  // Efficiency / Unbreaking / Mending / Sharpness / Protection / DepthStrider
  const effPick = { id: 1029, count: 1, dur: 50, maxDur: 920, enchants: { efficiency: 5, unbreaking: 3, mending: 1 } };
  assert.ok(miningSpeed(B.Stone, effPick, true) > miningSpeed(B.Stone, { id: 1029, count: 1 }, false) * 2.5);
  assert.equal(damageTool(effPick, 1, () => 0.9), effPick, '耐久 III 應高機率免除磨損');

  st.inventory[0] = effPick;
  const gRes = grantXp(st, xpForNextLevel(st.xpLevel));
  assert.ok(gRes.repaired > 0, '經驗修補應優先修復受損裝備耐久');

  const bA = { id: 1098, count: 1, enchants: { sharpness: 2 } };
  const bB = { id: 1139, count: 1, enchants: { sharpness: 2, fire_aspect: 1 } };
  const comb = combineEnchantedItems(bA, bB);
  assert.equal(comb.ok, true);
  assert.equal(comb.result.enchants.sharpness, 3, '同級附魔合併應升至 N+1');
  assert.equal(comb.result.enchants.fire_aspect, 1);

  const hit = computeWeaponHit({ strengthBuff: true }, { type: 'zombie' }, comb.result, false);
  assert.ok(hit.damage > 15 && hit.fireAspect === 1);

  const eq = { feet: { id: 1102, count: 1, enchants: { protection: 4, depth_strider: 3, thorns: 2 } } };
  const ar = computeArmorStats(eq);
  assert.equal(ar.protLevel, 4);
  assert.equal(ar.depthStrider, 3);
  const dmg = applyIncomingDamage({ mode: 'survival', health: 20, prismAegisUntil: 100, worldDifficulty: 'normal' }, 10, { x: 0, y: 65, z: 0 }, 'mob', ar, { nowSec: 10 });
  assert.ok(dmg.damage < 6 && dmg.thornsDamage === 4);
  assert.equal(Object.keys(ENCHANTMENTS).length, 12);
});

test('v3.1 Boss 遺物主動技：7 大遺物全部可施放、冷卻與 3D 幾何', () => {
  const w = flatWorld(64);
  const rs = new RelicSystem();
  const bm = new BossManager();
  for (const id of [1090, 1092, 1093, 1094, 1095, 1096, 1097]) {
    assert.ok(RELIC_SKILLS[id]);
    rs.clear();
    const p = new Player();
    p.pos = { x: 4.5, y: 65, z: 4.5 };
    const st = { mode: 'survival', selected: 1, health: 10, inventory: [{ id, count: 1 }], equipment: {}, player: p, defeatedBosses: new Set() };
    assert.equal(findEquippedRelic(st)?.itemId, id);
    const out = rs.trigger(st, w, { mobs: [] }, bm, { nowSec: 1 });
    assert.equal(out.ok, true, `遺物 ${id} 應成功施放`);
    assert.equal(rs.trigger(st, w, { mobs: [] }, bm, { nowSec: 1 }).reason, 'cooldown');
    const g = rs.buildGeometry('overworld');
    assert.ok(g.positions.length > 0 && g.positions.length % 9 === 0);
  }
});

test('v3.1 載具系統：帆船水上浮航、飛艇 3D 飛行、貨艙序列化與幾何', () => {
  const w = flatWorld(60);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      w.set(x, 63, z, B.Water);
      w.set(x, 64, z, B.Water);
    }
  }
  const vs = new VehicleSystem();
  const boat = vs.spawnVehicle('sailboat', { x: 5.5, y: 64.5, z: 5.5 }, 'overworld', 0);
  const ship = vs.spawnVehicle('skyship', { x: 8.5, y: 74, z: 8.5 }, 'overworld', 0);
  const p = new Player();
  vs.board(boat.id);
  for (let i = 0; i < 15; i++) vs.step(w, 0.04, 'overworld', p, new Set(['KeyW']), 1.0);
  assert.ok(boat.z < 5.2, '帆船按 W 應向前破浪前進');
  vs.dismount(p);

  vs.board(ship.id);
  for (let i = 0; i < 15; i++) vs.step(w, 0.04, 'overworld', p, new Set(['Space', 'KeyW']), 1.0);
  assert.ok(ship.y > 75 && ship.z < 8.4, '飛艇按 Space+W 應上升並前進');
  ship.cargo[0] = { id: B.Bricks, count: 16 };

  const raw = vs.toJSON();
  const vs2 = new VehicleSystem();
  vs2.fromJSON(raw);
  assert.equal(vs2.vehicles.length, 2);
  assert.equal(vs2.vehicles[1].cargo[0].count, 16);
  const g = vs2.buildGeometry('overworld', 1.2);
  assert.ok(g.positions.length > 0 && g.positions.length % 9 === 0);
});

test('v3.1 圖鑑成就慶典、第一人稱 3D 手持模型與 3D 地標光柱信標', () => {
  assert.equal(ACHIEVEMENT_DEFS.length, 16);
  assert.equal(SEASONAL_FESTIVALS.length, 4);
  const cx = new CodexSystem();
  const u1 = cx.recordCrop(B.CropWheat);
  assert.ok(u1.some(a => a.id === 'first_harvest'));
  cx.recordEnchant();
  cx.recordRelicUse();
  cx.recordVehicle();
  cx.recordCook();
  const fest = getActiveFestival(8, 'autumn');
  assert.equal(fest?.id, 'golden_harvest');
  cx.recordFestival(fest.id);
  const fg = buildFestivalGeometry({ x: 0, y: 65, z: 0 }, fest, 1.5);
  assert.ok(fg.positions.length > 0);
  const cx2 = new CodexSystem();
  cx2.fromJSON(cx.toJSON());
  assert.ok(cx2.unlocked.has('first_harvest') && cx2.unlocked.has('festival_guest'));

  const vmHand = buildFirstPersonViewmodel({ x: 0, y: 66, z: 0 }, { x: 0, y: 0, z: -1 }, 0, 0, { heldId: 0 });
  const vmSword = buildFirstPersonViewmodel({ x: 0, y: 66, z: 0 }, { x: 0, y: 0, z: -1 }, 0, 0, { heldId: 1098, enchanted: true, swing: 0.4 });
  const vmBlk = buildFirstPersonViewmodel({ x: 0, y: 66, z: 0 }, { x: 0, y: 0, z: -1 }, 0, 0, { heldId: B.Bricks });
  assert.ok(vmHand.positions.length > 0 && vmSword.positions.length > vmHand.positions.length && vmBlk.positions.length > 0);

  const bg = buildWaypointBeaconsGeometry([{ x: 30, y: 64, z: 20, color: '#86fae8', dim: 'overworld' }], 'overworld', { x: 0, y: 65, z: 0 }, 1.0, true);
  assert.ok(bg.positions.length > 0 && bg.positions.length % 9 === 0);
  const bgOff = buildWaypointBeaconsGeometry([{ x: 30, y: 64, z: 20, color: '#86fae8', dim: 'overworld' }], 'overworld', { x: 0, y: 65, z: 0 }, 1.0, false);
  assert.equal(bgOff.positions.length, 0);
  assert.ok(SEA > 0);
});
