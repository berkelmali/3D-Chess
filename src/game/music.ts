// Müzik ve ambiyans: dosya gerektirmez, Web Audio ile çalışırken üretilir (telif yok, internet yok).
// Her temanın kendi dizisi, çalgıları ve ortam sesi var:
//   katedral: re minör org akorları, çan, alçak rüzgâr
//   Mısır: frijyen dominant ezgiler, ud benzeri tel, def ritmi, çöl rüzgârı
//   Viking: alçak dron, boru çağrıları, büyük davul, deniz ve rüzgâr
//   Japon: hirajoshi dizisi, koto, şakuhaçi benzeri flüt, dere sesi
//   Maya: pentatonik marimba, çıngırak, yarık davul, orman ve kuşlar
// Ruh hâli: menüde yumuşak, maçta tam, şahta kalp atışı eklenir, maç sonunda kısılır.

import { audioOutput, getAudioContext } from './sound';

export type MusicTheme = 'cathedral' | 'egypt' | 'viking' | 'japan' | 'maya';
export type MusicMood = 'menu' | 'game' | 'check' | 'end';

/** Tahta skininden müzik teması */
export function musicThemeForBoard(boardId: string | undefined | null): MusicTheme {
  switch (boardId) {
    case 'karnak':
      return 'egypt';
    case 'run-salonu':
      return 'viking';
    case 'kyoto':
      return 'japan';
    case 'kukulkan':
      return 'maya';
    default:
      return 'cathedral';
  }
}

const NOTE = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

type ThemeDef = {
  bpm: number;
  /** dizinin MIDI notaları (bir oktav, kök dahil) */
  scale: number[];
  /** her vuruşta çağrılır */
  beat: (b: number, t: number, spb: number) => void;
  /** tema başlarken sürekli sesler (dron, ortam); durdurma fonksiyonu döner */
  start: (t: number) => () => void;
};

let enabled = true;
let volume = 0.5;
let theme: MusicTheme = 'cathedral';
let mood: MusicMood = 'menu';

let ctx: AudioContext | null = null;
let bus: GainNode | null = null; // tema geçişleri için
let master: GainNode | null = null; // ses düzeyi + ruh hâli
let reverbIn: GainNode | null = null;
let dryIn: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let timer: number | null = null;
let nextBeatTime = 0;
let beatIndex = 0;
let stopSustain: (() => void) | null = null;
let running = false;
let seed = 1;

function rand() {
  // küçük, hızlı, tekrar edilebilir rastgele sayı üreteci
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

function moodGain() {
  return mood === 'menu' ? 0.7 : mood === 'end' ? 0.35 : 1;
}

function ensureGraph() {
  if (ctx && master) return true;
  ctx = getAudioContext();
  if (!ctx) return false;
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(audioOutput(ctx));
  bus = ctx.createGain();
  bus.gain.value = 1;
  bus.connect(master);
  dryIn = ctx.createGain();
  dryIn.connect(bus);
  // Yapay salon yankısı: üstel sönümlü gürültüden dürtü yanıtı
  const conv = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 4.2);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  conv.buffer = ir;
  reverbIn = ctx.createGain();
  reverbIn.connect(conv);
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  conv.connect(wet);
  wet.connect(bus);
  // 2 sn'lik döngülü gürültü (ortam sesleri ve vurmalılar için)
  const nlen = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, nlen, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
  return true;
}

/** Bir sesi kuru ve yankılı yollara bağlar */
function out(node: AudioNode, dry = 1, wet = 0.5) {
  if (!ctx || !dryIn || !reverbIn) return;
  if (dry > 0) {
    const g = ctx.createGain();
    g.gain.value = dry;
    node.connect(g);
    g.connect(dryIn);
  }
  if (wet > 0) {
    const g = ctx.createGain();
    g.gain.value = wet;
    node.connect(g);
    g.connect(reverbIn);
  }
}

// ---------------------------------------------------------------------------
// Çalgılar
// ---------------------------------------------------------------------------
function env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

/** Org / koro tabakası: yumuşak girişli akor */
function pad(freqs: number[], t: number, dur: number, peak = 0.05, type: OscillatorType = 'sawtooth', cutoff = 900) {
  if (!ctx) return;
  const g = ctx.createGain();
  env(g, t, peak, dur * 0.35, dur * 0.3, dur * 0.6);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  lp.Q.value = 0.4;
  lp.connect(g);
  out(g, 0.5, 0.9);
  for (const f of freqs) {
    for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur * 1.3 + 0.1);
    }
  }
}

/** Kilise çanı: uyumsuz kısmi sesler */
function bell(f: number, t: number, peak = 0.05) {
  if (!ctx) return;
  for (const [ratio, amp, dec] of [
    [1, 1, 3.5],
    [2.76, 0.45, 2.2],
    [5.4, 0.25, 1.2],
    [0.5, 0.35, 4]
  ]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * ratio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak * amp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g);
    out(g, 0.4, 1);
    o.start(t);
    o.stop(t + dec + 0.05);
  }
}

/** Telli çalgı (ud, koto): hızla kapanan filtreli testere dişi */
function pluck(f: number, t: number, peak = 0.06, decay = 0.9, bright = 3200) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(bright, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.2), t + decay * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(lp);
  lp.connect(g);
  out(g, 0.8, 0.45);
  o.start(t);
  o.stop(t + decay + 0.05);
}

/** Marimba: sinüs + 4. kısmi, kısa */
function marimba(f: number, t: number, peak = 0.07) {
  if (!ctx) return;
  for (const [ratio, amp, dec] of [
    [1, 1, 0.55],
    [4, 0.3, 0.12],
    [10, 0.08, 0.05]
  ]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * ratio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak * amp, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g);
    out(g, 0.9, 0.3);
    o.start(t);
    o.stop(t + dec + 0.05);
  }
}

/** Nefesli (şakuhaçi, boru): titreşimli sinüs/üçgen + nefes gürültüsü */
function flute(f: number, t: number, dur: number, peak = 0.045, type: OscillatorType = 'sine', breath = 0.35) {
  if (!ctx || !noiseBuf) return;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f * 0.985, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.18);
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.2;
  const vg = ctx.createGain();
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
  vib.connect(vg);
  vg.connect(o.frequency);
  const g = ctx.createGain();
  env(g, t, peak, 0.12, Math.max(0.05, dur - 0.5), 0.5);
  o.connect(g);
  out(g, 0.6, 0.8);
  o.start(t);
  vib.start(t);
  o.stop(t + dur + 0.2);
  vib.stop(t + dur + 0.2);
  if (breath > 0) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 6;
    const ng = ctx.createGain();
    env(ng, t, peak * breath, 0.08, Math.max(0.05, dur - 0.5), 0.4);
    n.connect(bp);
    bp.connect(ng);
    out(ng, 0.6, 0.6);
    n.start(t, rand() * 1.5);
    n.stop(t + dur + 0.2);
  }
}

/** Davul: perdesi düşen sinüs + kısa gürültü */
function drum(t: number, f = 70, peak = 0.18, decay = 0.5, noise = 0.3) {
  if (!ctx || !noiseBuf) return;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f * 2.2, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g);
  out(g, 1, 0.35);
  o.start(t);
  o.stop(t + decay + 0.05);
  if (noise > 0) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = f * 12;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(peak * noise, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    n.connect(lp);
    lp.connect(ng);
    out(ng, 1, 0.2);
    n.start(t, rand() * 1.5);
    n.stop(t + 0.15);
  }
}

/** Çıngırak / tef zili: tiz gürültü */
function shaker(t: number, peak = 0.025, decay = 0.06, freq = 7000) {
  if (!ctx || !noiseBuf) return;
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  n.connect(hp);
  hp.connect(g);
  out(g, 1, 0.25);
  n.start(t, rand() * 1.5);
  n.stop(t + decay + 0.02);
}

/** Kuş cıvıltısı: hızlı perde kayması */
function chirp(t: number, peak = 0.02) {
  if (!ctx) return;
  const base = 2200 + rand() * 1800;
  const n = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const tt = t + i * 0.11;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, tt);
    o.frequency.exponentialRampToValueAtTime(base * (1.3 + rand() * 0.4), tt + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tt);
    g.gain.exponentialRampToValueAtTime(peak, tt + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
    o.connect(g);
    out(g, 0.5, 0.7);
    o.start(tt);
    o.stop(tt + 0.1);
  }
}

/** Sürekli ortam sesi: filtreli gürültü, yavaşça kabarır */
function ambience(t: number, type: BiquadFilterType, freq: number, q: number, level: number, swellHz: number): () => void {
  if (!ctx || !noiseBuf) return () => {};
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 3);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = swellHz;
  const lg = ctx.createGain();
  lg.gain.value = level * 0.6;
  lfo.connect(lg);
  lg.connect(g.gain);
  const fl = ctx.createGain();
  fl.gain.value = freq * 0.25;
  lfo.connect(fl);
  fl.connect(f.frequency);
  n.connect(f);
  f.connect(g);
  out(g, 1, 0.3);
  n.start(t);
  lfo.start(t);
  return () => {
    const now = ctx!.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    n.stop(now + 1.6);
    lfo.stop(now + 1.6);
  };
}

/** Sürekli dron: birkaç alçak nota */
function drone(t: number, freqs: number[], level: number, type: OscillatorType, cutoff: number): () => void {
  if (!ctx) return () => {};
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 4);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  lp.connect(g);
  out(g, 0.7, 0.6);
  const oscs = freqs.flatMap((f) =>
    [-4, 4].map((d) => {
      const o = ctx!.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = d;
      o.connect(lp);
      o.start(t);
      return o;
    })
  );
  return () => {
    const now = ctx!.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    for (const o of oscs) o.stop(now + 1.6);
  };
}

// ---------------------------------------------------------------------------
// Ezgi üretimi: dizide küçük adımlarla rastgele yürüyüş
// ---------------------------------------------------------------------------
let melodyPos = 0;
function stepMelody(scale: number[], octaveBase: number, span = 2) {
  const total = scale.length * span;
  const step = pick([-2, -1, -1, 0, 1, 1, 2]);
  melodyPos = Math.max(0, Math.min(total - 1, melodyPos + step));
  const oct = Math.floor(melodyPos / scale.length);
  return NOTE(octaveBase + scale[melodyPos % scale.length] - scale[0] + oct * 12);
}

// ---------------------------------------------------------------------------
// Temalar
// ---------------------------------------------------------------------------
const THEMES: Record<MusicTheme, ThemeDef> = {
  cathedral: {
    bpm: 52,
    scale: [62, 64, 65, 67, 69, 70, 72],
    start: (t) => {
      const a = drone(t, [NOTE(38), NOTE(45)], 0.035, 'triangle', 380);
      const b = ambience(t, 'lowpass', 420, 0.6, 0.02, 0.05);
      return () => {
        a();
        b();
      };
    },
    beat: (b, t, spb) => {
      // i - VI - III - VII (re minör), her akor 8 vuruş
      const chords = [
        [50, 57, 62, 65],
        [46, 53, 58, 62],
        [53, 57, 60, 65],
        [48, 55, 60, 64]
      ];
      if (b % 8 === 0) pad(chords[(b / 8) % 4].map(NOTE), t, spb * 8.4, 0.022, 'sawtooth', 1100);
      if (b % 8 === 4 && rand() < 0.5) bell(NOTE(pick([74, 77, 81, 86])), t, 0.03);
      if (mood !== 'menu' && rand() < 0.35) flute(stepMelody([62, 64, 65, 67, 69, 70, 72], 62), t, spb * 1.8, 0.018, 'triangle', 0.15);
    }
  },
  egypt: {
    bpm: 88,
    scale: [62, 63, 66, 67, 69, 70, 72],
    start: (t) => {
      const a = drone(t, [NOTE(38), NOTE(45)], 0.03, 'sawtooth', 300);
      const b = ambience(t, 'bandpass', 900, 0.8, 0.018, 0.08);
      return () => {
        a();
        b();
      };
    },
    beat: (b, t, spb) => {
      // maksum ritmi: düm tek - tek düm - tek -
      const pat = 'DT_TD_T_';
      const ch = pat[b % 8];
      if (ch === 'D') drum(t, 75, 0.16, 0.35, 0.25);
      else if (ch === 'T') {
        drum(t, 260, 0.05, 0.08, 0.6);
        shaker(t + spb * 0.5, 0.012, 0.05, 6000);
      }
      if (mood !== 'menu' || b % 2 === 0) {
        if (rand() < 0.7) pluck(stepMelody([62, 63, 66, 67, 69, 70, 72], 62), t, 0.05, 0.8, 2600);
        if (rand() < 0.3) pluck(stepMelody([62, 63, 66, 67, 69, 70, 72], 62), t + spb * 0.5, 0.04, 0.6, 2400);
      }
      if (b % 32 === 16) flute(NOTE(pick([74, 75, 78])), t, spb * 4, 0.02, 'sine', 0.5);
    }
  },
  viking: {
    bpm: 58,
    scale: [57, 59, 60, 62, 64, 65, 67],
    start: (t) => {
      const a = drone(t, [NOTE(33), NOTE(40)], 0.045, 'sawtooth', 220);
      const b = ambience(t, 'lowpass', 300, 0.5, 0.03, 0.07);
      const c = ambience(t, 'bandpass', 1400, 1.2, 0.006, 0.11);
      return () => {
        a();
        b();
        c();
      };
    },
    beat: (b, t, spb) => {
      if (b % 4 === 0) drum(t, 48, 0.24, 1.1, 0.35);
      if (b % 4 === 2 && mood !== 'menu') drum(t, 52, 0.12, 0.8, 0.3);
      if (b % 16 === 8) {
        // boru çağrısı: beşli aralık
        const root = pick([57, 55, 60]);
        flute(NOTE(root), t, spb * 3.2, 0.03, 'sawtooth', 0.1);
        flute(NOTE(root + 7), t + spb * 0.05, spb * 3.2, 0.02, 'sawtooth', 0);
      }
      if (b % 8 === 0) pad([NOTE(45), NOTE(52), NOTE(57), NOTE(60)], t, spb * 8.4, 0.016, 'sawtooth', 600);
    }
  },
  japan: {
    bpm: 66,
    scale: [62, 64, 65, 69, 70],
    start: (t) => {
      const a = ambience(t, 'highpass', 2500, 0.3, 0.012, 0.21);
      const b = drone(t, [NOTE(38)], 0.012, 'sine', 300);
      return () => {
        a();
        b();
      };
    },
    beat: (b, t, spb) => {
      const sc = [62, 64, 65, 69, 70];
      if (b % 8 === 0) {
        // koto arpeji
        const base = pick([0, 1, 2]);
        for (let i = 0; i < 4; i++) pluck(NOTE(sc[(base + i) % 5] + (i > 2 ? 12 : 0)), t + i * spb * 0.25, 0.04, 1.4, 3600);
      } else if (rand() < (mood === 'menu' ? 0.25 : 0.45)) pluck(stepMelody(sc, 62), t, 0.045, 1.6, 3400);
      if (b % 16 === 4 && mood !== 'menu') flute(NOTE(pick([74, 76, 77, 81])), t, spb * 5, 0.03, 'sine', 0.6);
      if (b % 16 === 12) drum(t, 140, 0.05, 0.2, 0.4);
    }
  },
  maya: {
    bpm: 96,
    scale: [55, 58, 60, 62, 65],
    start: (t) => {
      const a = ambience(t, 'bandpass', 3000, 0.7, 0.01, 0.13);
      const b = drone(t, [NOTE(31)], 0.02, 'triangle', 200);
      return () => {
        a();
        b();
      };
    },
    beat: (b, t, spb) => {
      const sc = [55, 58, 60, 62, 65];
      shaker(t, 0.016, 0.05);
      shaker(t + spb * 0.5, 0.01, 0.04);
      if (b % 4 === 0) drum(t, 110, 0.12, 0.25, 0.2);
      if (b % 4 === 3) drum(t + spb * 0.5, 150, 0.08, 0.18, 0.2);
      if (mood !== 'menu' || b % 2 === 0) {
        if (rand() < 0.65) marimba(stepMelody(sc, 67), t, 0.06);
        if (rand() < 0.35) marimba(stepMelody(sc, 67), t + spb * 0.5, 0.05);
      }
      if (b % 8 === 0) marimba(NOTE(43), t, 0.08);
      if (rand() < 0.06) chirp(t + rand() * spb);
    }
  }
};

// ---------------------------------------------------------------------------
// Zamanlayıcı
// ---------------------------------------------------------------------------
function heartbeat(t: number) {
  drum(t, 50, 0.16, 0.25, 0.05);
  drum(t + 0.22, 46, 0.11, 0.25, 0.05);
}

function tick() {
  if (!ctx || !running) return;
  const def = THEMES[theme];
  const spb = 60 / def.bpm;
  while (nextBeatTime < ctx.currentTime + 0.7) {
    try {
      def.beat(beatIndex, nextBeatTime, spb);
      if (mood === 'check' && beatIndex % 2 === 0) heartbeat(nextBeatTime);
    } catch (e) {
      // ses düğümü oluşturulamadıysa bu vuruşu atla
    }
    nextBeatTime += spb;
    beatIndex++;
  }
}

function applyMasterLevel(ramp = 1.2) {
  if (!ctx || !master) return;
  const target = enabled && running ? Math.max(0.0001, volume * 0.9 * moodGain()) : 0.0001;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
  master.gain.exponentialRampToValueAtTime(target, now + ramp);
}

function startTheme() {
  if (!ctx) return;
  if (stopSustain) stopSustain();
  const t = ctx.currentTime + 0.1;
  stopSustain = THEMES[theme].start(t);
  nextBeatTime = t + 0.2;
  beatIndex = 0;
  melodyPos = 4;
}

function start() {
  if (running || !enabled) return;
  if (!ensureGraph() || !ctx) return;
  running = true;
  seed = (Date.now() & 0xffff) + 7;
  startTheme();
  applyMasterLevel(2.5);
  if (timer === null) timer = window.setInterval(tick, 120);
  tick();
}

function stop() {
  if (!running) return;
  running = false;
  applyMasterLevel(0.8);
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
  const s = stopSustain;
  stopSustain = null;
  window.setTimeout(() => {
    if (!running && s) s();
  }, 900);
}

export function setMusicEnabled(v: boolean) {
  enabled = v;
  if (v) start();
  else stop();
}

export function setMusicVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  applyMasterLevel(0.3);
}

export function setMusicTheme(t: MusicTheme) {
  if (t === theme) return;
  theme = t;
  if (!running || !ctx || !bus) return;
  // eski temayı kıs, yenisini başlat
  const now = ctx.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
  bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
  bus.gain.exponentialRampToValueAtTime(1, now + 2.4);
  window.setTimeout(() => {
    if (running && theme === t) startTheme();
  }, 800);
}

export function setMusicMood(m: MusicMood) {
  if (m === mood) return;
  mood = m;
  applyMasterLevel(m === 'end' ? 2.5 : 1.2);
}

/** Tarayıcı ses bağlamı ilk kullanıcı tıklamasıyla açılır; müzik o an başlar */
export function kickMusic() {
  if (enabled && !running) start();
}

/** Test ve hata ayıklama için */
export function musicState() {
  return { enabled, running, theme, mood, volume, beat: beatIndex, ctx: ctx ? ctx.state : 'none' };
}
