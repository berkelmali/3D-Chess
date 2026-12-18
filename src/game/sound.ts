// Ses efektleri: dosya gerektirmez, Web Audio ile anlık üretilir

let ctx: AudioContext | null = null;
let enabled = true;
let volume = 0.7;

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

export function setSoundEnabled(v: boolean) {
  enabled = v;
}
export function setVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
}

function master(c: AudioContext, gain = 1) {
  const g = c.createGain();
  g.gain.value = gain * volume;
  g.connect(c.destination);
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
  og.connect(c.destination);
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
  g.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export type Sfx = 'move' | 'capture' | 'castle' | 'check' | 'start' | 'win' | 'lose' | 'draw' | 'coin' | 'click' | 'error' | 'promote' | 'freeze' | 'shield' | 'revive' | 'boom';

export function play(kind: Sfx) {
  if (!enabled) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case 'move':
      knock(c, t, 900, 0.09, 0.9);
      break;
    case 'capture':
      knock(c, t, 520, 0.16, 1.2);
      knock(c, t + 0.05, 1500, 0.08, 0.6);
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
      break;
    case 'start':
      [523, 659, 784].forEach((f, i) => tone(c, t + i * 0.07, f, 0.5, 0.18, 'triangle'));
      break;
    case 'win':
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
