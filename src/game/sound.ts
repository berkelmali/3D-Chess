// Ses efektleri: dosya gerektirmez, Web Audio ile anlık üretilir

let ctx: AudioContext | null = null;
let enabled = true;
let volume = 0.7;
/** v2.4: 3D ses. Açıkken taş sesleri tahtadaki yerine göre sağdan/soldan gelir, mermer, kılıç ve çan tınıları eklenir */
let spatial = true;
/** play() sırasında seslerin bağlanacağı çıkış (stereo konumlandırıcı) */
let curDest: AudioNode | null = null;
export function setSpatialSound(v: boolean) {
  spatial = v;
  if (!v) stopCrackle();
}
function dest(c: AudioContext): AudioNode {
  return curDest || audioOutput(c);
}

function ac() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch (e) {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Müzik de aynı ses bağlamını kullanır */
export function getAudioContext() {
  return ac();
}

let outBus: GainNode | null = null;
/** Bütün sesler (müzik dahil) hoparlöre bu ortak çıkıştan gider */
export function audioOutput(c: AudioContext): AudioNode {
  if (!outBus) {
    outBus = c.createGain();
    outBus.connect(c.destination);
  }
  return outBus;
}
/** Film kaydı için çalan sesleri dinler */
export function tapAudio() {
  const c = ac();
  if (!c) return null;
  const bus = audioOutput(c);
  const node = c.createMediaStreamDestination();
  bus.connect(node);
  let on = true;
  return {
    stream: node.stream,
    stop: () => {
      if (on) bus.disconnect(node);
      on = false;
    }
  };
}

export function setSoundEnabled(v: boolean) {
  enabled = v;
}
export function setVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
}

function master(c: AudioContext, gain = 1) {
  const g = c.createGain();
  g.gain.value = gain * volume;
  g.connect(dest(c));
  return g;
}

function knock(c: AudioContext, t: number, freq: number, dur: number, gain: number) {
  // kısa gürültü + rezonans filtresi = tahta üzerinde taş sesi
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 3.5;
  const out = master(c, gain);
  src.connect(bp);
  bp.connect(out);
  src.start(t);
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 0.5, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.25, t + dur);
  const og = c.createGain();
  og.gain.setValueAtTime(gain * 0.5 * volume, t);
  og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(og);
  og.connect(dest(c));
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function tone(c: AudioContext, t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(dest(c));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noiseBuffer(c: AudioContext, dur: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Mermer sürtünmesi: taş kayarken süzgeci açılıp kapanan kısık gürültü */
function marbleScrape(c: AudioContext, t: number, dur: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const lp = c.createBiquadFilter();
  lp.type = 'bandpass';
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(700, t);
  lp.frequency.linearRampToValueAtTime(1900, t + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(900, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain * volume, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(lp);
  lp.connect(g);
  g.connect(dest(c));
  src.start(t);
}

/** Kılıç çarpışması: uyumsuz kısmi tonlar (metal) + tiz gürültü çatırtısı */
function swordClash(c: AudioContext, t: number, gain: number) {
  [1180, 1873, 2640, 3497, 4410].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.02), t);
    const g = c.createGain();
    const d = 0.55 - i * 0.07;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((gain * volume) / (1 + i * 0.6), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(dest(c));
    o.start(t);
    o.stop(t + d + 0.05);
  });
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.08);
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3000;
  const g = c.createGain();
  g.gain.setValueAtTime(gain * 0.8 * volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest(c));
  src.start(t);
}

/** Gotik çan: derin temel ve çan kısmi tonları, uzun sönüm */
function gothicBell(c: AudioContext, t: number, base: number, gain: number) {
  [
    [0.5, 1.0],
    [1, 0.8],
    [1.19, 0.45],
    [1.5, 0.35],
    [2.0, 0.3],
    [2.74, 0.18],
    [3.76, 0.1]
  ].forEach(([m, a]) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(base * m, t);
    const g = c.createGain();
    const d = 2.6 / Math.sqrt(m);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * a * volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(dest(c));
    o.start(t);
    o.stop(t + d + 0.05);
  });
}

// Meşale çıtırtısı: mangallar tahtanın iki yanında; maç sırasında rastgele küçük çatırtılar sağdan ve soldan gelir
let crackleTimer = 0;
export function startCrackle() {
  if (crackleTimer || !spatial) return;
  const tick = () => {
    crackleTimer = window.setTimeout(tick, 90 + Math.random() * 420);
    if (!enabled || !spatial) return;
    const c = ac();
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + 0.01;
    const p = c.createStereoPanner();
    p.pan.value = (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 0.3);
    p.connect(audioOutput(c));
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c, 0.012 + Math.random() * 0.02);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 3500;
      bp.Q.value = 2;
      const g = c.createGain();
      g.gain.value = (0.025 + Math.random() * 0.05) * volume;
      src.connect(bp);
      bp.connect(g);
      g.connect(p);
      src.start(t + i * (0.02 + Math.random() * 0.05));
    }
  };
  tick();
}
export function stopCrackle() {
  if (crackleTimer) window.clearTimeout(crackleTimer);
  crackleTimer = 0;
}

export type Sfx = 'move' | 'capture' | 'castle' | 'check' | 'start' | 'win' | 'lose' | 'draw' | 'coin' | 'click' | 'error' | 'promote' | 'freeze' | 'shield' | 'revive' | 'boom';

/** pan: -1 (sol) … 1 (sağ); yalnızca 3D ses açıkken uygulanır */
export function play(kind: Sfx, pan?: number) {
  if (!enabled) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.01;
  if (spatial && typeof pan === 'number' && isFinite(pan) && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(audioOutput(c));
    curDest = p;
  }
  try {
    playInner(c, t, kind);
  } finally {
    curDest = null;
  }
}

function playInner(c: AudioContext, t: number, kind: Sfx) {
  switch (kind) {
    case 'move':
      if (spatial) marbleScrape(c, t, 0.16, 0.22);
      knock(c, t + (spatial ? 0.12 : 0), 900, 0.09, 0.9);
      break;
    case 'capture':
      knock(c, t, 520, 0.16, 1.2);
      knock(c, t + 0.05, 1500, 0.08, 0.6);
      if (spatial) swordClash(c, t + 0.02, 0.22);
      break;
    case 'castle':
      knock(c, t, 900, 0.08, 0.8);
      knock(c, t + 0.12, 760, 0.08, 0.8);
      break;
    case 'promote':
      tone(c, t, 660, 0.18, 0.25, 'triangle');
      tone(c, t + 0.1, 990, 0.3, 0.25, 'triangle');
      break;
    case 'check':
      tone(c, t, 880, 0.16, 0.32, 'square');
      tone(c, t + 0.17, 660, 0.24, 0.32, 'square');
      if (spatial) gothicBell(c, t + 0.05, 196, 0.16);
      break;
    case 'start':
      [523, 659, 784].forEach((f, i) => tone(c, t + i * 0.07, f, 0.5, 0.18, 'triangle'));
      break;
    case 'win':
      if (spatial) gothicBell(c, t, 262, 0.12);
      [523, 659, 784, 1047].forEach((f, i) => tone(c, t + i * 0.12, f, 0.45, 0.25, 'triangle'));
      tone(c, t + 0.5, 1319, 0.8, 0.2, 'sine');
      break;
    case 'lose':
      [440, 415, 392, 330].forEach((f, i) => tone(c, t + i * 0.18, f, 0.5, 0.22, 'sawtooth'));
      break;
    case 'draw':
      tone(c, t, 587, 0.4, 0.2, 'triangle');
      tone(c, t + 0.2, 587, 0.5, 0.2, 'triangle');
      break;
    case 'coin':
      tone(c, t, 1318, 0.08, 0.2, 'square');
      tone(c, t + 0.07, 1760, 0.22, 0.2, 'square');
      break;
    case 'click':
      tone(c, t, 1200, 0.04, 0.08, 'sine');
      break;
    case 'error':
      tone(c, t, 220, 0.18, 0.25, 'square');
      break;
    case 'boom':
      // atomik patlama: derin gümleme ve dağılan kıymıklar
      knock(c, t, 90, 0.6, 1.6);
      knock(c, t + 0.02, 180, 0.4, 1.2);
      [3200, 2400, 4100].forEach((f, i) => knock(c, t + 0.05 + i * 0.04, f, 0.12, 0.35));
      break;
    case 'freeze':
      // buz: tiz, cam gibi inen tınılar
      [2093, 1760, 1568, 1319].forEach((f, i) => tone(c, t + i * 0.06, f, 0.5, 0.12, 'sine'));
      knock(c, t, 4200, 0.25, 0.4);
      break;
    case 'shield':
      // kalkan: sıcak, parlayan akor
      [392, 494, 587, 784].forEach((f) => tone(c, t, f, 0.9, 0.09, 'triangle'));
      tone(c, t + 0.05, 1568, 0.6, 0.06, 'sine');
      break;
    case 'revive':
      // diriliş: yükselen arpej
      [262, 330, 392, 523, 659].forEach((f, i) => tone(c, t + i * 0.08, f, 0.5, 0.14, 'triangle'));
      break;
  }
}

/** Taşın sütununa göre stereo konum (kamera oyuncunun arkasında; siyahta ters) */
export const panFor = (col: number, pc: 'w' | 'b') => ((col - 3.5) / 3.5) * 0.75 * (pc === 'b' ? -1 : 1);
