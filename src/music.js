// 程序化適應配樂引擎（純 WebAudio 五聲音階古箏/鋼琴＋Pad＋洞窟迴音，無外部音檔；Node 環境安全空轉）。
const PENTA_HZ = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
const NIGHT_HZ = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00];
const AETHER_HZ = [329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
const PYRO_HZ = [146.83, 164.81, 174.61, 220.00, 233.08, 293.66];
const ASTRAL_HZ = [246.94, 293.66, 369.99, 440.00, 493.88, 587.33];
const BOSS_HZ = [146.83, 174.61, 196.00, 220.00, 261.63, 293.66, 349.23];

export class MusicEngine {
  audio = null;
  enabled = true;
  timer = 1.8;
  stepIdx = 0;
  mood = 'peaceful_day';
  delayNode = null;
  feedbackGain = null;
  wetGain = null;

  constructor(audioEngine, enabled = true) {
    this.audio = audioEngine;
    this.enabled = Boolean(enabled);
  }

  setEnabled(yes) {
    this.enabled = Boolean(yes);
  }

  detectMood(eyeY, underwater, daylight, weather, activeDim = 'overworld', bossActive = false) {
    if (bossActive) return 'boss_epic';
    if (underwater) return 'ocean_breeze';
    if (activeDim === 'aetheris') return 'aether_sky';
    if (activeDim === 'pyroclasm') return 'pyro_deep';
    if (activeDim === 'astral_rift') return 'astral_void';
    if (eyeY < 42) return 'cave_echo';
    if (weather === 'storm') return 'storm_tense';
    if (daylight < 0.45) return 'night_astral';
    return 'peaceful_day';
  }

  ensureReverb() {
    const a = this.audio;
    if (!a || !a.ctx || !a.master) return false;
    if (this.delayNode) return true;
    try {
      const ctx = a.ctx;
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.35;
      const wet = ctx.createGain();
      wet.gain.value = 0.0;
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(a.master);
      this.delayNode = delay;
      this.feedbackGain = fb;
      this.wetGain = wet;
      return true;
    } catch {
      return false;
    }
  }

  playNote(freq, dur, level, waveform = 'triangle') {
    const a = this.audio;
    if (!a || !a.ctx || !a.master || a.volume <= 0) return;
    this.ensureReverb();
    const ctx = a.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = waveform;
    osc.frequency.setValueAtTime(freq, t);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(level, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(env);
    env.connect(a.master);
    if (this.delayNode) env.connect(this.delayNode);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch { /* noop */ }
    };
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  step(dt, playing, envState = null) {
    if (!playing || !this.enabled) return this.mood;
    const eyeY = envState?.eyeY ?? 72;
    const underwater = Boolean(envState?.underwater);
    const daylight = envState?.daylight ?? 1;
    const weather = envState?.weather ?? 'clear';
    const activeDim = envState?.activeDim ?? 'overworld';
    const bossActive = Boolean(envState?.bossActive);
    this.mood = this.detectMood(eyeY, underwater, daylight, weather, activeDim, bossActive);

    const a = this.audio;
    if (!a || !a.ctx || a.volume <= 0) return this.mood;
    this.ensureReverb();

    if (this.wetGain) {
      const wantWet = this.mood === 'cave_echo'
        ? 0.38
        : this.mood === 'astral_void'
          ? 0.34
          : this.mood === 'pyro_deep'
            ? 0.30
            : this.mood === 'aether_sky'
              ? 0.28
              : this.mood === 'night_astral'
                ? 0.24
                : 0.10;
      this.wetGain.gain.setTargetAtTime(wantWet, a.ctx.currentTime, 0.5);
    }

    this.timer -= Math.min(0.1, Math.max(0, dt || 0));
    if (this.timer > 0) return this.mood;

    const scale = this.mood === 'boss_epic'
      ? BOSS_HZ
      : this.mood === 'aether_sky'
        ? AETHER_HZ
        : this.mood === 'pyro_deep'
          ? PYRO_HZ
          : this.mood === 'astral_void'
            ? ASTRAL_HZ
            : (this.mood === 'night_astral' || this.mood === 'cave_echo')
              ? NIGHT_HZ
              : PENTA_HZ;
    const pick = ((this.stepIdx * 5 + (this.stepIdx >> 1)) % scale.length);
    const octaveMul = (this.mood === 'cave_echo' || this.mood === 'pyro_deep') ? 0.5 : 1.0;
    const baseHz = scale[pick] * octaveMul;
    this.stepIdx++;

    const vol = this.mood === 'boss_epic' ? 0.068 : this.mood === 'storm_tense' ? 0.06 : this.mood === 'pyro_deep' ? 0.052 : 0.045;
    const dur = this.mood === 'boss_epic'
      ? 1.15
      : (this.mood === 'cave_echo' || this.mood === 'astral_void')
        ? 2.4
        : this.mood === 'pyro_deep'
          ? 2.2
          : this.mood === 'aether_sky'
            ? 2.0
            : 1.6;
    const wave = this.mood === 'boss_epic'
      ? 'sawtooth'
      : (this.mood === 'night_astral' || this.mood === 'astral_void' || this.mood === 'aether_sky') ? 'sine' : 'triangle';
    this.playNote(baseHz, dur, vol, wave);

    // 每四音疊加一聲低音五聲音階 Pad
    if (this.stepIdx % 4 === 0 || (this.mood === 'boss_epic' && this.stepIdx % 2 === 0)) {
      this.playNote(baseHz * 0.5, this.mood === 'boss_epic' ? 1.8 : 3.2, vol * 0.65, 'sine');
    }

    this.timer = this.mood === 'boss_epic'
      ? 0.72
      : this.mood === 'storm_tense'
        ? 1.1
        : (this.mood === 'cave_echo' || this.mood === 'astral_void')
          ? 2.6
          : this.mood === 'pyro_deep'
            ? 2.3
            : this.mood === 'aether_sky'
              ? 1.8
              : 1.9;
    return this.mood;
  }
}
