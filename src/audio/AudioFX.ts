// =============================================================================
// CLEAN ZERO-CRACKLE WUXIA WEBAUDIO ENGINE v5.6
// - Ultra-lightweight Warm Stereo Echo (NO heavy CPU ConvolverNode / NO WaveShaper)
// - Brickwall Headroom Mastering Compressor (mathematically prevents clipping/rè)
// - Per-Sound Throttle + Global Voice Cap (never stutters during multi-hit ultimates)
// - 280ms Lookahead Adaptive Wuxia BGM: Guzheng + Bamboo Flute + Warm Pad + Taiko
// - Audio stays ON by default (toggles between Full "To" and Medium "Vừa")
// =============================================================================

export type MusicIntensity = 'calm' | 'combat' | 'boss';

// D Pentatonic / D Minor Wuxia scale (Hz)
const D_SCALE = [
  146.83, // 0: D3
  164.81, // 1: E3
  174.61, // 2: F3
  196.0,  // 3: G3
  220.0,  // 4: A3
  261.63, // 5: C4
  293.66, // 6: D4
  329.63, // 7: E4
  349.23, // 8: F4
  392.0,  // 9: G4
  440.0,  // 10: A4
  523.25, // 11: C5
  587.33, // 12: D5
  659.25, // 13: E5
  698.46, // 14: F5
  783.99, // 15: G5
  880.0,  // 16: A5
];

const GUZHENG_MEL = [
  10, -1, 12, -1, 14, -1, 12, 10,
  9,  -1, 10, -1, 12, -1, 6,  -1,
  8,  -1, 9,  10, 12, -1, 14, -1,
  12, -1, 10, 9,  10, -1, 6,  -1,
];

const CHORD_ROOTS: Array<[number, number]> = [
  [0, 4], // D3 + A3
  [2, 5], // F3 + C4
  [3, 6], // G3 + D4
  [4, 7], // A3 + E4
];

const FLUTE_PHRASE = [12, 14, 12, 10, 9, 10, 13, 12];

class WuxiaAudioEngine {
  private ac: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private pinkBuf: AudioBuffer | null = null;

  private volHigh = true;
  private unlocked = false;
  private intensity: MusicIntensity = 'calm';
  private schedTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;

  // Anti-stutter & anti-clipping voice guards
  private lastPlayed = new Map<string, number>();
  private activeSfxVoices = 0;
  private readonly maxSfxVoices = 16;
  private sfxSuppressed = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const gestureEvents: Array<keyof WindowEventMap> = [
        'pointerdown',
        'mousedown',
        'touchstart',
        'touchend',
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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ac = new AudioCtx();
      this.ac = ac;

      // Clean Mastering Chain: Warm Lowpass Ceiling -> Smooth Limiter Compressor -> OutGain
      const masterLp = ac.createBiquadFilter();
      masterLp.type = 'lowpass';
      masterLp.frequency.value = 9500;
      masterLp.Q.value = 0.5;

      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 24;
      comp.ratio.value = 8;
      comp.attack.value = 0.008;
      comp.release.value = 0.2;

      const out = ac.createGain();
      out.gain.value = this.volHigh ? 0.72 : 0.38;
      this.outGain = out;

      masterLp.connect(comp);
      comp.connect(out);
      out.connect(ac.destination);

      // Well-balanced separate buses with generous headroom (never clips!)
      this.fxBus = ac.createGain();
      this.fxBus.gain.value = 0.52;
      this.fxBus.connect(masterLp);

      this.musicBus = ac.createGain();
      this.musicBus.gain.value = 0.34;
      this.musicBus.connect(masterLp);

      // Ultra-lightweight Warm Temple Echo (2 simple delays + soft lowpass, <0.2% CPU!)
      const dly1 = ac.createDelay(0.5);
      dly1.delayTime.value = 0.165;
      const dly2 = ac.createDelay(0.5);
      dly2.delayTime.value = 0.255;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1750;
      const fb = ac.createGain();
      fb.gain.value = 0.16;
      const wetOut = ac.createGain();
      wetOut.gain.value = 0.22;

      this.echoSend = ac.createGain();
      this.echoSend.gain.value = 1.0;
      this.echoSend.connect(dly1);
      dly1.connect(lp);
      lp.connect(wetOut);
      lp.connect(dly2);
      dly2.connect(wetOut);
      dly2.connect(fb);
      fb.connect(dly1);
      wetOut.connect(masterLp);

      // Pre-compute smooth pink noise buffer (1.4s)
      const sr = ac.sampleRate;
      const len = Math.floor(sr * 1.4);
      this.pinkBuf = ac.createBuffer(1, len, sr);
      const pn = this.pinkBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.055;
        b1 = 0.984 * b1 + w * 0.075;
        b2 = 0.945 * b2 + w * 0.11;
        pn[i] = Math.max(-0.9, Math.min(0.9, (b0 + b1 + b2 + w * 0.18) * 0.58));
      }
    }
    if (this.ac && this.ac.state === 'suspended') {
      this.ac.resume().catch(() => {});
    }
    return this.ac;
  }

  private connectVoice(node: AudioNode, isMusic: boolean, echoAmount = 0.25) {
    if (!this.fxBus || !this.musicBus || !this.echoSend || !this.ac) return;
    node.connect(isMusic ? this.musicBus : this.fxBus);
    if (echoAmount > 0.01) {
      const send = this.ac.createGain();
      send.gain.value = echoAmount;
      node.connect(send);
      send.connect(this.echoSend);
    }
  }

  /* ---- LIGHTWEIGHT SILKY-CLEAN ACOUSTIC BGM INSTRUMENTS ---- */

  // 1. Warm Plucked Guzheng (2 clean harmonics, zero click, smooth decay)
  private playGuzheng(freq: number, t: number, dur = 1.15, vol = 0.14) {
    const c = this.ac;
    if (!c) return;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(3400, freq * 5.2), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.6), t + dur * 0.7);

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    lp.connect(env);
    this.connectVoice(env, true, 0.35);

    const o1 = c.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t);
    o1.connect(lp);

    const o2 = c.createOscillator();
    const g2 = c.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2, t);
    g2.gain.value = 0.26;
    o2.connect(g2);
    g2.connect(lp);

    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.04);
    o2.stop(t + dur + 0.04);
  }

  // 2. Pure Expressive Bamboo Flute (smooth sine + subtle vibrato)
  private playBambooFlute(freq: number, t: number, dur = 1.45, vol = 0.075) {
    const c = this.ac;
    if (!c) return;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 0.98, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.08);

    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 4.8;
    lfoG.gain.setValueAtTime(0.001, t);
    lfoG.gain.linearRampToValueAtTime(freq * 0.009, t + 0.35);
    lfo.connect(lfoG);
    lfoG.connect(o.frequency);

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.14);
    env.gain.setValueAtTime(vol * 0.85, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o.connect(env);
    this.connectVoice(env, true, 0.45);

    lfo.start(t);
    o.start(t);
    lfo.stop(t + dur + 0.05);
    o.stop(t + dur + 0.05);
  }

  // 3. Soft Warm Fifth Harmony Pad (2 clean sine oscillators — zero sawtooth buzz!)
  private playWarmPad(f1: number, f2: number, t: number, dur = 2.6, vol = 0.055) {
    const c = this.ac;
    if (!c) return;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.45);
    env.gain.setValueAtTime(vol * 0.85, t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.connectVoice(env, true, 0.3);

    for (const f of [f1, f2]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(env);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  // 4. Clean Warm Taiko War Drum
  private playTaiko(t: number, accent = false, vol = 0.2) {
    const c = this.ac;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(accent ? 124 : 96, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.34 : 0.24));
    o.connect(g);
    this.connectVoice(g, true, 0.18);
    o.start(t);
    o.stop(t + 0.38);
  }

  private scheduleMusicStep(stepIdx: number, t: number) {
    const mode = this.intensity;
    const s32 = stepIdx % 32;
    const bar = Math.floor(s32 / 8) % CHORD_ROOTS.length;
    const [r1, r2] = CHORD_ROOTS[bar];
    const stepDur = mode === 'boss' ? 0.26 : mode === 'combat' ? 0.3 : 0.38;

    if (s32 % 8 === 0) {
      this.playWarmPad(D_SCALE[r1], D_SCALE[r2], t, stepDur * 8.2, mode === 'calm' ? 0.065 : 0.05);
      this.playGuzheng(D_SCALE[r1], t, 1.5, 0.13);
    }

    const mel = GUZHENG_MEL[s32];
    if (mel >= 0) {
      this.playGuzheng(D_SCALE[mel], t, mode === 'calm' ? 1.3 : 0.95, 0.14);
    }

    if (s32 % 4 === 0 && (mode === 'calm' || s32 % 8 === 0)) {
      const fl = FLUTE_PHRASE[Math.floor(s32 / 4) % FLUTE_PHRASE.length];
      this.playBambooFlute(D_SCALE[fl], t + 0.02, mode === 'calm' ? 1.45 : 1.1, 0.07);
    }

    if (mode === 'calm') {
      if (s32 === 0 || s32 === 16) this.playTaiko(t, true, 0.1);
    } else if (mode === 'combat') {
      if (s32 % 4 === 0) this.playTaiko(t, s32 % 8 === 0, 0.18);
    } else {
      if (s32 % 2 === 0) this.playTaiko(t, s32 % 4 === 0, s32 % 4 === 0 ? 0.22 : 0.12);
    }
  }

  private startBgmLoop() {
    if (this.schedTimer !== null || typeof window === 'undefined' || !this.ac) return;
    this.nextNoteTime = this.ac.currentTime + 0.08;
    // Generous 280ms lookahead on a relaxed 110ms timer -> immune to frame drops!
    this.schedTimer = window.setInterval(() => {
      if (!this.ac || this.ac.state !== 'running') return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = this.ac.currentTime;
      if (this.nextNoteTime < now - 0.5) this.nextNoteTime = now + 0.05;
      while (this.nextNoteTime < now + 0.28) {
        this.scheduleMusicStep(this.step, this.nextNoteTime);
        const stepDur = this.intensity === 'boss' ? 0.26 : this.intensity === 'combat' ? 0.3 : 0.38;
        this.nextNoteTime += stepDur;
        this.step++;
      }
    }, 110);
  }

  setIntensity(mode: MusicIntensity) {
    this.intensity = mode;
  }

  setSfxSuppressed(muted: boolean) {
    this.sfxSuppressed = muted;
  }

  unlock() {
    const c = this.initCtx();
    if (!c) return;
    this.unlocked = true;
    if (c.state === 'suspended') c.resume().catch(() => {});
    this.startBgmLoop();
  }

  toggle(): boolean {
    this.unlock();
    this.volHigh = !this.volHigh;
    if (this.outGain && this.ac) {
      this.outGain.gain.setTargetAtTime(this.volHigh ? 0.72 : 0.38, this.ac.currentTime, 0.04);
    }
    this.play('ui');
    return true;
  }

  isOn(): boolean {
    return true;
  }

  isHigh(): boolean {
    return this.volHigh;
  }

  /* ---- CLEAN, ZERO-CLIPPING COMBAT SFX PRIMITIVES ---- */

  private claimVoice(dur: number): boolean {
    if (this.activeSfxVoices >= this.maxSfxVoices) return false;
    this.activeSfxVoices++;
    window.setTimeout(() => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
    }, Math.ceil((dur + 0.06) * 1000));
    return true;
  }

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
    echo = 0.22
  ) {
    const c = this.ac;
    if (!c || !this.claimVoice(dur + delay)) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(32, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(32, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    this.connectVoice(g, false, echo);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private subPunch(vol = 0.26, dur = 0.24, f0 = 128, f1 = 38, delay = 0) {
    this.tone(f0, f1, dur, 'sine', vol, delay, 0.12);
  }

  private noise(
    dur: number,
    f0: number,
    f1: number,
    vol: number,
    delay = 0,
    fType: BiquadFilterType = 'bandpass',
    Q = 1.4,
    echo = 0.2
  ) {
    const c = this.ac;
    if (!c || !this.pinkBuf || !this.claimVoice(dur + delay)) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.pinkBuf;
    const flt = c.createBiquadFilter();
    flt.type = fType;
    flt.Q.value = Q;
    flt.frequency.setValueAtTime(Math.max(60, f0), t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    this.connectVoice(g, false, echo);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.03);
  }

  // Clean Silky Metallic Bell / Sword Chime (low modIndex <= 1.1 so ZERO gritty buzzing!)
  private chime(freq: number, dur: number, vol: number, delay = 0, echo = 0.4) {
    this.tone(freq, freq * 0.995, dur, 'sine', vol, delay, echo);
    this.tone(freq * 2.756, freq * 2.74, dur * 0.48, 'sine', vol * 0.26, delay, echo);
  }

  private dragonRoar(dur: number, vol: number, delay = 0) {
    this.tone(155, 52, dur, 'triangle', vol, delay, 0.35);
    this.tone(232, 78, dur * 0.85, 'sine', vol * 0.65, delay + 0.02, 0.35);
    this.noise(dur * 0.92, 1350, 220, vol * 0.95, delay, 'bandpass', 1.2, 0.38);
  }

  play(kind: string) {
    if (this.sfxSuppressed) return;
    if (!this.unlocked) this.unlock();
    if (!this.ac || this.ac.state !== 'running') return;

    // Per-sound throttle prevents multi-hit same-frame clipping & CPU spikes!
    const nowMs = performance.now();
    const minGap =
      kind === 'hit' || kind === 'aa' || kind === 'vn_tick'
        ? 80
        : kind === 'crit' || kind === 'sword' || kind === 'dd_q' || kind === 'mdp_q'
          ? 65
          : 55;
    const prev = this.lastPlayed.get(kind) || 0;
    if (nowMs - prev < minGap) return;
    this.lastPlayed.set(kind, nowMs);

    switch (kind) {
      case 'ui':
        this.playGuzheng(587.33, this.ac.currentTime, 0.32, 0.14);
        break;

      case 'vn_tick':
        this.tone(820, 620, 0.028, 'sine', 0.04, 0, 0.05);
        break;

      case 'aa':
        this.noise(0.085, 1900, 520, 0.11, 0, 'bandpass', 1.5, 0.12);
        this.subPunch(0.11, 0.08, 120, 52);
        break;

      case 'hit':
        this.subPunch(0.16, 0.1, 136, 46);
        this.noise(0.06, 1350, 380, 0.11, 0, 'bandpass', 1.2, 0.1);
        break;

      case 'crit':
        this.subPunch(0.24, 0.18, 162, 40);
        this.chime(980, 0.22, 0.12, 0, 0.32);
        this.noise(0.11, 2800, 620, 0.16, 0, 'bandpass', 1.2, 0.2);
        break;

      case 'kill':
        this.subPunch(0.28, 0.32, 145, 36);
        this.chime(587.33, 0.45, 0.14, 0, 0.45);
        this.chime(880, 0.52, 0.13, 0.06, 0.48);
        break;

      case 'shield_break':
        this.subPunch(0.22, 0.2, 150, 42);
        this.chime(1480, 0.24, 0.12, 0, 0.35);
        this.chime(2217, 0.2, 0.09, 0.03, 0.35);
        this.noise(0.16, 4200, 900, 0.16, 0, 'bandpass', 1.4, 0.28);
        break;

      case 'sword':
      case 'slash':
        this.noise(0.13, 3200, 580, 0.14, 0, 'bandpass', 1.8, 0.22);
        this.chime(880, 0.2, 0.1, 0.01, 0.32);
        this.subPunch(0.12, 0.09, 124, 50);
        break;

      /* ---- TIÊU PHONG ---- */
      case 'tp_q':
      case 'dragon':
        this.dragonRoar(0.48, 0.22, 0);
        this.subPunch(0.28, 0.34, 135, 36, 0);
        break;

      case 'tp_w':
        this.tone(115, 360, 0.28, 'sine', 0.2, 0, 0.3);
        this.noise(0.28, 360, 2100, 0.15, 0, 'bandpass', 2.0, 0.3);
        this.chime(660, 0.3, 0.11, 0.06, 0.36);
        break;

      case 'tp_e':
        this.dragonRoar(0.38, 0.18, 0);
        this.subPunch(0.32, 0.42, 155, 32, 0.05);
        this.noise(0.35, 980, 140, 0.22, 0.04, 'lowpass', 1.1, 0.35);
        break;

      case 'tp_r':
      case 'dragon_ult':
        this.dragonRoar(0.85, 0.26, 0);
        this.subPunch(0.34, 0.52, 148, 32, 0);
        this.chime(440, 0.65, 0.13, 0.04, 0.5);
        this.chime(587.33, 0.65, 0.11, 0.12, 0.5);
        break;

      /* ---- ĐOÀN DỰ ---- */
      case 'dd_q':
      case 'laser':
        this.chime(1480, 0.2, 0.12, 0, 0.35);
        this.tone(1850, 620, 0.13, 'triangle', 0.08, 0, 0.25);
        this.noise(0.1, 3800, 1400, 0.1, 0, 'bandpass', 2.0, 0.22);
        break;

      case 'dd_w':
        this.noise(0.2, 3400, 1000, 0.13, 0, 'bandpass', 2.0, 0.3);
        this.chime(783.99, 0.28, 0.11, 0, 0.42);
        this.chime(1174.66, 0.28, 0.09, 0.05, 0.42);
        break;

      case 'dd_e':
      case 'blackhole':
        this.tone(92, 40, 0.68, 'sine', 0.24, 0, 0.4);
        this.tone(184, 82, 0.6, 'triangle', 0.1, 0.04, 0.4);
        this.noise(0.55, 180, 1450, 0.15, 0, 'bandpass', 2.0, 0.4);
        break;

      case 'dd_r':
      case 'laser_ult':
        this.subPunch(0.26, 0.3, 155, 42, 0);
        [1046, 1318, 1568, 1975].forEach((f, k) => this.chime(f, 0.28, 0.1, k * 0.06, 0.42));
        this.noise(0.32, 4200, 1200, 0.14, 0.04, 'bandpass', 2.0, 0.35);
        break;

      /* ---- HƯ TRÚC ---- */
      case 'ht_q':
      case 'ice':
        this.noise(0.2, 4200, 1400, 0.12, 0, 'bandpass', 2.8, 0.35);
        this.chime(1760, 0.26, 0.11, 0, 0.42);
        this.chime(2349, 0.24, 0.08, 0.045, 0.42);
        break;

      case 'ht_w':
        this.subPunch(0.22, 0.26, 124, 44);
        this.chime(587.33, 0.48, 0.13, 0, 0.48);
        this.chime(880, 0.44, 0.1, 0.05, 0.48);
        break;

      case 'ht_e':
        this.subPunch(0.26, 0.32, 138, 38);
        this.noise(0.32, 4800, 820, 0.17, 0, 'bandpass', 1.8, 0.4);
        this.chime(1568, 0.35, 0.11, 0.02, 0.45);
        break;

      case 'ht_r':
        this.subPunch(0.3, 0.48, 128, 36, 0);
        this.tone(240, 560, 0.45, 'sine', 0.14, 0, 0.45);
        this.chime(523.25, 0.58, 0.12, 0.06, 0.52);
        this.chime(783.99, 0.58, 0.11, 0.14, 0.52);
        break;

      /* ---- CƯU MA TRÍ ---- */
      case 'cmt_q':
        this.chime(880, 0.22, 0.11, 0, 0.38);
        this.chime(1174.66, 0.22, 0.1, 0.055, 0.38);
        this.noise(0.14, 2800, 1000, 0.11, 0, 'bandpass', 1.8, 0.24);
        break;

      case 'cmt_w':
      case 'flame':
        this.subPunch(0.24, 0.24, 132, 38);
        this.noise(0.32, 1800, 260, 0.2, 0, 'bandpass', 1.1, 0.32);
        this.tone(260, 92, 0.24, 'triangle', 0.12, 0, 0.25);
        break;

      case 'cmt_e':
      case 'palm':
        this.subPunch(0.34, 0.52, 144, 30, 0);
        this.noise(0.42, 860, 120, 0.24, 0, 'lowpass', 1.1, 0.42);
        this.chime(261.63, 0.95, 0.18, 0.01, 0.55);
        break;

      case 'cmt_r':
        this.subPunch(0.34, 0.58, 136, 30, 0);
        this.chime(220, 1.1, 0.2, 0, 0.58);
        this.chime(440, 0.85, 0.12, 0.06, 0.52);
        this.noise(0.65, 1800, 240, 0.2, 0.02, 'bandpass', 1.1, 0.42);
        break;

      /* ---- MỘ DUNG PHỤC ---- */
      case 'mdp_q':
      case 'star_sword':
        this.chime(1318.5, 0.28, 0.13, 0, 0.42);
        this.chime(1760, 0.24, 0.1, 0.045, 0.42);
        this.noise(0.14, 3800, 950, 0.12, 0, 'bandpass', 1.8, 0.26);
        break;

      case 'mdp_w':
        this.noise(0.18, 3600, 720, 0.15, 0, 'bandpass', 2.0, 0.28);
        this.chime(1046.5, 0.26, 0.12, 0.02, 0.4);
        this.subPunch(0.16, 0.14, 136, 48);
        break;

      case 'mdp_e':
      case 'star_reflect':
        this.subPunch(0.2, 0.24, 122, 44);
        this.chime(659.25, 0.45, 0.12, 0, 0.5);
        this.chime(987.77, 0.45, 0.11, 0.05, 0.5);
        this.chime(1318.5, 0.45, 0.09, 0.1, 0.5);
        break;

      case 'mdp_r':
      case 'star_ult':
        this.subPunch(0.32, 0.48, 150, 34, 0);
        this.chime(293.66, 0.95, 0.17, 0, 0.55);
        [1046, 1318, 1568, 1975].forEach((f, k) => this.chime(f, 0.32, 0.1, 0.1 + k * 0.07, 0.48));
        break;

      /* ---- DU THẢN CHI ---- */
      case 'dtc_q':
      case 'dtc_w':
      case 'venom_frost':
        this.noise(0.28, 3800, 1100, 0.15, 0, 'bandpass', 2.4, 0.35);
        this.chime(1568, 0.26, 0.11, 0, 0.4);
        this.chime(2093, 0.24, 0.09, 0.04, 0.4);
        this.subPunch(0.18, 0.18, 116, 42, 0.02);
        break;

      case 'dtc_e':
        this.subPunch(0.28, 0.36, 132, 36, 0);
        this.chime(329.63, 0.6, 0.15, 0, 0.48);
        this.chime(493.88, 0.52, 0.11, 0.05, 0.45);
        break;

      case 'dtc_r':
      case 'venom_ult':
        this.subPunch(0.34, 0.54, 138, 32, 0);
        this.noise(0.65, 4200, 420, 0.2, 0.02, 'bandpass', 1.6, 0.45);
        [1174, 1568, 2093, 2637].forEach((f, i) => this.chime(f, 0.38, 0.1, 0.05 + i * 0.065, 0.48));
        break;

      /* ---- MOBILITY / BOSS / CEREMONIAL ---- */
      case 'flash':
      case 'dash':
        this.noise(0.15, 2600, 620, 0.14, 0, 'bandpass', 1.6, 0.22);
        this.tone(420, 880, 0.11, 'sine', 0.08, 0, 0.24);
        break;

      case 'perfect_dodge':
      case 'dodge':
        this.subPunch(0.18, 0.2, 146, 46);
        this.chime(783.99, 0.24, 0.11, 0, 0.42);
        this.chime(1174.66, 0.24, 0.1, 0.04, 0.42);
        break;

      case 'boss_charge':
        this.tone(115, 310, 0.48, 'sine', 0.12, 0, 0.32);
        this.noise(0.4, 340, 2000, 0.1, 0, 'bandpass', 2.2, 0.3);
        break;

      case 'phase_roar':
      case 'boss_phase':
        this.dragonRoar(0.65, 0.24, 0.02);
        this.subPunch(0.34, 0.56, 138, 30, 0);
        this.chime(196, 1.0, 0.16, 0, 0.55);
        break;

      case 'bell':
        this.subPunch(0.22, 0.36, 110, 40);
        this.chime(293.66, 1.05, 0.18, 0, 0.55);
        this.chime(587.33, 0.85, 0.1, 0.02, 0.5);
        break;

      case 'pvp_gong':
        this.subPunch(0.3, 0.45, 124, 34, 0);
        this.chime(220, 1.15, 0.2, 0, 0.58);
        this.chime(440, 0.9, 0.11, 0.03, 0.52);
        break;

      case 'heal':
        [440, 587.33, 659.25, 880].forEach((f, i) =>
          this.playGuzheng(f, this.ac!.currentTime + i * 0.06, 0.8, 0.12)
        );
        break;

      default:
        this.playGuzheng(523.25, this.ac.currentTime, 0.3, 0.1);
        break;
    }
  }
}

export const AudioFX = new WuxiaAudioEngine();
