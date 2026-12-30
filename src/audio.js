// WebAudio 程序化音效與環境音合成（不需外部音檔；無 AudioContext 時安全降級）。
import { B } from './constants.js';
import { CUSTOM_BLOCK_DEFS } from './customBlockDefs.js';

const CUSTOM_MAT_MAP = new Map();
for (const def of CUSTOM_BLOCK_DEFS) {
  const m = def.material === 'crystal' ? 'glass' : def.material;
  CUSTOM_MAT_MAP.set(def.id, m || 'stone');
}

export function materialOf(blockId) {
  const cm = CUSTOM_MAT_MAP.get(blockId);
  if (cm) return cm;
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
  metal:  { freq: 1850, q: 3.4, dur: 0.13, gain: 0.28, tone: 740 },
  fabric: { freq: 520,  q: 0.7, dur: 0.08, gain: 0.20, tone: 90  },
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
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 4;
          comp.attack.value = 0.003;
          comp.release.value = 0.14;
          master.connect(comp);
          comp.connect(ctx.destination);
          this.compressor = comp;
        } else {
          master.connect(ctx.destination);
        }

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

  emitNoise(freq, q, dur, level, pitchEnd = 0, opts = null) {
    if (!this.ctx || !this.master || !this.noiseBuf || this.volume <= 0) return;
    const attack = opts?.attack ?? 0.003;
    const delay = opts?.delay ?? 0;
    const filterType = opts?.filterType ?? 'bandpass';
    const jitter = opts?.jitter ?? 0.06;
    const j = jitter > 0 ? (1 + (Math.random() * 2 - 1) * jitter) : 1;
    const f0 = Math.max(25, freq * j);
    const f1 = pitchEnd > 0 ? Math.max(25, pitchEnd * j) : 0;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(f0, t);
    if (f1 > 0) filt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    filt.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(Math.max(0.0005, level), t + Math.min(attack, dur * 0.45));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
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
    src.start(t, Math.random() * 0.5, dur + 0.03);
  }

  emitTone(freq, dur, level, type = 'triangle', endFreq = 0, opts = null) {
    if (!this.ctx || !this.master || this.volume <= 0 || freq <= 0) return;
    const attack = opts?.attack ?? 0.003;
    const delay = opts?.delay ?? 0;
    const jitter = opts?.jitter ?? 0.04;
    const j = jitter > 0 ? (1 + (Math.random() * 2 - 1) * jitter) : 1;
    const f0 = Math.max(20, freq * j);
    const f1 = endFreq > 0 ? Math.max(20, endFreq * j) : 0;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 > 0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(Math.max(0.0005, level), t + Math.min(attack, dur * 0.45));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch { /* noop */ }
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playMineTick(blockId, progress = 0) {
    const mat = materialOf(blockId);
    const m = MAT_SPEC[mat] ?? MAT_SPEC.stone;
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const scale = 0.92 + p * 0.28;
    const fType = (mat === 'dirt' || mat === 'wood') ? 'lowpass' : 'bandpass';
    this.emitNoise(m.freq * scale * 1.15, m.q * 1.1, 0.045, m.gain * 0.42, m.freq * scale * 0.65, { attack: 0.002, filterType: fType, jitter: 0.08 });
    if (m.tone > 0) {
      this.emitTone(m.tone * scale * 1.1, 0.05, m.gain * 0.24, mat === 'glass' ? 'sine' : 'triangle', m.tone * scale * 0.72, { attack: 0.002, jitter: 0.08 });
    }
  }

  playBreak(blockId) {
    const mat = materialOf(blockId);
    const m = MAT_SPEC[mat] ?? MAT_SPEC.stone;
    if (mat === 'glass') {
      this.emitNoise(3200, 1.8, 0.14, 0.30, 1650, { filterType: 'highpass', jitter: 0.08 });
      this.emitTone(2150, 0.12, 0.16, 'sine', 1420, { jitter: 0.10 });
      this.emitTone(2840, 0.10, 0.12, 'sine', 1980, { delay: 0.025, jitter: 0.10 });
      this.emitTone(1760, 0.14, 0.10, 'triangle', 1200, { delay: 0.048, jitter: 0.10 });
      return;
    }
    this.emitNoise(m.freq * 1.05, m.q, m.dur * 1.1, m.gain * 0.95, m.freq * 0.55, { filterType: mat === 'leaves' ? 'highpass' : 'bandpass', jitter: 0.08 });
    this.emitNoise(m.freq * 0.62, Math.max(0.7, m.q * 0.8), m.dur * 0.95, m.gain * 0.55, m.freq * 0.35, { delay: 0.028, filterType: 'lowpass', jitter: 0.09 });
    if (m.tone > 0) {
      this.emitTone(m.tone * 1.05, m.dur * 0.95, m.gain * 0.42, mat === 'wood' ? 'triangle' : 'sine', m.tone * 0.48, { jitter: 0.08 });
    }
  }

  playPlace(blockId) {
    const mat = materialOf(blockId);
    const m = MAT_SPEC[mat] ?? MAT_SPEC.stone;
    const fType = mat === 'stone' || mat === 'wood' || mat === 'dirt' ? 'lowpass' : 'bandpass';
    this.emitNoise(m.freq * 0.82, m.q * 0.95, Math.min(0.11, m.dur * 0.85), m.gain * 0.72, m.freq * 0.45, { filterType: fType, jitter: 0.07 });
    if (m.tone > 0) {
      this.emitTone(m.tone * 0.92, 0.09, m.gain * 0.40, mat === 'glass' ? 'sine' : 'triangle', m.tone * 0.60, { jitter: 0.06 });
    } else {
      this.emitTone(115, 0.07, 0.16, 'sine', 68, { jitter: 0.06 });
    }
  }

  playStep(blockId) {
    const mat = materialOf(blockId);
    const m = MAT_SPEC[mat] ?? MAT_SPEC.dirt;
    this.emitNoise(m.freq * 0.72, Math.max(0.7, m.q * 0.9), 0.058, m.gain * 0.30, m.freq * 0.44, { attack: 0.004, filterType: mat === 'leaves' ? 'bandpass' : 'lowpass', jitter: 0.12 });
    if (mat === 'wood' || mat === 'stone') {
      this.emitTone(mat === 'wood' ? 128 : 165, 0.045, 0.075, 'triangle', mat === 'wood' ? 76 : 95, { jitter: 0.12 });
    }
  }

  playSplash() {
    this.emitNoise(950, 0.7, 0.26, 0.34, 280, { attack: 0.008, filterType: 'bandpass', jitter: 0.08 });
    this.emitTone(340, 0.14, 0.10, 'sine', 180, { delay: 0.03, jitter: 0.08 });
  }

  playThunder() {
    if (!this.ctx || !this.master || !this.noiseBuf || this.volume <= 0) return;
    this.emitNoise(95, 0.55, 1.4, 0.45, 42, { attack: 0.02, filterType: 'lowpass', jitter: 0.05 });
    this.emitTone(58, 0.9, 0.22, 'sine', 34, { attack: 0.02, jitter: 0.04 });
  }

  playSwing(heavy = false) {
    const base = heavy ? 520 : 880;
    const end = heavy ? 170 : 280;
    const dur = heavy ? 0.16 : 0.11;
    this.emitNoise(base, 0.85, dur, heavy ? 0.20 : 0.15, end, { attack: 0.015, filterType: 'bandpass', jitter: 0.08 });
    this.emitTone(heavy ? 180 : 260, dur * 0.7, 0.06, 'sine', heavy ? 90 : 130, { attack: 0.01, jitter: 0.06 });
  }

  playHit(crit = false, opts = null) {
    if (opts?.immune) {
      this.emitTone(960, 0.10, 0.18, 'sine', 780, { jitter: 0.04 });
      this.emitNoise(2400, 2.8, 0.06, 0.16, 1500, { jitter: 0.05 });
      return;
    }
    const heavy = Boolean(opts?.heavy);
    const bladed = opts?.bladed !== false;
    const weakness = Boolean(opts?.weakness);
    // Low chest-thump body impact
    const thumpF = heavy ? 128 : (crit ? 168 : 152);
    this.emitTone(thumpF, heavy ? 0.15 : 0.11, crit ? 0.42 : (heavy ? 0.36 : 0.30), 'sine', heavy ? 40 : 48, { attack: 0.002, jitter: 0.05 });
    // Crisp meaty / blade crunch transient
    if (bladed) {
      this.emitNoise(crit ? 2100 : 1550, 1.35, 0.085, crit ? 0.34 : 0.25, 420, { attack: 0.001, filterType: 'bandpass', jitter: 0.07 });
    }
    this.emitNoise(heavy ? 480 : 720, 0.95, 0.095, crit ? 0.36 : 0.26, 180, { attack: 0.002, filterType: 'lowpass', jitter: 0.07 });
    if (crit) {
      this.emitTone(620, 0.13, 0.22, 'triangle', 930, { attack: 0.003, jitter: 0.04 });
      this.emitTone(1240, 0.16, 0.14, 'sine', 880, { delay: 0.025, attack: 0.004, jitter: 0.04 });
    } else if (weakness) {
      this.emitTone(540, 0.11, 0.16, 'sine', 810, { delay: 0.01, jitter: 0.04 });
    }
  }

  playKill() {
    this.emitTone(210, 0.16, 0.24, 'triangle', 74, { attack: 0.003, jitter: 0.04 });
    this.emitTone(659, 0.14, 0.14, 'sine', 988, { delay: 0.035, attack: 0.005, jitter: 0.02 });
    this.emitNoise(1200, 1.1, 0.14, 0.16, 260, { delay: 0.02, filterType: 'bandpass', jitter: 0.08 });
  }

  playBowShoot() {
    this.emitTone(440, 0.10, 0.22, 'triangle', 165, { attack: 0.002, jitter: 0.05 });
    this.emitNoise(1800, 1.4, 0.10, 0.22, 620, { attack: 0.003, filterType: 'bandpass', jitter: 0.06 });
  }

  playMagicCast(kind = 'bolt') {
    const base = kind === 'frost_orb' ? 680 : kind === 'nature' ? 520 : kind === 'flare' ? 380 : 480;
    const end = kind === 'frost_orb' ? 1280 : kind === 'nature' ? 880 : kind === 'flare' ? 760 : 960;
    this.emitTone(base, 0.20, 0.18, 'sine', end, { attack: 0.01, jitter: 0.04 });
    this.emitTone(base * 1.5, 0.22, 0.10, 'triangle', end * 0.78, { delay: 0.03, attack: 0.01, jitter: 0.04 });
    this.emitNoise(kind === 'flare' ? 920 : 1600, 1.4, 0.16, 0.14, 520, { attack: 0.01, filterType: 'bandpass', jitter: 0.06 });
  }

  playEat() {
    for (let i = 0; i < 3; i++) {
      this.emitNoise(920 + i * 160, 1.25, 0.055, 0.22, 420, { delay: i * 0.085, attack: 0.004, filterType: 'bandpass', jitter: 0.1 });
      this.emitTone(210 + i * 30, 0.045, 0.08, 'triangle', 120, { delay: i * 0.085, jitter: 0.08 });
    }
  }

  playDrink() {
    for (let i = 0; i < 3; i++) {
      this.emitTone(280 + i * 55, 0.075, 0.15, 'sine', 490 + i * 65, { delay: i * 0.09, attack: 0.008, jitter: 0.05 });
    }
    this.emitNoise(640, 1.1, 0.22, 0.10, 1080, { attack: 0.015, filterType: 'bandpass', jitter: 0.06 });
  }

  playEquip() {
    this.emitNoise(1450, 1.8, 0.055, 0.16, 720, { attack: 0.002, jitter: 0.06 });
    this.emitTone(420, 0.08, 0.15, 'triangle', 620, { attack: 0.004, jitter: 0.04 });
    this.emitTone(780, 0.10, 0.12, 'sine', 920, { delay: 0.04, attack: 0.004, jitter: 0.04 });
  }

  playCraft() {
    this.emitNoise(1050, 1.6, 0.07, 0.22, 420, { attack: 0.002, jitter: 0.06 });
    this.emitTone(523, 0.10, 0.16, 'triangle', 523, { attack: 0.004, jitter: 0.02 });
    this.emitTone(659, 0.12, 0.15, 'sine', 784, { delay: 0.055, attack: 0.004, jitter: 0.02 });
  }

  playBoard() {
    this.emitTone(190, 0.09, 0.20, 'triangle', 120, { attack: 0.004, jitter: 0.05 });
    this.emitNoise(680, 1.2, 0.08, 0.18, 280, { attack: 0.004, filterType: 'lowpass', jitter: 0.06 });
    this.emitTone(460, 0.07, 0.09, 'sine', 580, { delay: 0.05, attack: 0.004, jitter: 0.05 });
  }

  playGrapple() {
    this.emitNoise(1950, 2.1, 0.14, 0.24, 680, { attack: 0.002, jitter: 0.05 });
    this.emitTone(860, 0.12, 0.18, 'triangle', 320, { attack: 0.002, jitter: 0.04 });
  }

  playBlock(perfect = false) {
    this.emitTone(perfect ? 880 : 620, 0.14, perfect ? 0.30 : 0.24, 'triangle', perfect ? 560 : 380, { attack: 0.002, jitter: 0.04 });
    this.emitNoise(perfect ? 2600 : 1850, 2.4, 0.08, perfect ? 0.28 : 0.22, 920, { attack: 0.002, jitter: 0.05 });
    if (perfect) this.emitTone(1320, 0.20, 0.16, 'sine', 1040, { delay: 0.02, jitter: 0.03 });
  }

  playDodge() {
    this.emitNoise(620, 0.85, 0.15, 0.22, 1340, { attack: 0.015, jitter: 0.07 });
    this.emitTone(180, 0.09, 0.08, 'sine', 95, { jitter: 0.06 });
  }

  playDrop() {
    this.emitNoise(640, 1.2, 0.08, 0.16, 1080, { attack: 0.004, jitter: 0.06 });
    this.emitTone(320, 0.07, 0.11, 'sine', 480, { jitter: 0.05 });
  }

  playEnchant() {
    this.emitTone(523, 0.24, 0.18, 'sine', 784, { attack: 0.01, jitter: 0.01 });
    this.emitTone(659, 0.28, 0.15, 'triangle', 1046, { delay: 0.06, attack: 0.01, jitter: 0.01 });
    this.emitTone(1046, 0.34, 0.12, 'sine', 1318, { delay: 0.12, attack: 0.01, jitter: 0.01 });
  }

  playRelicSkill(skillId = '') {
    const baseMap = {
      grove_bloom: 392,
      tidal_dash: 310,
      forge_burst: 196,
      astral_blink: 587,
      zephyr_gale: 466,
      prism_aegis: 659,
      obsidian_quake: 130,
    };
    const b = baseMap[skillId] || 340;
    this.emitTone(b, 0.30, 0.22, skillId === 'obsidian_quake' || skillId === 'forge_burst' ? 'triangle' : 'sine', b * 2.1, { attack: 0.008, jitter: 0.02 });
    this.emitTone(b * 1.5, 0.26, 0.14, 'sine', b * 1.25, { delay: 0.05, attack: 0.01, jitter: 0.02 });
    this.emitNoise(skillId === 'obsidian_quake' ? 240 : 960, 1.25, 0.26, 0.22, skillId === 'obsidian_quake' ? 75 : 420, { attack: 0.01, jitter: 0.05 });
  }

  playAchievement() {
    this.emitTone(587, 0.18, 0.16, 'sine', 587, { attack: 0.01, jitter: 0 });
    this.emitTone(880, 0.32, 0.18, 'sine', 1175, { delay: 0.11, attack: 0.01, jitter: 0 });
  }

  playHurt() {
    this.emitTone(148, 0.14, 0.30, 'triangle', 64, { attack: 0.003, jitter: 0.06 });
    this.emitTone(96, 0.16, 0.20, 'sine', 46, { attack: 0.003, jitter: 0.05 });
    this.emitNoise(420, 0.9, 0.11, 0.24, 150, { attack: 0.003, filterType: 'lowpass', jitter: 0.08 });
  }

  playWhistle() {
    this.emitTone(1320, 0.18, 0.20, 'sine', 1680, { attack: 0.012, jitter: 0.02 });
  }

  playFishCast() {
    this.emitNoise(920, 0.9, 0.16, 0.22, 1850, { attack: 0.008, jitter: 0.06 });
    this.emitTone(360, 0.14, 0.12, 'triangle', 620, { attack: 0.006, jitter: 0.05 });
  }

  playFishBite() {
    this.emitNoise(1100, 0.85, 0.18, 0.32, 420, { attack: 0.004, jitter: 0.06 });
    this.emitTone(640, 0.09, 0.18, 'sine', 920, { delay: 0.01, jitter: 0.03 });
    this.emitTone(960, 0.11, 0.15, 'triangle', 1240, { delay: 0.06, jitter: 0.03 });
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
    if (!this.ctx || !this.master || this.volume <= 0) return;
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
    if (!this.ctx || !this.master || this.volume <= 0) return;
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
