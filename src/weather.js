// 動態天氣與四季流轉狀態機與粒子幾何生成（純邏輯，不碰 DOM）。
import { hash } from './noise.js';

export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const WEATHERS = Object.freeze(['clear', 'mist', 'rain', 'storm', 'snow', 'sandstorm', 'stardust']);
export const DAYS_PER_SEASON = 12;

const SEASON_TINTS = Object.freeze({
  spring: [1.02, 1.04, 0.98],
  summer: [1.00, 1.02, 0.94],
  autumn: [1.18, 0.84, 0.56],
  winter: [0.84, 0.92, 1.08],
});

const COLD_BIOMES = new Set(['taiga', 'mountain', 'wind_spires']);
const ARID_BIOMES = new Set(['desert', 'badlands', 'glass_salt_flats']);

export class WeatherSystem {
  seed = 0;
  dayCount = 0;
  lastWorldTime = 0.22;
  intensity = 0;
  lightningFlash = 0;
  lightningCooldown = 6;
  thunderPending = false;
  particleClock = 0;
  clearOverrideDay = -1;

  constructor(seed = 0, dayCount = 0) {
    this.seed = seed >>> 0;
    this.dayCount = Math.max(0, Math.floor(dayCount) || 0);
  }

  reset(seed = 0, worldTime = 0.22, dayCount = 0) {
    this.seed = seed >>> 0;
    this.dayCount = Math.max(0, Math.floor(dayCount) || 0);
    this.lastWorldTime = worldTime;
    this.intensity = 0;
    this.lightningFlash = 0;
    this.lightningCooldown = 6;
    this.thunderPending = false;
    this.particleClock = 0;
    this.clearOverrideDay = -1;
  }

  forceClearMorning(dayCount = this.dayCount, worldTime = 0.06) {
    this.dayCount = Math.max(0, Math.floor(dayCount) || 0);
    const wt = Number.isFinite(worldTime) ? worldTime : 0.06;
    this.lastWorldTime = (wt >= 0 && wt < 1) ? wt : ((wt % 1) + 1) % 1;
    this.clearOverrideDay = this.dayCount;
    this.intensity = 0;
    this.lightningFlash = 0;
    this.thunderPending = false;
  }

  getSeason(dayCount = this.dayCount) {
    const idx = ((Math.floor(Math.max(0, dayCount) / DAYS_PER_SEASON) % 4) + 4) % 4;
    const id = SEASONS[idx];
    return {
      index: idx,
      id,
      tint: SEASON_TINTS[id],
      dayInSeason: Math.floor(Math.max(0, dayCount)) % DAYS_PER_SEASON,
    };
  }

  rawWeather(dayCount = this.dayCount, timeOfDay = 0.25) {
    const season = this.getSeason(dayCount).id;
    const slot = Math.floor((Math.max(0, dayCount) + ((timeOfDay % 1 + 1) % 1)) * 4);
    const r = hash(slot, season.length, this.seed ^ 0x517cc1b7);
    const isNight = timeOfDay > 0.56 && timeOfDay < 0.94;
    const isTwilight = (timeOfDay >= 0.95 || timeOfDay <= 0.08) || (timeOfDay >= 0.44 && timeOfDay <= 0.56);

    if (isNight && r > 0.86) return 'stardust';
    if (season === 'spring') {
      if (r < 0.48) return 'clear';
      if (r < 0.65 || isTwilight) return 'mist';
      if (r < 0.90) return 'rain';
      return 'storm';
    }
    if (season === 'summer') {
      if (r < 0.62) return 'clear';
      if (r < 0.74) return 'mist';
      if (r < 0.88) return 'rain';
      return 'storm';
    }
    if (season === 'autumn') {
      if (r < 0.46) return 'clear';
      if (r < 0.70 || isTwilight) return 'mist';
      if (r < 0.92) return 'rain';
      return 'storm';
    }
    // winter
    if (r < 0.44) return 'clear';
    if (r < 0.62) return 'mist';
    return 'snow';
  }

  effectiveWeather(biome = 'plains', timeOfDay = 0.25, weatherMode = 'auto') {
    if (weatherMode !== 'auto' && WEATHERS.includes(weatherMode)) {
      return weatherMode;
    }
    const t = ((timeOfDay % 1) + 1) % 1;
    if (this.clearOverrideDay === this.dayCount && t < 0.35) {
      return 'clear';
    }
    const base = this.rawWeather(this.dayCount, timeOfDay);
    if (ARID_BIOMES.has(biome)) {
      if (base === 'rain' || base === 'storm' || base === 'snow') return 'sandstorm';
      if (base === 'mist') return 'clear';
      return base;
    }
    if (COLD_BIOMES.has(biome) || this.getSeason(this.dayCount).id === 'winter') {
      if (base === 'rain' || base === 'storm') return 'snow';
    }
    return base;
  }

  step(dt, worldTime, biome = 'plains', weatherMode = 'auto') {
    const safeDt = Math.min(0.1, Math.max(0, dt || 0));
    const t = ((worldTime % 1) + 1) % 1;
    if (t + 0.4 < this.lastWorldTime) {
      this.dayCount++;
    }
    this.lastWorldTime = t;
    this.particleClock += safeDt;
    this.thunderPending = false;

    const w = this.effectiveWeather(biome, t, weatherMode);
    const targetIntensity = w === 'clear' ? 0 : w === 'mist' ? 0.35 : w === 'stardust' ? 0.65 : w === 'storm' ? 1.0 : 0.85;
    this.intensity += (targetIntensity - this.intensity) * Math.min(1, safeDt * 2.5);

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - safeDt * 4.2);
    }
    if (w === 'storm') {
      this.lightningCooldown -= safeDt;
      if (this.lightningCooldown <= 0) {
        const triggerR = hash(Math.floor(this.particleClock * 10), this.dayCount, this.seed ^ 0x9981);
        this.lightningCooldown = 7 + triggerR * 9;
        this.lightningFlash = 1.0;
        this.thunderPending = true;
      }
    } else {
      this.lightningCooldown = Math.min(this.lightningCooldown, 5);
    }
    return w;
  }

  getLightningFlash() {
    return this.lightningFlash;
  }

  consumeThunder() {
    if (!this.thunderPending) return false;
    this.thunderPending = false;
    return true;
  }

  buildWeatherGeometry(eye, biome = 'plains', timeOfDay = 0.25, weatherMode = 'auto', opts = null) {
    const dimId = opts?.dimId || 'overworld';
    if (dimId === 'pyroclasm' || dimId === 'astral_rift') {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    if (opts?.playerSkyLight !== undefined && opts.playerSkyLight < 2) {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const w = this.effectiveWeather(biome, timeOfDay, weatherMode);
    if (w === 'clear' || w === 'mist') {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }

    const pos = [];
    const col = [];
    const count = w === 'storm' ? 140 : w === 'rain' ? 96 : w === 'snow' ? 84 : w === 'sandstorm' ? 92 : 68;
    const t = this.particleClock;
    const isRain = w === 'rain' || w === 'storm';
    const isSnow = w === 'snow';
    const isSand = w === 'sandstorm';
    const checkWorld = opts?.world && typeof opts.world.getLight === 'function' ? opts.world : null;

    const spanXZ = 18;
    const spanY = 12;
    const cx = Math.floor(eye.x), cy = Math.floor(eye.y), cz = Math.floor(eye.z);

    for (let i = 0; i < count; i++) {
      const hx = hash(i, 11, 1733);
      const hy = hash(i, 23, 3917);
      const hz = hash(i, 37, 7919);

      const fallSpeed = isRain ? 18 : isSand ? 3.5 : isSnow ? 2.1 : 1.1;
      const windX = isSand ? 10.5 : w === 'storm' ? 3.2 : isSnow ? Math.sin(t + i) * 0.8 : 0.4;
      const windZ = isSand ? 4.2 : 0.3;

      const rawX = (hx - 0.5) * spanXZ * 2 + t * windX;
      const rawZ = (hz - 0.5) * spanXZ * 2 + t * windZ;
      const rawY = hy * spanY * 2 - t * fallSpeed;

      const px = cx + ((((rawX + spanXZ) % (spanXZ * 2)) + spanXZ * 2) % (spanXZ * 2)) - spanXZ;
      const pz = cz + ((((rawZ + spanXZ) % (spanXZ * 2)) + spanXZ * 2) % (spanXZ * 2)) - spanXZ;
      const py = cy - 4 + (((rawY % (spanY * 2)) + spanY * 2) % (spanY * 2));

      if (checkWorld) {
        const sky = (checkWorld.getLight(Math.floor(px), Math.floor(py), Math.floor(pz)) >> 12) & 15;
        if (sky < 11) continue;
      }

      const wHalf = isRain ? 0.018 : isSnow ? 0.065 : isSand ? 0.075 : 0.055;
      const hSize = isRain ? 0.48 : isSnow ? 0.065 : isSand ? 0.045 : 0.075;
      const tilt = isRain ? (windX * 0.025) : 0;

      let cr = 0.72, cg = 0.86, cb = 0.98;
      if (isSnow) {
        cr = 0.95; cg = 0.98; cb = 1.0;
      } else if (isSand) {
        cr = 0.90; cg = 0.72; cb = 0.44;
      } else if (w === 'stardust') {
        const pulse = 0.65 + 0.35 * Math.sin(t * 4.5 + i * 1.7);
        cr = 0.52 * pulse;
        cg = 0.96 * pulse;
        cb = 0.92 * pulse;
      }

      pos.push(
        px - wHalf, py, pz,
        px + wHalf, py, pz,
        px + wHalf + tilt, py + hSize, pz,
        px - wHalf, py, pz,
        px + wHalf + tilt, py + hSize, pz,
        px - wHalf + tilt, py + hSize, pz,
      );
      for (let v = 0; v < 6; v++) col.push(cr, cg, cb);
    }

    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
