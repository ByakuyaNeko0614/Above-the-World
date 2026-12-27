// WebAudio 程序化音效與環境音合成（不需外部音檔；無 AudioContext 時安全降級）。
import { B } from './constants.js';

export function materialOf(blockId) {
  switch (blockId) {
    case B.Grass:
    case B.Dirt:
    case B.Clay:
    case B.SavannaGrass:
      return 'dirt';
    case B.Log:
    case B.Planks:
    case B.SpruceLog:
    case B.JungleLog:
    case B.BirchLog:
    case B.CherryLog:
    case B.ArtisanBench:
    case B.AstrolabeTable:
    case B.Chest:
    case B.Sign:
    case B.Campfire:
    case B.Bed:
    case B.WoodSlab:
    case B.WoodStairs:
    case B.WoodFence:
    case B.WoodDoor:
    case B.Trapdoor:
    case B.Torch:
      return 'wood';
    case B.Sand:
    case B.Gravel:
    case B.RedSand:
      return 'sand';
    case B.Glass:
    case B.Ice:
    case B.GlowCrystal:
    case B.Lantern:
    case B.ResonanceAltar:
    case B.SolarCrystal:
    case B.ResonancePillar:
    case B.ResonancePrism:
    case B.BeamGate:
    case B.WarpPad:
    case B.SeaLanternBlock:
    case B.AmberBlock:
    case B.DimensionPortal:
    case B.AstralCrystalBlock:
    case B.EnchantTable:
    case B.WaypointBeacon:
    case B.TimerRelay:
    case B.SoundSensor:
      return 'glass';
    case B.Rail:
    case B.PoweredRail:
    case B.HopperChute:
    case B.PressurePlate:
    case B.PistonDoor:
      return 'stone';
    case B.Farmland:
    case B.AetherGrass:
      return 'dirt';
    case B.Windmill:
    case B.CrimsonBamboo:
    case B.AmberLog:
      return 'wood';
    case B.SaltCrust:
      return 'sand';
    case B.CrimsonLeaves:
      return 'leaves';
    case B.MyceliumGrass:
      return 'dirt';
    case B.Leaves:
    case B.SpruceLeaves:
    case B.Cactus:
    case B.JungleLeaves:
    case B.BirchLeaves:
    case B.CherryLeaves:
    case B.WildFlower:
    case B.SkyBlossom:
    case B.CropWheat:
    case B.CropStarfruit:
    case B.CropGlowTea:
    case B.CropSnowLotus:
      return 'leaves';
    case B.Snow:
      return 'snow';
    default:
      return 'stone';
  }
}

const MAT_SPEC = {
  dirt:   { freq: 380,  q: 1.1, dur: 0.11, gain: 0.35, tone: 110 },
  stone:  { freq: 1150, q: 1.4, dur: 0.09, gain: 0.32, tone: 190 },
  wood:   { freq: 320,  q: 1.8, dur: 0.10, gain: 0.36, tone: 150 },
  sand:   { freq: 1850, q: 0.8, dur: 0.12, gain: 0.25, tone: 0   },
  glass:  { freq: 2400, q: 2.2, dur: 0.14, gain: 0.30, tone: 2150},
  leaves: { freq: 1450, q: 0.7, dur: 0.13, gain: 0.22, tone: 0   },
  snow:   { freq: 950,  q: 0.9, dur: 0.11, gain: 0.24, tone: 0   },
};

export class AudioEngine {
  ctx = null;
  master = null;
  noiseBuf = null;
  windFilter = null;
  windGain = null;
  volume = 0.7;
  cricketTimer = 2.0;

  constructor(volume = 0.7) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
  }

  unlock() {
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = this.volume;
        master.connect(ctx.destination);

        // 1 秒白噪音緩衝區
        const len = ctx.sampleRate;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // 持續環境風聲節點
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = buf;
        windSrc.loop = true;
        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 340;
        windFilter.Q.value = 0.9;
        const windGain = ctx.createGain();
        windGain.gain.value = 0;
        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(master);
        windSrc.start();

        this.ctx = ctx;
        this.master = master;
        this.noiseBuf = buf;
        this.windFilter = windFilter;
        this.windGain = windGain;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  emitNoise(freq, q, dur, level, pitchEnd = 0) {
    if (!this.ctx || !this.master || !this.noiseBuf || this.volume <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq, t);
    if (pitchEnd > 0) filt.frequency.exponentialRampToValueAtTime(pitchEnd, t + dur);
    filt.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(level, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(env);
    env.connect(this.master);
    src.onended = () => {
      try {
        src.disconnect();
        filt.disconnect();
        env.disconnect();
      } catch { /* noop */ }
    };
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  emitTone(freq, dur, level, type = 'triangle', endFreq = 0) {
    if (!this.ctx || !this.master || this.volume <= 0 || freq <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq > 0) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(level, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch { /* noop */ }
    };
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  playBreak(blockId) {
    const m = MAT_SPEC[materialOf(blockId)] ?? MAT_SPEC.stone;
    this.emitNoise(m.freq, m.q, m.dur, m.gain);
    if (m.tone > 0) this.emitTone(m.tone, m.dur * 0.85, m.gain * 0.45, m.tone > 1000 ? 'sine' : 'triangle', m.tone * 0.6);
  }

  playPlace(blockId) {
    const m = MAT_SPEC[materialOf(blockId)] ?? MAT_SPEC.stone;
    this.emitNoise(m.freq * 0.85, m.q, m.dur * 0.75, m.gain * 0.7);
    if (m.tone > 0) this.emitTone(m.tone * 1.15, m.dur * 0.7, m.gain * 0.35, 'triangle');
  }

  playStep(blockId) {
    const m = MAT_SPEC[materialOf(blockId)] ?? MAT_SPEC.dirt;
    this.emitNoise(m.freq * 0.75, m.q, 0.06, m.gain * 0.32);
  }

  playSplash() {
    this.emitNoise(950, 0.7, 0.26, 0.36, 280);
  }

  playThunder() {
    if (!this.ctx || !this.master || !this.noiseBuf || this.volume <= 0) return;
    this.emitNoise(95, 0.55, 1.4, 0.45, 42);
    this.emitTone(58, 0.9, 0.22, 'sine', 34);
  }

  playHit(crit = false) {
    this.emitNoise(crit ? 1400 : 880, 1.4, 0.09, crit ? 0.42 : 0.30, 320);
    this.emitTone(crit ? 520 : 280, 0.11, crit ? 0.30 : 0.20, 'triangle', crit ? 220 : 120);
  }

  playBlock() {
    this.emitTone(620, 0.12, 0.28, 'sine', 440);
    this.emitNoise(1800, 2.0, 0.07, 0.26, 900);
  }

  playDodge() {
    this.emitNoise(720, 0.8, 0.14, 0.24, 1280);
  }

  playDrop() {
    this.emitNoise(640, 1.2, 0.08, 0.18, 1080);
    this.emitTone(320, 0.07, 0.12, 'sine', 480);
  }

  playEnchant() {
    this.emitTone(523, 0.24, 0.20, 'sine', 784);
    this.emitTone(659, 0.28, 0.18, 'triangle', 1046);
  }

  playRelicSkill() {
    this.emitTone(340, 0.30, 0.24, 'triangle', 880);
    this.emitNoise(920, 1.3, 0.24, 0.24, 420);
  }

  playAchievement() {
    this.emitTone(587, 0.18, 0.18, 'sine', 587);
    this.emitTone(880, 0.32, 0.20, 'sine', 1175);
  }

  playHurt() {
    this.emitTone(185, 0.14, 0.28, 'sawtooth', 92);
    this.emitNoise(540, 1.0, 0.10, 0.28, 260);
  }

  playWhistle() {
    this.emitTone(1320, 0.18, 0.22, 'sine', 1680);
  }

  playFishCast() {
    this.emitNoise(920, 0.9, 0.16, 0.22, 1850);
    this.emitTone(360, 0.14, 0.12, 'triangle', 620);
  }

  playFishBite() {
    this.emitNoise(1100, 0.85, 0.18, 0.34, 420);
    this.emitTone(640, 0.09, 0.20, 'sine', 920);
    this.emitTone(960, 0.11, 0.16, 'triangle', 1240);
  }

  playFishCatch(rarity = 'common') {
    const notes = rarity === 'mythic' ? [523, 659, 784, 1046]
      : rarity === 'rare' ? [523, 659, 784]
        : [440, 587];
    notes.forEach((f, idx) => {
      this.emitTone(f, 0.18 + idx * 0.06, 0.18, 'sine', f * 1.12);
    });
  }

  playBossRoar() {
    this.emitTone(110, 0.45, 0.34, 'sawtooth', 52);
    this.emitNoise(160, 0.6, 0.42, 0.36, 70);
  }

  playBossTelegraph(bossId = '', kind = '') {
    const baseMap = {
      sylvan_heartwarden: 196,
      abyssal_leviathan: 320,
      ignis_forge_lord: 155,
      astral_weaver: 540,
      aether_archon: 620,
      crystal_monarch: 760,
      obsidian_colossus: 120,
    };
    const base = baseMap[bossId] || 440;
    const end = kind === 'star_lances' || kind === 'sky_lightning' || kind === 'prism_nova'
      ? base * 1.55
      : kind === 'obsidian_fissure' || kind === 'meteor_crush'
        ? base * 0.72
        : base * 1.35;
    const wave = (bossId === 'astral_weaver' || bossId === 'crystal_monarch') ? 'sine'
      : (bossId === 'ignis_forge_lord' || bossId === 'obsidian_colossus') ? 'sawtooth'
        : 'triangle';
    this.emitTone(base, 0.24, 0.20, wave, end);
  }

  playBossBeam() {
    this.emitTone(290, 0.35, 0.28, 'sawtooth', 145);
    this.emitNoise(920, 1.2, 0.28, 0.26, 360);
  }

  playBossAttack(bossId = '', kind = '') {
    switch (kind) {
      case 'vine_snare':
        this.emitNoise(520, 1.3, 0.22, 0.30, 260);
        this.emitTone(150, 0.24, 0.24, 'triangle', 92);
        return;
      case 'earth_quake':
        this.emitNoise(110, 0.65, 0.55, 0.40, 48);
        this.emitTone(88, 0.42, 0.28, 'sawtooth', 42);
        return;
      case 'hydro_beam':
        this.emitTone(290, 0.40, 0.28, 'sawtooth', 135);
        this.emitNoise(1050, 1.0, 0.36, 0.32, 340);
        return;
      case 'abyssal_vortex':
        this.emitNoise(420, 0.7, 0.48, 0.34, 980);
        this.emitTone(180, 0.45, 0.20, 'sine', 96);
        return;
      case 'magma_smash':
        this.emitNoise(180, 0.6, 0.45, 0.42, 62);
        this.emitTone(420, 0.14, 0.26, 'square', 110);
        return;
      case 'lava_geyser':
        this.emitNoise(260, 0.55, 0.50, 0.36, 860);
        this.emitTone(130, 0.35, 0.22, 'sawtooth', 260);
        return;
      case 'star_lances':
        this.emitTone(960, 0.26, 0.26, 'sine', 340);
        this.emitTone(1440, 0.22, 0.18, 'triangle', 520);
        return;
      case 'void_rift':
        this.emitTone(210, 0.48, 0.30, 'sawtooth', 520);
        this.emitNoise(680, 1.5, 0.40, 0.26, 180);
        return;
      case 'gale_blades':
        this.emitNoise(1450, 1.1, 0.22, 0.30, 420);
        this.emitTone(560, 0.16, 0.16, 'triangle', 240);
        return;
      case 'sky_lightning':
        this.emitNoise(2200, 0.6, 0.18, 0.42, 220);
        this.emitNoise(95, 0.5, 0.55, 0.36, 40);
        return;
      case 'crystal_spikes':
        this.emitTone(1240, 0.22, 0.24, 'sine', 820);
        this.emitTone(1860, 0.18, 0.20, 'sine', 1320);
        return;
      case 'prism_nova':
        this.emitTone(880, 0.34, 0.22, 'sine', 1760);
        this.emitTone(1320, 0.30, 0.18, 'triangle', 660);
        this.emitNoise(1600, 2.0, 0.20, 0.22, 920);
        return;
      case 'obsidian_fissure':
        this.emitNoise(120, 0.6, 0.52, 0.42, 50);
        this.emitTone(96, 0.40, 0.28, 'sawtooth', 48);
        return;
      case 'meteor_crush':
        this.emitNoise(140, 0.5, 0.62, 0.45, 45);
        this.emitTone(320, 0.38, 0.28, 'sawtooth', 58);
        return;
      default:
        this.playBossRoar();
    }
  }

  updateAmbient(dt, playing, daylight, weather = 'clear', biome = 'plains', activeDim = 'overworld') {
    if (!this.ctx || !this.windGain) return;
    const t = this.ctx.currentTime;
    if (!playing || this.volume <= 0) {
      this.windGain.gain.setTargetAtTime(0, t, 0.15);
      return;
    }
    let freqTarget = 340;
    let baseWind = daylight > 0.4 ? 0.045 : 0.018;
    let allowCrickets = daylight < 0.4 && activeDim === 'overworld';

    if (activeDim === 'aetheris') {
      freqTarget = 520;
      baseWind = 0.055;
      allowCrickets = false;
    } else if (activeDim === 'pyroclasm') {
      freqTarget = 160;
      baseWind = 0.050;
      allowCrickets = false;
    } else if (activeDim === 'astral_rift') {
      freqTarget = 260;
      baseWind = 0.032;
      allowCrickets = false;
    } else if (biome === 'desert' || biome === 'badlands' || biome === 'glass_salt_flats') {
      freqTarget = 460;
      baseWind *= 1.15;
      allowCrickets = false;
    } else if (biome === 'snow' || biome === 'tundra' || biome === 'peaks' || biome === 'ice' || biome === 'wind_spires') {
      freqTarget = 420;
      baseWind *= 1.25;
      allowCrickets = false;
    } else if (biome === 'forest' || biome === 'cherry' || biome === 'birch' || biome === 'jungle' || biome === 'swamp' || biome === 'crimson_bamboo' || biome === 'amber_canopy') {
      freqTarget = 300;
      baseWind *= 0.9;
    }

    const weatherBoost = weather === 'storm' ? 0.12 : weather === 'rain' ? 0.075 : weather === 'sandstorm' ? 0.095 : 0;
    if (this.windFilter) this.windFilter.frequency.setTargetAtTime(freqTarget, t, 0.5);
    this.windGain.gain.setTargetAtTime(baseWind + weatherBoost, t, 0.4);

    if (allowCrickets) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 2.0 + Math.random() * 2.8;
        const pulses = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < pulses; i++) {
          const start = t + i * 0.075;
          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = 4100 + Math.random() * 250;
          const env = this.ctx.createGain();
          env.gain.setValueAtTime(0.0001, start);
          env.gain.linearRampToValueAtTime(0.025, start + 0.012);
          env.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
          osc.connect(env);
          env.connect(this.master);
          osc.onended = () => {
            try {
              osc.disconnect();
              env.disconnect();
            } catch { /* noop */ }
          };
          osc.start(start);
          osc.stop(start + 0.05);
        }
      }
    }
  }

  playUpdraftWhoosh() {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const dur = 0.42;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(1100, t + dur * 0.65);
    filter.frequency.exponentialRampToValueAtTime(520, t + dur);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.16, t + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch { /* noop */ }
    };
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  playMonumentChime(dimId = 'overworld') {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const chords = {
      aetheris: [523.25, 659.25, 783.99, 1046.5],
      pyroclasm: [293.66, 369.99, 440.0, 587.33],
      astral_rift: [440.0, 554.37, 659.25, 880.0],
      overworld: [392.0, 493.88, 587.33, 783.99],
    };
    const freqs = chords[dimId] || chords.overworld;
    for (let i = 0; i < freqs.length; i++) {
      const start = t + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = dimId === 'pyroclasm' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], start);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.09, start + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
      osc.connect(env);
      env.connect(this.master);
      osc.onended = () => {
        try {
          osc.disconnect();
          env.disconnect();
        } catch { /* noop */ }
      };
      osc.start(start);
      osc.stop(start + 0.9);
    }
  }
}
