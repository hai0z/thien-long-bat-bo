// =============================================================================
// STUDIO CINEMATIC WUXIA WEBAUDIO ENGINE v5.5 PRO
// - Stereo Algorithmic Convolution Hall Reverb (2.3s Temple Courtyard IR)
// - Analog Soft-Clip Saturation + Warm LowShelf + Air Presence Mastering Chain
// - Lookahead-Scheduled Adaptive 4-Layer Soundtrack:
//     1. Plucked Guzheng (Multi-harmonic waveguide body + pitch-bend Án Âm)
//     2. Expressive Dizi / Xiao Bamboo Flute (Breath chiff + vibrato LFO)
//     3. Cinematic Bowed Strings / Erhu Pad (Formant-shaped lush harmony)
//     4. Adaptive War Taiko Drums & Cymbals (Calm -> Combat -> Boss Fury)
// - Multi-Layered AAA Foley & Elemental Skill SFX (Dragon Roar, FM Sword Clang,
//   Starlight Mirror, Ice-Silkworm Crystal Venom, Buddha Temple Gong, Sub Impacts)
// - Audio is permanently ON (cannot be muted), toggling Full (To) / Medium (Vừa)
// =============================================================================

export type MusicIntensity = 'calm' | 'combat' | 'boss';

// D Minor / Chinese Shang-Yu Pentatonic + dramatic passing tones (Hz)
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

// 32-step heroic Wuxia melody (16th-note / 8th-note phrasing, -1 = rest)
const GUZHENG_MEL = [
  10, -1, 12, 13, 14, -1, 12, 10,
  9,  -1, 10, 12, 10, -1, 6,  -1,
  8,  -1, 9,  10, 12, -1, 14, 16,
  14, 13, 12, 10, 9,  -1, 10, -1,
];

const GUZHENG_ARP = [
  6, 10, 12, 10, 8, 10, 14, 10,
  5, 9,  11, 9,  6, 10, 12, 9,
  4, 8,  10, 12, 6, 10, 14, 12,
  3, 7,  9,  12, 4, 10, 13, 10,
];

// 4-bar chord roots (indices into D_SCALE: Dm -> Bb/C -> F -> G -> A)
const CHORD_PROG: Array<[number, number, number]> = [
  [0, 4, 6],   // Dm (D3, A3, D4)
  [2, 5, 8],   // F  (F3, C4, F4)
  [3, 6, 9],   // Gm7/sus (G3, D4, G4)
  [4, 7, 10],  // Am / A5 (A3, E4, A4)
];

// Expressive bamboo flute long-phrase notes (triggered every 4 steps)
const FLUTE_PHRASE = [12, 14, 12, 10, 9, 10, 13, 12];

function makeSaturationCurve(drive = 1.65): Float32Array<ArrayBuffer> {
  const n = 2048;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

class WuxiaAudioEngine {
  private ac: AudioContext | null = null;
  private outGain: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private wetSend: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;

  private volHigh = true;
  private unlocked = false;
  private intensity: MusicIntensity = 'calm';
  private schedTimer: number | null = null;
  private nextNoteTime = 0;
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

  private buildStereoReverbIR(ac: AudioContext, duration = 2.35, decay = 2.8): AudioBuffer {
    const sr = ac.sampleRate;
    const len = Math.floor(sr * duration);
    const ir = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency absorption like wood & stone temple hall
        const damp = 0.24 + 0.55 * (1 - t);
        lp += damp * (white - lp);
        let sample = lp * env;
        // Subtle early courtyard stone reflections
        if (i === Math.floor(sr * (0.022 + ch * 0.007))) sample += 0.42;
        if (i === Math.floor(sr * (0.048 + ch * 0.011))) sample += 0.28;
        if (i === Math.floor(sr * (0.081 + ch * 0.009))) sample += 0.18;
        data[i] = sample * 0.52;
      }
    }
    return ir;
  }

  private initCtx(): AudioContext | null {
    if (!this.ac && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ac = new AudioCtx();
      this.ac = ac;

      // Studio Mastering Chain: LowShelf Warmth -> Air Shelf -> Analog Soft-Clip -> Compressor -> Output
      const lowWarm = ac.createBiquadFilter();
      lowWarm.type = 'lowshelf';
      lowWarm.frequency.value = 105;
      lowWarm.gain.value = 3.5;

      const airShelf = ac.createBiquadFilter();
      airShelf.type = 'highshelf';
      airShelf.frequency.value = 6200;
      airShelf.gain.value = 1.8;

      const saturator = ac.createWaveShaper();
      saturator.curve = makeSaturationCurve(1.45);
      saturator.oversample = '2x';

      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.knee.value = 16;
      comp.ratio.value = 5.5;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;

      const out = ac.createGain();
      out.gain.value = this.volHigh ? 0.92 : 0.48;
      this.outGain = out;

      lowWarm.connect(airShelf);
      airShelf.connect(saturator);
      saturator.connect(comp);
      comp.connect(out);
      out.connect(ac.destination);

      // Dedicated Dry FX Bus + Balanced Music Bus
      this.fxBus = ac.createGain();
      this.fxBus.gain.value = 1.05;
      this.fxBus.connect(lowWarm);

      this.musicBus = ac.createGain();
      this.musicBus.gain.value = 0.72;
      this.musicBus.connect(lowWarm);

      // Stereo Algorithmic Convolution Reverb Bus
      const convolver = ac.createConvolver();
      convolver.buffer = this.buildStereoReverbIR(ac, 2.35, 2.75);

      const revHp = ac.createBiquadFilter();
      revHp.type = 'highpass';
      revHp.frequency.value = 180;

      const revLp = ac.createBiquadFilter();
      revLp.type = 'lowpass';
      revLp.frequency.value = 4200;

      this.wetSend = ac.createGain();
      this.wetSend.gain.value = 0.36;
      this.wetSend.connect(revHp);
      revHp.connect(convolver);
      convolver.connect(revLp);
      revLp.connect(lowWarm);

      // Pre-build 2s White & Filtered Pink Noise Buffers
      const sr = ac.sampleRate;
      const len = Math.floor(sr * 2.0);
      this.noiseBuf = ac.createBuffer(1, len, sr);
      this.pinkBuf = ac.createBuffer(1, len, sr);
      const wn = this.noiseBuf.getChannelData(0);
      const pn = this.pinkBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        wn[i] = w;
        b0 = 0.997 * b0 + w * 0.055;
        b1 = 0.985 * b1 + w * 0.075;
        b2 = 0.95 * b2 + w * 0.12;
        b3 = 0.85 * b3 + w * 0.18;
        pn[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + w * 0.25) * 0.68));
      }
    }
    if (this.ac && this.ac.state === 'suspended') {
      this.ac.resume().catch(() => {});
    }
    return this.ac;
  }

  private routeToBus(
    node: AudioNode,
    isMusic: boolean,
    reverbSend = 0.35,
    pan = 0
  ) {
    if (!this.ac || !this.fxBus || !this.musicBus || !this.wetSend) return;
    let tail: AudioNode = node;
    if (pan !== 0 && typeof this.ac.createStereoPanner === 'function') {
      const panner = this.ac.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      node.connect(panner);
      tail = panner;
    }
    tail.connect(isMusic ? this.musicBus : this.fxBus);
    if (reverbSend > 0) {
      const send = this.ac.createGain();
      send.gain.value = reverbSend;
      tail.connect(send);
      send.connect(this.wetSend);
    }
  }

  /* ---- CINEMATIC ACOUSTIC INSTRUMENTS FOR ADAPTIVE SOUNDTRACK ---- */

  // 1. Studio Guzheng (Plucked Chinese Zither with wood resonance + fingernail pick + subtle Án Âm bend)
  private playGuzheng(freq: number, t: number, dur = 1.2, vol = 0.09, pan = 0, bend = false) {
    const c = this.ac;
    if (!c) return;
    const sum = c.createGain();
    sum.gain.setValueAtTime(0.0001, t);
    sum.gain.linearRampToValueAtTime(vol, t + 0.004);
    sum.gain.exponentialRampToValueAtTime(vol * 0.34, t + dur * 0.32);
    sum.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // Resonant paulownia-wood soundboard filter
    const body = c.createBiquadFilter();
    body.type = 'lowpass';
    body.Q.value = 1.6;
    body.frequency.setValueAtTime(Math.min(7200, freq * 11), t);
    body.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), t + dur * 0.72);
    sum.connect(body);
    this.routeToBus(body, true, 0.55, pan);

    // 3 detuned string harmonics (fundamental + bright 2nd + crisp metallic 3rd)
    const partials: Array<[number, number, OscillatorType]> = [
      [1, 0.62, 'triangle'],
      [2.002, 0.28, 'sine'],
      [3.005, 0.14, 'sine'],
    ];
    for (const [mult, amp, type] of partials) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      const f0 = freq * mult;
      osc.frequency.setValueAtTime(bend ? f0 * 0.94 : f0, t);
      if (bend) osc.frequency.exponentialRampToValueAtTime(f0, t + 0.065);
      g.gain.setValueAtTime(amp, t);
      osc.connect(g);
      g.connect(sum);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }

    // Crisp acrylic-nail pluck transient
    if (this.noiseBuf) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(5800, freq * 5.2);
      bp.Q.value = 3.2;
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol * 0.65, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
      src.connect(bp);
      bp.connect(ng);
      this.routeToBus(ng, true, 0.25, pan);
      src.start(t);
      src.stop(t + 0.025);
    }
  }

  // 2. Expressive Dizi / Xiao Bamboo Flute (Breath chiff + smooth vibrato)
  private playBambooFlute(freq: number, t: number, dur = 1.6, vol = 0.048, pan = 0.22) {
    const c = this.ac;
    if (!c) return;
    const osc = c.createOscillator();
    const osc2 = c.createOscillator();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.96, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
    osc2.frequency.setValueAtTime(freq * 2, t);

    // Delayed natural breath vibrato (5.2Hz)
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 5.2;
    lfoG.gain.setValueAtTime(0.001, t);
    lfoG.gain.linearRampToValueAtTime(freq * 0.012, t + Math.min(0.45, dur * 0.35));
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);

    const g1 = c.createGain();
    const g2 = c.createGain();
    g1.gain.value = 0.85;
    g2.gain.value = 0.14;

    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.14);
    env.gain.setValueAtTime(vol * 0.9, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const toneF = c.createBiquadFilter();
    toneF.type = 'lowpass';
    toneF.frequency.value = Math.min(3600, freq * 4.2);

    osc.connect(g1);
    osc2.connect(g2);
    g1.connect(toneF);
    g2.connect(toneF);
    toneF.connect(env);
    this.routeToBus(env, true, 0.72, pan);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);

    // Bamboo edge air-breath chiff
    if (this.pinkBuf) {
      const n = c.createBufferSource();
      n.buffer = this.pinkBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.1;
      bp.Q.value = 5.5;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(vol * 0.24, t + 0.07);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.55, dur * 0.55));
      n.connect(bp);
      bp.connect(ng);
      this.routeToBus(ng, true, 0.6, pan);
      n.start(t);
      n.stop(t + Math.min(0.6, dur * 0.6));
    }
  }

  // 3. Cinematic Lush Bowed Wuxia String Pad (Harmony chord bed)
  private playStringPad(freqs: number[], t: number, dur = 2.6, vol = 0.032) {
    const c = this.ac;
    if (!c) return;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.48);
    env.gain.setValueAtTime(vol * 0.88, t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    lp.Q.value = 0.8;
    lp.connect(env);
    this.routeToBus(env, true, 0.78, 0);

    for (const f of freqs) {
      for (const det of [-5.5, 5.5]) {
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = det;
        const og = c.createGain();
        og.gain.value = 0.16;
        osc.connect(og);
        og.connect(lp);
        osc.start(t);
        osc.stop(t + dur + 0.06);
      }
    }
  }

  // 4. Chinese War Taiko / Tanggu Drum (Deep skin thump + wooden rim)
  private playTaikoDrum(t: number, accent = false, vol = 0.18) {
    const c = this.ac;
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    const fStart = accent ? 142 : 108;
    const fEnd = accent ? 44 : 38;
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.42 : 0.28));
    osc.connect(g);
    this.routeToBus(g, true, 0.42, accent ? 0 : -0.15);
    osc.start(t);
    osc.stop(t + 0.45);

    if (this.pinkBuf) {
      const n = c.createBufferSource();
      n.buffer = this.pinkBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = accent ? 580 : 380;
      bp.Q.value = 1.6;
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol * 0.55, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      n.connect(bp);
      bp.connect(ng);
      this.routeToBus(ng, true, 0.3, 0);
      n.start(t);
      n.stop(t + 0.08);
    }
  }

  // Lookahead-accurate soundtrack scheduler (zero JS timer drift!)
  private scheduleMusicStep(stepIdx: number, t: number) {
    const mode = this.intensity;
    const s32 = stepIdx % 32;
    const barIdx = Math.floor(s32 / 8) % CHORD_PROG.length;
    const chord = CHORD_PROG[barIdx];

    // 1. Lush Cinematic String Chord Pad on every bar start
    if (s32 % 8 === 0) {
      const stepDur = mode === 'boss' ? 0.24 : mode === 'combat' ? 0.28 : 0.36;
      this.playStringPad(
        chord.map((idx) => D_SCALE[idx]),
        t,
        stepDur * 8.4,
        mode === 'calm' ? 0.036 : 0.028
      );
      // Warm resonant bass guzheng root
      this.playGuzheng(D_SCALE[chord[0]] * 0.5, t, 1.8, 0.085, -0.22, false);
    }

    // 2. Heroic Guzheng Lead Melody
    const melIdx = GUZHENG_MEL[s32];
    if (melIdx >= 0) {
      const bend = s32 % 8 === 0 || s32 % 8 === 4;
      this.playGuzheng(D_SCALE[melIdx], t, mode === 'calm' ? 1.45 : 1.05, 0.082, 0.16, bend);
    }

    // 3. Flowing Guzheng Counter-Arpeggio (adds motion & richness)
    if (mode !== 'calm' || s32 % 2 === 0) {
      const arpIdx = GUZHENG_ARP[s32];
      this.playGuzheng(D_SCALE[arpIdx], t, 0.72, mode === 'calm' ? 0.032 : 0.044, -0.28, false);
    }

    // 4. Soaring Dizi Bamboo Flute Phrase
    if (s32 % 4 === 0) {
      const flNote = FLUTE_PHRASE[Math.floor(s32 / 4) % FLUTE_PHRASE.length];
      if (mode === 'calm' || s32 % 8 === 0) {
        this.playBambooFlute(D_SCALE[flNote], t + 0.02, mode === 'calm' ? 1.4 : 1.1, 0.042, 0.26);
      }
    }

    // 5. Adaptive Chinese War Drums & Rim Clicks (Intensity scales smoothly!)
    if (mode === 'calm') {
      if (s32 === 0 || s32 === 16) this.playTaikoDrum(t, true, 0.09);
    } else if (mode === 'combat') {
      if (s32 % 4 === 0) this.playTaikoDrum(t, s32 % 8 === 0, 0.15);
      else if (s32 % 4 === 3) this.playTaikoDrum(t, false, 0.08);
    } else {
      // BOSS FURY: Driving heroic taiko war rhythm!
      if (s32 % 2 === 0) this.playTaikoDrum(t, s32 % 4 === 0, s32 % 4 === 0 ? 0.19 : 0.11);
      else if (s32 % 8 === 7) this.playTaikoDrum(t, false, 0.12);
    }
  }

  private startBgmLoop() {
    if (this.schedTimer !== null || typeof window === 'undefined' || !this.ac) return;
    this.nextNoteTime = this.ac.currentTime + 0.06;
    this.schedTimer = window.setInterval(() => {
      if (!this.ac || this.ac.state !== 'running') return;
      const now = this.ac.currentTime;
      if (this.nextNoteTime < now - 0.5) this.nextNoteTime = now + 0.04;
      while (this.nextNoteTime < now + 0.16) {
        this.scheduleMusicStep(this.step, this.nextNoteTime);
        const stepDur = this.intensity === 'boss' ? 0.24 : this.intensity === 'combat' ? 0.28 : 0.36;
        this.nextNoteTime += stepDur;
        this.step++;
      }
    }, 55);
  }

  setIntensity(mode: MusicIntensity) {
    this.intensity = mode;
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
      this.outGain.gain.setTargetAtTime(this.volHigh ? 0.92 : 0.48, this.ac.currentTime, 0.04);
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

  /* ---- AAA LAYERED COMBAT SYNTH PRIMITIVES ---- */

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
    reverb = 0.28,
    pan = 0
  ) {
    const c = this.ac;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(24, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    this.routeToBus(g, false, reverb, pan);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  // Deep cinematic sub-bass chest punch
  private subPunch(vol = 0.26, dur = 0.28, f0 = 138, f1 = 34, delay = 0) {
    this.tone(f0, f1, dur, 'sine', vol, delay, 0.18, 0);
    this.tone(f0 * 0.5, Math.max(26, f1 * 0.75), dur * 1.1, 'triangle', vol * 0.45, delay, 0.1, 0);
  }

  // Filtered stereo noise whoosh / crackle / hiss
  private noise(
    dur: number,
    f0: number,
    f1: number,
    vol: number,
    delay = 0,
    fType: BiquadFilterType = 'bandpass',
    Q = 1.6,
    reverb = 0.3,
    usePink = true,
    pan = 0
  ) {
    const c = this.ac;
    const buf = usePink ? this.pinkBuf : this.noiseBuf;
    if (!c || !buf) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = fType;
    flt.Q.value = Q;
    flt.frequency.setValueAtTime(Math.max(40, f0), t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.16));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    this.routeToBus(g, false, reverb, pan);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  // True Inharmonic FM Metallic Clang / Temple Bell / Spirit Sword Ring
  private fmMetal(
    carrierHz: number,
    modRatio: number,
    modIndex: number,
    dur: number,
    vol: number,
    delay = 0,
    reverb = 0.62,
    pan = 0
  ) {
    const c = this.ac;
    if (!c) return;
    const t = c.currentTime + delay;
    const car = c.createOscillator();
    const mod = c.createOscillator();
    const modG = c.createGain();
    const env = c.createGain();

    car.type = 'sine';
    mod.type = 'sine';
    car.frequency.setValueAtTime(carrierHz, t);
    mod.frequency.setValueAtTime(carrierHz * modRatio, t);

    modG.gain.setValueAtTime(carrierHz * modIndex, t);
    modG.gain.exponentialRampToValueAtTime(1, t + dur * 0.72);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modG);
    modG.connect(car.frequency);
    car.connect(env);
    this.routeToBus(env, false, reverb, pan);

    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.04);
    mod.stop(t + dur + 0.04);
  }

  // Cinematic Dual-Formant Monster / Celestial Dragon Roar
  private dragonFormantRoar(dur: number, vol: number, delay = 0) {
    const c = this.ac;
    if (!c) return;
    const t = c.currentTime + delay;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.06);
    env.gain.setValueAtTime(vol * 0.85, t + dur * 0.52);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // Throat & mouth resonant vocal formants sweeping downwards
    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3.8;
    f1.frequency.setValueAtTime(420, t);
    f1.frequency.exponentialRampToValueAtTime(145, t + dur);

    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 4.6;
    f2.frequency.setValueAtTime(1350, t);
    f2.frequency.exponentialRampToValueAtTime(440, t + dur);

    f1.connect(env);
    f2.connect(env);
    this.routeToBus(env, false, 0.58, 0);

    // Growling detuned sawtooth vocal cords
    for (const [hz0, hz1] of [
      [148, 62],
      [154, 65],
      [296, 126],
    ]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz0, t);
      o.frequency.exponentialRampToValueAtTime(hz1, t + dur);
      const og = c.createGain();
      og.gain.value = 0.34;
      o.connect(og);
      og.connect(f1);
      og.connect(f2);
      o.start(t);
      o.stop(t + dur + 0.04);
    }
  }

  /* ---- MASTER SOUND DISPATCHER (ALL 38+ SKILLS, IMPACTS, PARRIES, BOSSES, UI) ---- */
  play(kind: string) {
    if (!this.unlocked) this.unlock();
    if (!this.ac || this.ac.state !== 'running') return;

    switch (kind) {
      case 'ui':
        this.playGuzheng(587.33, this.ac.currentTime, 0.34, 0.08, 0, false);
        this.fmMetal(1174, 2.0, 0.4, 0.14, 0.04, 0.01, 0.35);
        break;

      case 'vn_tick':
        this.noise(0.018, 2200, 1400, 0.032, 0, 'bandpass', 4.5, 0.12, false);
        break;

      case 'aa':
        // Crisp martial whoosh + tight punch transient
        this.noise(0.1, 2400, 560, 0.12, 0, 'bandpass', 1.8, 0.18);
        this.subPunch(0.12, 0.09, 130, 48);
        break;

      case 'hit':
        this.subPunch(0.18, 0.11, 148, 42);
        this.noise(0.065, 1650, 420, 0.14, 0, 'bandpass', 1.4, 0.18);
        break;

      case 'crit':
        this.subPunch(0.28, 0.22, 178, 36);
        this.fmMetal(980, 2.76, 1.8, 0.26, 0.11, 0, 0.45, 0.15);
        this.noise(0.13, 3800, 620, 0.22, 0, 'bandpass', 1.2, 0.3);
        break;

      case 'kill':
        // Heroic kill confirmation: deep taiko slam + golden ascending bell chord!
        this.subPunch(0.32, 0.36, 150, 32);
        this.fmMetal(587.33, 2.0, 1.4, 0.52, 0.12, 0, 0.65, -0.15);
        this.fmMetal(880, 2.0, 1.2, 0.62, 0.11, 0.055, 0.72, 0.18);
        this.noise(0.18, 3200, 700, 0.14, 0, 'bandpass', 1.6, 0.38);
        break;

      case 'shield_break':
        // Crystalline barrier shatter + sub drop!
        this.subPunch(0.26, 0.24, 160, 38);
        [1760, 2349, 3136, 4186].forEach((f, i) =>
          this.fmMetal(f, 3.4, 2.2, 0.28, 0.08, i * 0.022, 0.55, (i - 1.5) * 0.35)
        );
        this.noise(0.22, 5800, 900, 0.22, 0, 'highpass', 1.3, 0.45, false);
        break;

      case 'sword':
      case 'slash':
        this.noise(0.15, 3800, 540, 0.18, 0, 'bandpass', 2.2, 0.28, false);
        this.fmMetal(840, 2.76, 1.35, 0.2, 0.075, 0.008, 0.42, -0.15);
        this.subPunch(0.13, 0.1, 125, 46);
        break;

      /* ---- TIÊU PHONG (GIÁNG LONG THẬP BÁT CHƯỞNG) ---- */
      case 'tp_q':
      case 'dragon':
        this.dragonFormantRoar(0.58, 0.22, 0);
        this.subPunch(0.32, 0.4, 138, 30, 0);
        this.noise(0.46, 1900, 260, 0.23, 0.02, 'bandpass', 1.1, 0.5);
        this.fmMetal(440, 1.5, 1.4, 0.42, 0.09, 0.04, 0.55);
        break;

      case 'tp_w':
        // Cầm Long Công: Vacuum suction pull + golden energy chains clink + armor up!
        this.tone(110, 380, 0.34, 'sine', 0.22, 0, 0.42);
        this.noise(0.34, 320, 2400, 0.18, 0, 'bandpass', 2.4, 0.45);
        this.fmMetal(660, 2.76, 1.6, 0.36, 0.1, 0.08, 0.58);
        break;

      case 'tp_e':
        // Phi Long Tại Thiên: Sky leap whoosh + seismic dragon earthslam!
        this.subPunch(0.38, 0.52, 160, 26, 0.06);
        this.dragonFormantRoar(0.48, 0.19, 0);
        this.noise(0.45, 1200, 120, 0.28, 0.04, 'lowpass', 1.2, 0.55);
        break;

      case 'tp_r':
      case 'dragon_ult':
        this.dragonFormantRoar(1.25, 0.3, 0);
        this.subPunch(0.4, 0.65, 152, 28, 0);
        this.subPunch(0.32, 0.5, 118, 30, 0.28);
        this.noise(1.1, 2400, 190, 0.28, 0.04, 'bandpass', 1.0, 0.65);
        [293.66, 440, 587.33, 880].forEach((f, idx) =>
          this.fmMetal(f, 2.0, 1.2, 0.78, 0.09, 0.05 + idx * 0.08, 0.72, (idx - 1.5) * 0.25)
        );
        break;

      /* ---- ĐOÀN DỰ (LỤC MẠCH THẦN KIẾM • LĂNG BA VI BỘ • BẮC MINH) ---- */
      case 'dd_q':
      case 'laser':
        this.fmMetal(1560, 2.76, 2.2, 0.24, 0.11, 0, 0.48, (Math.random() - 0.5) * 0.4);
        this.tone(2400, 680, 0.14, 'sawtooth', 0.06, 0, 0.35);
        this.noise(0.11, 5600, 1800, 0.12, 0, 'highpass', 1.4, 0.3, false);
        break;

      case 'dd_w':
        // Lăng Ba Vi Bộ: Silky wind-step whoosh + Daoist jade Bagua bell chimes!
        this.noise(0.24, 4200, 1100, 0.15, 0, 'bandpass', 2.4, 0.45, false);
        [783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) =>
          this.fmMetal(f, 2.0, 0.9, 0.3, 0.075, i * 0.032, 0.6, (i - 1.5) * 0.28)
        );
        break;

      case 'dd_e':
      case 'blackhole':
        this.tone(86, 36, 0.85, 'sine', 0.25, 0, 0.5);
        this.tone(172, 72, 0.78, 'sawtooth', 0.09, 0.04, 0.55);
        this.noise(0.75, 160, 1850, 0.18, 0, 'bandpass', 2.4, 0.62);
        this.fmMetal(320, 1.41, 2.4, 0.65, 0.08, 0.06, 0.7);
        break;

      case 'dd_r':
      case 'laser_ult':
        this.subPunch(0.28, 0.35, 165, 40, 0);
        for (let k = 0; k < 6; k++) {
          this.fmMetal(
            1180 + k * 210,
            2.76,
            2.1,
            0.28,
            0.09,
            k * 0.05,
            0.6,
            k % 2 === 0 ? -0.45 : 0.45
          );
          this.noise(0.09, 5200 - k * 250, 1400, 0.08, k * 0.05, 'bandpass', 2.4, 0.4, false);
        }
        break;

      /* ---- HƯ TRÚC (SINH TỬ PHÙ • TIỂU VÔ TƯỚNG • THIÊN SƠN LỤC DƯƠNG) ---- */
      case 'ht_q':
      case 'ice':
        this.noise(0.26, 5400, 1600, 0.15, 0, 'bandpass', 3.6, 0.5, false);
        [2093, 2793, 3520].forEach((f, i) =>
          this.fmMetal(f, 2.76, 1.3, 0.3, 0.085, i * 0.036, 0.62, (i - 1) * 0.3)
        );
        break;

      case 'ht_w':
        // Tiểu Vô Tướng Phản Kình: Resonant jade lotus shield pulse + harmonic swell!
        this.subPunch(0.24, 0.3, 128, 42);
        [523.25, 783.99, 1046.5].forEach((f, i) =>
          this.fmMetal(f, 2.0, 1.1, 0.58, 0.095, i * 0.04, 0.72, (i - 1) * 0.28)
        );
        this.noise(0.22, 1800, 3800, 0.12, 0, 'bandpass', 2.2, 0.45);
        break;

      case 'ht_e':
        // Thiên Sơn Chiết Mai Trận: Glacial crystal frost crack + deep chill burst!
        this.subPunch(0.3, 0.38, 142, 34);
        this.noise(0.42, 6200, 820, 0.22, 0, 'bandpass', 2.0, 0.58, false);
        [1567.98, 2349.32, 3135.96].forEach((f, i) =>
          this.fmMetal(f, 3.4, 1.9, 0.42, 0.09, i * 0.04, 0.68, (i - 1) * 0.35)
        );
        break;

      case 'ht_r':
        // Thiên Sơn Lục Dương Chưởng: Solar-Lunar Yin-Yang orbit -> Supernova!
        this.subPunch(0.34, 0.55, 130, 32, 0);
        this.tone(260, 620, 0.54, 'sine', 0.14, 0, 0.65);
        this.noise(0.55, 420, 4800, 0.2, 0, 'bandpass', 2.2, 0.62);
        [440, 659.25, 880, 1318.5].forEach((f, i) =>
          this.fmMetal(f, 2.41, 1.6, 0.68, 0.085, 0.06 + i * 0.07, 0.75, (i - 1.5) * 0.3)
        );
        break;

      /* ---- CƯU MA TRÍ (72 TUYỆT KỸ THIẾU LÂM • HỎA DIỄM ĐAO • NHƯ LAI THẦN CHƯỞNG) ---- */
      case 'cmt_q':
        // Niêm Hoa • Đa La Diệp Chỉ: Rapid brass sutra chimes + focused plasma zip
        [880, 1174.66, 1567.98].forEach((f, i) =>
          this.fmMetal(f, 2.76, 1.7, 0.24, 0.09, i * 0.05, 0.52, (i - 1) * 0.3)
        );
        this.noise(0.18, 3400, 1100, 0.14, 0, 'bandpass', 2.0, 0.32);
        break;

      case 'cmt_w':
      case 'flame':
        this.subPunch(0.25, 0.26, 135, 36);
        this.noise(0.38, 2200, 240, 0.24, 0, 'bandpass', 1.1, 0.45);
        this.tone(320, 88, 0.28, 'sawtooth', 0.11, 0, 0.35);
        this.fmMetal(640, 1.73, 1.4, 0.24, 0.065, 0.02, 0.38);
        break;

      case 'cmt_e':
      case 'palm':
        this.subPunch(0.4, 0.68, 148, 26, 0);
        this.noise(0.58, 950, 110, 0.3, 0, 'lowpass', 1.2, 0.6);
        this.fmMetal(220, 2.76, 2.8, 1.35, 0.18, 0.01, 0.9, 0);
        this.fmMetal(440, 2.0, 1.5, 1.0, 0.1, 0.04, 0.85, 0.2);
        break;

      case 'cmt_r':
        // 72 Tuyệt Kỹ • Đại Pháp Luân: Tibetan war horn + giant temple gong + fire storm!
        this.subPunch(0.42, 0.72, 136, 26, 0);
        this.fmMetal(196, 2.76, 3.0, 1.55, 0.2, 0, 0.92, 0);
        this.fmMetal(392, 2.0, 1.8, 1.2, 0.11, 0.04, 0.85, -0.22);
        this.fmMetal(587.33, 2.76, 1.4, 0.95, 0.09, 0.1, 0.82, 0.22);
        this.noise(0.95, 2200, 220, 0.25, 0.02, 'bandpass', 1.1, 0.65);
        break;

      /* ---- MỘ DUNG PHỤC (THAM HỢP CHỈ • YẾN TỬ PHI VÂN • ĐẨU CHUYỂN TINH DI) ---- */
      case 'mdp_q':
      case 'star_sword':
        this.fmMetal(1320, 2.76, 1.9, 0.34, 0.12, 0, 0.58, -0.22);
        this.fmMetal(1980, 2.0, 1.2, 0.28, 0.085, 0.045, 0.58, 0.24);
        this.noise(0.16, 4600, 950, 0.15, 0, 'bandpass', 2.0, 0.35, false);
        this.subPunch(0.16, 0.14, 132, 46);
        break;

      case 'mdp_w':
        // Yến Tử Phi Vân: Rapid silver sword arc + graceful silk windstep
        this.noise(0.22, 4400, 720, 0.17, 0, 'bandpass', 2.2, 0.4, false);
        this.fmMetal(1174.66, 2.76, 1.7, 0.3, 0.11, 0.02, 0.55, 0.2);
        this.subPunch(0.18, 0.16, 140, 44);
        break;

      case 'mdp_e':
      case 'star_reflect':
        this.subPunch(0.22, 0.28, 125, 42);
        [587.33, 880, 1174.66, 1760].forEach((f, i) =>
          this.fmMetal(f, 3.0, 1.5, 0.55, 0.095, i * 0.042, 0.75, (i - 1.5) * 0.3)
        );
        this.noise(0.26, 2600, 5200, 0.11, 0, 'bandpass', 3.4, 0.5, false);
        break;

      case 'mdp_r':
      case 'star_ult':
        this.subPunch(0.36, 0.58, 155, 30, 0);
        this.fmMetal(293.66, 2.76, 2.6, 1.28, 0.17, 0, 0.85, 0);
        for (let k = 0; k < 6; k++) {
          this.fmMetal(
            1046 + k * 195,
            2.76,
            2.0,
            0.36,
            0.088,
            0.12 + k * 0.065,
            0.65,
            ((k % 3) - 1) * 0.45
          );
        }
        this.noise(0.65, 3800, 450, 0.2, 0.1, 'bandpass', 1.6, 0.55);
        break;

      /* ---- DU THẢN CHI (BĂNG TẰM HÀN ĐỘC • DỊCH CÂN KINH • BĂNG TẰM VƯƠNG) ---- */
      case 'dtc_q':
      case 'dtc_w':
      case 'venom_frost':
        this.noise(0.34, 4800, 1200, 0.18, 0, 'bandpass', 3.2, 0.48, false);
        [1950, 2640, 3520].forEach((f, i) =>
          this.fmMetal(f, 3.4, 1.8, 0.26, 0.08, i * 0.035, 0.55, (i - 1) * 0.35)
        );
        this.subPunch(0.2, 0.22, 118, 36, 0.02);
        break;

      case 'dtc_e':
        // Dịch Cân Hộ Thể: Deep Shaolin golden chakra pulse + iron-mask roar + knockback thud!
        this.subPunch(0.32, 0.42, 134, 32, 0);
        this.fmMetal(293.66, 2.0, 1.6, 0.75, 0.13, 0, 0.72, 0);
        this.fmMetal(440, 2.0, 1.0, 0.65, 0.09, 0.05, 0.68, 0.2);
        this.noise(0.3, 1800, 320, 0.18, 0.02, 'bandpass', 1.5, 0.45);
        break;

      case 'dtc_r':
      case 'venom_ult':
        this.subPunch(0.4, 0.64, 140, 28, 0);
        this.noise(0.92, 5400, 380, 0.26, 0.02, 'bandpass', 1.8, 0.65);
        [1480, 2120, 2960, 3920, 4680].forEach((f, i) =>
          this.fmMetal(f, 3.85, 2.2, 0.48, 0.088, 0.05 + i * 0.06, 0.72, (i - 2) * 0.28)
        );
        this.dragonFormantRoar(0.7, 0.17, 0.08);
        break;

      /* ---- DEFENSIVE / MOBILITY / BOSS / CEREMONIAL ---- */
      case 'flash':
      case 'dash':
        this.noise(0.18, 3000, 620, 0.17, 0, 'bandpass', 1.8, 0.3);
        this.tone(440, 960, 0.12, 'sine', 0.09, 0, 0.34);
        break;

      case 'parry':
        // Parry stance activation: crisp metallic unsheathe ping
        this.fmMetal(1046.5, 2.41, 1.4, 0.22, 0.11, 0, 0.48);
        this.noise(0.1, 4200, 1600, 0.1, 0, 'bandpass', 2.6, 0.28, false);
        break;

      case 'parry_clang':
        // Sekiro / Wuxia Steel-On-Steel Perfect Parry Clang + Time-Slow Bass Drop!
        this.subPunch(0.34, 0.4, 172, 34, 0);
        this.fmMetal(1174.66, 2.76, 3.2, 0.68, 0.2, 0, 0.82, 0);
        this.fmMetal(2349.32, 1.62, 1.8, 0.48, 0.12, 0.015, 0.74, 0.25);
        this.noise(0.13, 6200, 1400, 0.17, 0, 'highpass', 1.6, 0.42, false);
        break;

      case 'perfect_dodge':
      case 'dodge':
        this.subPunch(0.2, 0.24, 150, 44);
        this.noise(0.2, 4600, 1400, 0.15, 0, 'bandpass', 2.4, 0.45, false);
        [783.99, 1174.66, 1567.98].forEach((f, i) =>
          this.fmMetal(f, 2.0, 0.9, 0.26, 0.085, i * 0.032, 0.58)
        );
        break;

      case 'boss_charge':
        // Ominous rising Qi gathering windup cue (helps players time Parry [C] by ear!)
        this.tone(110, 340, 0.55, 'sine', 0.13, 0, 0.48);
        this.noise(0.48, 320, 2600, 0.12, 0, 'bandpass', 2.8, 0.45);
        this.fmMetal(440, 1.5, 1.1, 0.38, 0.065, 0.08, 0.5);
        break;

      case 'phase_roar':
      case 'boss_phase':
        this.subPunch(0.42, 0.72, 142, 26, 0);
        this.dragonFormantRoar(0.85, 0.24, 0.04);
        this.fmMetal(146.83, 2.76, 3.2, 1.4, 0.18, 0, 0.9, 0);
        this.noise(0.65, 1600, 180, 0.26, 0.02, 'bandpass', 1.1, 0.65);
        break;

      case 'bell':
        this.subPunch(0.24, 0.45, 110, 38);
        this.fmMetal(293.66, 2.76, 2.2, 1.45, 0.17, 0, 0.88, 0);
        this.fmMetal(587.33, 2.0, 1.1, 1.15, 0.09, 0.015, 0.85, 0.15);
        this.fmMetal(880, 1.5, 0.8, 0.85, 0.055, 0.03, 0.8, -0.15);
        break;

      case 'pvp_gong':
        this.subPunch(0.36, 0.58, 128, 32, 0);
        this.fmMetal(196, 2.76, 3.0, 1.58, 0.21, 0, 0.92, 0);
        this.fmMetal(392, 2.41, 1.8, 1.22, 0.12, 0.02, 0.88, -0.2);
        this.noise(0.45, 2200, 420, 0.14, 0.01, 'bandpass', 1.3, 0.6);
        break;

      case 'heal':
        [440, 587.33, 659.25, 880].forEach((f, i) =>
          this.playGuzheng(f, this.ac!.currentTime + i * 0.055, 0.9, 0.088, (i - 1.5) * 0.25, false)
        );
        this.fmMetal(880, 2.0, 0.6, 0.5, 0.06, 0.12, 0.7);
        break;

      default:
        this.playGuzheng(523.25, this.ac.currentTime, 0.35, 0.07, 0, false);
        break;
    }
  }
}

export const AudioFX = new WuxiaAudioEngine();
