// Always-on Studio Wuxia WebAudio Engine (Reverb Bus + 16-Skill Synths + Guzheng BGM)
// Audio is permanently enabled by design (cannot be muted) and toggles between Full (To) and Medium (Vừa) volume.

const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const MEL = [0, 3, 4, 5, 4, 3, 2, 0, 5, 6, 7, 8, 7, 5, 4, 3];
const BASS = [0, -1, 0, -1, 2, -1, 4, -1, 3, -1, 2, -1, 0, -1, 4, -1];

class WuxiaAudioEngine {
  private ac: AudioContext | null = null;
  private master: DynamicsCompressorNode | null = null;
  private outGain: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private wetSend: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private volHigh = true;
  private unlocked = false;
  private timer: number | null = null;
  private step = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const gestureEvents: Array<keyof WindowEventMap> = [
        'pointerdown',
        'mousedown',
        'touchstart',
        'keydown',
        'click',
      ];
      const tryUnlockOnGesture = () => {
        this.unlock();
        if (this.ac && this.ac.state === 'running') {
          gestureEvents.forEach((ev) => window.removeEventListener(ev, tryUnlockOnGesture));
        }
      };
      gestureEvents.forEach((ev) => window.addEventListener(ev, tryUnlockOnGesture, { passive: true }));
    }
  }

  private initCtx(): AudioContext | null {
    if (!this.ac && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ac = new AudioCtx();
      this.master = this.ac.createDynamicsCompressor();
      this.master.threshold.value = -14;
      this.master.knee.value = 18;
      this.master.ratio.value = 6;
      this.master.attack.value = 0.004;
      this.master.release.value = 0.16;

      this.outGain = this.ac.createGain();
      this.outGain.gain.value = this.volHigh ? 0.88 : 0.48;
      this.master.connect(this.outGain);
      this.outGain.connect(this.ac.destination);

      this.fxBus = this.ac.createGain();
      this.fxBus.gain.value = 1.0;
      this.fxBus.connect(this.master);

      // Lush Temple Courtyard Echo / Reverb Bus
      const dly1 = this.ac.createDelay(0.6);
      dly1.delayTime.value = 0.145;
      const dly2 = this.ac.createDelay(0.6);
      dly2.delayTime.value = 0.27;
      const fb = this.ac.createGain();
      fb.gain.value = 0.26;
      const lpf = this.ac.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 2600;
      this.wetSend = this.ac.createGain();
      this.wetSend.gain.value = 0.32;
      this.wetSend.connect(dly1);
      dly1.connect(lpf);
      lpf.connect(dly2);
      dly2.connect(fb);
      fb.connect(dly1);
      dly1.connect(this.master);
      dly2.connect(this.master);

      // Reusable 1.8s filtered pink/white noise buffer
      const len = Math.floor(this.ac.sampleRate * 1.8);
      this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.055;
        b1 = 0.985 * b1 + w * 0.075;
        b2 = 0.95 * b2 + w * 0.12;
        ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.42) * 0.85));
      }
    }
    if (this.ac && this.ac.state === 'suspended') {
      this.ac.resume().catch(() => {});
    }
    return this.ac;
  }

  private startBgmLoop() {
    if (this.timer !== null || typeof window === 'undefined') return;
    this.timer = window.setInterval(() => {
      if (!this.ac || this.ac.state !== 'running') return;
      const idx = this.step % MEL.length;
      const f = SCALE[MEL[idx]];
      this.pluck(f, 0.78, 0.056, 0, true);
      if (idx % 4 === 0) this.pluck(f * 1.5, 0.56, 0.028, 0.18, true);
      const b = BASS[idx];
      if (b >= 0) this.tone(98 + b * 6, 36, 0.25, 'sine', 0.11, 0, false);
      if (idx === 0 || idx === 8) this.noise(0.06, 3800, 1400, 0.024, 0, 'highpass', 1.2, false);
      this.step++;
    }, 380);
  }

  unlock() {
    const c = this.initCtx();
    if (!c) return;
    this.unlocked = true;
    if (c.state === 'suspended') c.resume().catch(() => {});
    this.startBgmLoop();
  }

  private tone(
    f1: number,
    f2: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
    wet = false
  ) {
    const c = this.initCtx();
    if (!c || !this.fxBus) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f1), t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(g);
    g.connect(this.fxBus);
    if (wet && this.wetSend) g.connect(this.wetSend);
    o.start(t);
    o.stop(t + dur + 0.04);
  }

  private fm(
    carF1: number,
    carF2: number,
    modF: number,
    modDepth: number,
    dur: number,
    vol: number,
    delay = 0,
    wet = true
  ) {
    const c = this.initCtx();
    if (!c || !this.fxBus) return;
    const t = c.currentTime + delay;
    const car = c.createOscillator();
    const mod = c.createOscillator();
    const modG = c.createGain();
    const g = c.createGain();
    car.type = 'sine';
    mod.type = 'triangle';
    car.frequency.setValueAtTime(Math.max(30, carF1), t);
    if (carF2) car.frequency.exponentialRampToValueAtTime(Math.max(30, carF2), t + dur);
    mod.frequency.setValueAtTime(modF, t);
    modG.gain.setValueAtTime(modDepth, t);
    modG.gain.exponentialRampToValueAtTime(Math.max(1, modDepth * 0.08), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    mod.connect(modG);
    modG.connect(car.frequency);
    car.connect(g);
    g.connect(this.fxBus);
    if (wet && this.wetSend) g.connect(this.wetSend);
    mod.start(t);
    car.start(t);
    mod.stop(t + dur + 0.04);
    car.stop(t + dur + 0.04);
  }

  private pluck(freq: number, dur: number, vol: number, delay = 0, wet = true) {
    const c = this.initCtx();
    if (!c || !this.fxBus) return;
    const t = c.currentTime + delay;
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    const flt = c.createBiquadFilter();
    const g = c.createGain();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 2.002, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(freq * 6, t);
    flt.frequency.exponentialRampToValueAtTime(freq * 1.2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o1.connect(flt);
    o2.connect(flt);
    flt.connect(g);
    g.connect(this.fxBus);
    if (wet && this.wetSend) g.connect(this.wetSend);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.04);
    o2.stop(t + dur + 0.04);
  }

  private noise(
    dur: number,
    f1: number,
    f2: number,
    vol: number,
    delay = 0,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.6,
    wet = false
  ) {
    const c = this.initCtx();
    if (!c || !this.noiseBuf || !this.fxBus) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const offset = Math.random() * Math.max(0.05, 1.7 - dur);
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(Math.max(40, f1), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(flt);
    flt.connect(g);
    g.connect(this.fxBus);
    if (wet && this.wetSend) g.connect(this.wetSend);
    s.start(t, offset, Math.min(dur + 0.04, 1.75));
  }

  private gong(base = 148, dur = 1.35, vol = 0.16, delay = 0) {
    [1, 1.52, 2.13, 2.94, 3.81].forEach((r, i) => {
      this.fm(base * r, base * r * 0.985, base * r * 1.41, 45 / (i + 1), dur * (1 - i * 0.12), vol / (i + 1), delay, true);
    });
    this.noise(0.18, 950, 240, vol * 0.85, delay, 'bandpass', 1.2, true);
  }

  play(id: string) {
    if (!this.unlocked) this.unlock();
    switch (id) {
      case 'aa':
        this.noise(0.09, 2800, 680, 0.13, 0, 'bandpass', 1.4);
        this.tone(310, 120, 0.08, 'triangle', 0.09);
        break;
      case 'hit':
        this.tone(168, 44, 0.12, 'sine', 0.24);
        this.noise(0.08, 1200, 220, 0.16, 0, 'lowpass', 1.2);
        break;
      case 'crit':
        this.tone(145, 36, 0.24, 'sawtooth', 0.19);
        this.fm(880, 1420, 320, 180, 0.2, 0.14, 0, true);
        this.noise(0.16, 1800, 280, 0.22);
        break;
      case 'parry':
        this.tone(420, 740, 0.16, 'triangle', 0.12, 0, true);
        this.noise(0.14, 2400, 4200, 0.11, 0, 'bandpass', 2.4);
        break;
      case 'parry_clang':
        this.fm(1640, 1480, 2320, 620, 0.45, 0.22, 0, true);
        this.fm(2480, 2120, 3490, 440, 0.35, 0.16, 0.015, true);
        this.tone(180, 42, 0.22, 'sine', 0.28);
        this.noise(0.12, 4800, 1800, 0.22, 0, 'highpass', 1.5, true);
        break;
      case 'perfect_dodge':
        this.tone(587, 1175, 0.24, 'sine', 0.16, 0, true);
        this.tone(880, 1760, 0.28, 'triangle', 0.11, 0.03, true);
        this.noise(0.22, 4200, 900, 0.16, 0, 'bandpass', 2.0, true);
        break;
      case 'shield_break':
        [1850, 1420, 1100, 780].forEach((f, i) => this.fm(f, f * 0.65, f * 1.6, 260, 0.28, 0.12, i * 0.025, true));
        this.tone(140, 32, 0.35, 'sawtooth', 0.24);
        this.noise(0.28, 3600, 420, 0.25, 0, 'bandpass', 1.1, true);
        break;
      case 'boss_charge':
        this.tone(110, 240, 0.38, 'sawtooth', 0.11, 0, true);
        this.noise(0.32, 320, 1600, 0.14, 0, 'bandpass', 2.2, true);
        break;
      case 'phase_roar':
        this.gong(118, 1.6, 0.22, 0);
        this.tone(125, 36, 0.85, 'sawtooth', 0.22, 0.04, true);
        this.noise(0.75, 680, 110, 0.28, 0.04, 'bandpass', 1.1, true);
        break;
      case 'tp_q':
      case 'dragon':
        this.tone(165, 42, 0.65, 'sawtooth', 0.2, 0, true);
        this.tone(98, 28, 0.72, 'sine', 0.3, 0, true);
        this.fm(240, 88, 115, 220, 0.52, 0.16, 0.02, true);
        this.noise(0.62, 620, 95, 0.28, 0, 'bandpass', 1.1, true);
        break;
      case 'tp_w':
      case 'vortex':
        this.noise(0.32, 360, 2400, 0.24, 0, 'bandpass', 1.8, true);
        this.tone(140, 560, 0.28, 'sawtooth', 0.14, 0, true);
        this.fm(520, 840, 260, 140, 0.26, 0.12, 0.06, true);
        break;
      case 'tp_e':
        this.tone(130, 26, 0.62, 'sine', 0.34, 0, true);
        this.tone(195, 45, 0.45, 'sawtooth', 0.18, 0.02, true);
        this.noise(0.55, 850, 90, 0.32, 0, 'lowpass', 1.0, true);
        this.gong(165, 0.85, 0.14, 0.04);
        break;
      case 'tp_r':
        this.gong(110, 1.8, 0.24, 0);
        [0, 0.09, 0.18, 0.27].forEach((d, i) => {
          this.tone(180 - i * 14, 38, 0.75, 'sawtooth', 0.17, d, true);
          this.noise(0.68, 720 + i * 120, 90, 0.22, d, 'bandpass', 1.2, true);
        });
        this.tone(92, 26, 1.1, 'sine', 0.34, 0.05, true);
        break;
      case 'dd_q':
      case 'sword':
        this.fm(1560, 820, 640, 320, 0.2, 0.14, 0, true);
        this.fm(2180, 1140, 920, 260, 0.18, 0.1, 0.08, true);
        this.noise(0.15, 5200, 1600, 0.13, 0, 'highpass', 1.4, true);
        break;
      case 'dd_w':
      case 'flash':
        this.noise(0.18, 3800, 1100, 0.16, 0, 'bandpass', 1.9, true);
        this.pluck(659.25, 0.32, 0.09, 0, true);
        this.pluck(987.77, 0.34, 0.08, 0.035, true);
        this.tone(520, 1380, 0.14, 'sine', 0.12, 0, true);
        break;
      case 'dd_e':
        this.tone(110, 220, 0.65, 'sine', 0.22, 0, true);
        this.fm(185, 92, 44, 140, 0.7, 0.16, 0, true);
        this.noise(0.6, 280, 1100, 0.18, 0, 'bandpass', 2.4, true);
        break;
      case 'dd_r':
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
          this.fm(f * 1.4, f * 0.72, f * 0.85, 340, 0.32, 0.11, i * 0.055, true);
          this.noise(0.14, 4800, 1500, 0.1, i * 0.06, 'bandpass', 2.0, true);
        });
        this.gong(196, 1.3, 0.14, 0);
        break;
      case 'ht_q':
      case 'ice':
        [1318.5, 1760, 2093, 2637].forEach((f, i) => {
          this.fm(f, f * 0.94, f * 2.1, 180, 0.28, 0.085, i * 0.025, true);
        });
        this.noise(0.16, 6200, 2800, 0.12, 0, 'highpass', 1.8, true);
        break;
      case 'ht_w':
        this.gong(261.63, 1.1, 0.16, 0);
        this.tone(392, 784, 0.32, 'sine', 0.14, 0.02, true);
        this.noise(0.22, 2400, 800, 0.14, 0, 'bandpass', 1.8, true);
        break;
      case 'ht_e':
        [2349, 1975, 1568, 1175].forEach((f, i) => this.fm(f, f * 0.7, f * 1.7, 320, 0.34, 0.11, i * 0.03, true));
        this.noise(0.32, 5400, 900, 0.22, 0, 'bandpass', 1.5, true);
        this.tone(160, 52, 0.26, 'sine', 0.22);
        break;
      case 'ht_r':
        this.tone(220, 62, 0.6, 'sine', 0.24, 0, true);
        this.fm(660, 1760, 330, 280, 0.55, 0.13, 0, true);
        this.gong(130.81, 1.7, 0.22, 0.48);
        this.noise(0.65, 3800, 140, 0.3, 0.48, 'lowpass', 1.0, true);
        break;
      case 'cmt_q':
        [880, 1174.66, 1318.5].forEach((f, i) => {
          this.fm(f, f * 0.62, f * 1.5, 240, 0.22, 0.11, i * 0.06, true);
        });
        this.noise(0.18, 3400, 1200, 0.12, 0, 'bandpass', 2.0, true);
        break;
      case 'cmt_w':
      case 'flame':
        this.noise(0.46, 2200, 190, 0.28, 0, 'bandpass', 1.2, true);
        this.tone(210, 52, 0.36, 'sawtooth', 0.16, 0, true);
        this.fm(440, 160, 180, 190, 0.3, 0.12, 0.02, true);
        break;
      case 'cmt_e':
      case 'bell':
        this.gong(146.83, 1.45, 0.2, 0);
        this.tone(110, 32, 0.55, 'sine', 0.28, 0.04, true);
        break;
      case 'cmt_r':
        this.gong(110, 2.0, 0.25, 0);
        this.gong(220, 1.6, 0.16, 0.18);
        this.noise(0.85, 2400, 160, 0.28, 0.06, 'bandpass', 1.1, true);
        this.tone(130, 34, 0.95, 'sawtooth', 0.2, 0.05, true);
        break;
      case 'heal':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.pluck(f, 0.5, 0.09, i * 0.055, true));
        break;
      case 'kill':
      case 'pvp_gong':
        this.gong(174.61, 1.5, 0.22, 0);
        [440, 587.33, 880].forEach((f, i) => this.pluck(f, 0.55, 0.1, i * 0.07, true));
        break;
      case 'vn_tick':
        this.tone(920 + Math.random() * 140, 620, 0.028, 'triangle', 0.022);
        break;
      case 'ui':
        this.pluck(659.25, 0.16, 0.065, 0, false);
        break;
    }
  }

  toggle(): boolean {
    this.volHigh = !this.volHigh;
    this.unlock();
    if (this.outGain) this.outGain.gain.value = this.volHigh ? 0.88 : 0.48;
    this.play('ui');
    return true;
  }

  isOn(): boolean {
    return true;
  }

  isHigh(): boolean {
    return this.volHigh;
  }
}

export const AudioFX = new WuxiaAudioEngine();
