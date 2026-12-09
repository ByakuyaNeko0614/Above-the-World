import test from 'node:test';
import assert from 'node:assert/strict';
import { SEASONS, WEATHERS, DAYS_PER_SEASON, WeatherSystem } from '../src/weather.js';

test('WeatherSystem 四季每 12 天循環且決定性轉移一致', () => {
  assert.equal(SEASONS.length, 4);
  assert.equal(DAYS_PER_SEASON, 12);
  const w1 = new WeatherSystem(12345, 0);
  const w2 = new WeatherSystem(12345, 0);

  assert.equal(w1.getSeason(0).id, 'spring');
  assert.equal(w1.getSeason(12).id, 'summer');
  assert.equal(w1.getSeason(24).id, 'autumn');
  assert.equal(w1.getSeason(36).id, 'winter');
  assert.equal(w1.getSeason(48).id, 'spring');
  assert.ok(w1.getSeason(24).tint[0] > w1.getSeason(36).tint[0]);

  for (let d = 0; d < 20; d++) {
    w1.dayCount = d;
    w2.dayCount = d;
    assert.equal(w1.rawWeather(d, 0.3), w2.rawWeather(d, 0.3));
    assert.ok(WEATHERS.includes(w1.rawWeather(d, 0.3)));
  }
});

test('WeatherSystem 生態域適配、強制天氣與幾何緩衝格式正確', () => {
  const ws = new WeatherSystem(999, 10);
  // 手動測試不同強制天氣生成合法粒子三角形
  for (const mode of ['rain', 'storm', 'snow', 'sandstorm', 'stardust']) {
    ws.step(0.05, 0.75, 'plains', mode);
    const geom = ws.buildWeatherGeometry({ x: 10, y: 72, z: 10 }, 'plains', 0.75, mode);
    assert.ok(geom.positions instanceof Float32Array);
    assert.ok(geom.colors instanceof Float32Array);
    assert.equal(geom.positions.length, geom.colors.length);
    assert.equal(geom.positions.length % 9, 0);
    assert.ok(geom.positions.length > 0, `${mode} 應產生可見粒子`);
  }
  const clearGeom = ws.buildWeatherGeometry({ x: 10, y: 72, z: 10 }, 'plains', 0.25, 'clear');
  assert.equal(clearGeom.positions.length, 0);

  // 換日累計與跨日天氣適配（嚴寒雪峰不下雨而是飄雪／晴朗）
  ws.dayCount = 0;
  ws.lastWorldTime = 0.95;
  ws.step(0.02, 0.05, 'taiga', 'auto');
  assert.equal(ws.dayCount, 1);
  for (let d = 0; d < 40; d++) {
    ws.dayCount = d;
    const effCold = ws.effectiveWeather('taiga', 0.25, 'auto');
    assert.notEqual(effCold, 'rain');
    assert.notEqual(effCold, 'sandstorm');
    const effDesert = ws.effectiveWeather('desert', 0.25, 'auto');
    assert.notEqual(effDesert, 'rain');
    assert.notEqual(effDesert, 'snow');
    const effSpire = ws.effectiveWeather('wind_spires', 0.25, 'auto');
    assert.notEqual(effSpire, 'rain');
    const effSalt = ws.effectiveWeather('glass_salt_flats', 0.25, 'auto');
    assert.notEqual(effSalt, 'rain');
    assert.notEqual(effSalt, 'snow');
  }

  // 密閉／無天氣維度（pyroclasm / astral_rift）與天光遮蔽區不產生粒子幾何
  assert.equal(ws.buildWeatherGeometry({ x: 0, y: 50, z: 0 }, 'plains', 0.25, 'rain', { dimId: 'pyroclasm' }).positions.length, 0);
  assert.equal(ws.buildWeatherGeometry({ x: 0, y: 50, z: 0 }, 'plains', 0.25, 'storm', { dimId: 'astral_rift' }).positions.length, 0);
  const darkWorld = { getLight: () => 0x0000 };
  assert.equal(ws.buildWeatherGeometry({ x: 0, y: 50, z: 0 }, 'plains', 0.25, 'rain', { world: darkWorld, playerSkyLight: 15 }).positions.length, 0);
});

test('R1.5 WeatherSystem.forceClearMorning 同步 dayCount/lastWorldTime、重置風暴並保持該清晨晴朗', () => {
  // 尋找一個在清晨 time=0.20 原本會下雨或暴風雨的種子與天數
  let targetSeed = 1;
  let targetDay = 1;
  let found = false;
  for (let s = 1; s <= 200 && !found; s++) {
    const probe = new WeatherSystem(s, 0);
    for (let d = 1; d <= 30; d++) {
      const rw = probe.rawWeather(d, 0.20);
      if (rw === 'rain' || rw === 'storm') {
        targetSeed = s;
        targetDay = d;
        found = true;
        break;
      }
    }
  }
  assert.ok(found, '應能找到原本清晨為雨/暴風雨的測試種子與天數');

  const ws = new WeatherSystem(targetSeed, targetDay - 1);
  ws.lastWorldTime = 0.72;
  ws.intensity = 0.95;
  ws.lightningFlash = 0.85;
  ws.thunderPending = true;

  ws.forceClearMorning(targetDay, 0.06);
  assert.equal(ws.dayCount, targetDay);
  assert.equal(ws.lastWorldTime, 0.06);
  assert.equal(ws.intensity, 0);
  assert.equal(ws.lightningFlash, 0);
  assert.equal(ws.thunderPending, false);
  assert.equal(ws.effectiveWeather('plains', 0.20, 'auto'), 'clear', '睡眠後該清晨應覆寫為晴朗');

  // 下一幀 step(0.061) 不得因時間差再次累加 dayCount
  const wNext = ws.step(0.016, 0.061, 'plains', 'auto');
  assert.equal(ws.dayCount, targetDay, '同步 lastWorldTime 後下一幀不可重複增加 dayCount');
  assert.equal(wNext, 'clear');
});
