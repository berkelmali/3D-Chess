// Katedral Sineması: analizden maçın dönüm noktalarını seçer, film yazılarını çizer ve görüntüyü kaydeder
import { CLASS_INFO, winPercent, type AnalyzedMove, type MoveClass } from './analysis.ts';

/** Arka arkaya oynanan yarım hamleler: from'dan başlayan count hamle */
export type FilmScene = { from: number; count: number };

/** Son sahne dışında en fazla bu kadar dönüm noktası gösterilir */
export const MAX_MOMENTS = 4;
/** Dönüm noktası sayılan en küçük kazanma şansı değişimi (yüzde puan) */
const MIN_SWING = 12;
const MIN_MOMENTS = 2;

type Mv = Pick<AnalyzedMove, 'ply' | 'color' | 'san' | 'evalBefore' | 'evalAfter' | 'cls'>;

/** Hamleyi yapanın hamleden önceki ve sonraki kazanma şansı */
export function chance(m: Mv): [number, number] {
  const s = m.color === 'w' ? 1 : -1;
  return [Math.round(winPercent(s * m.evalBefore)), Math.round(winPercent(s * m.evalAfter))];
}

export function pickScenes(moves: Mv[]): FilmScene[] {
  const last = moves.length - 1;
  if (last < 0) return [];
  const rated = moves
    .slice(0, last)
    .map((m) => ({ m, big: m.cls === 'brilliant' ? 100 : Math.abs(winPercent(m.evalAfter) - winPercent(m.evalBefore)) }))
    .sort((a, b) => b.big - a.big);
  const picked = rated.filter((x) => x.big >= MIN_SWING).slice(0, MAX_MOMENTS);
  // Sakin maç: film boş kalmasın diye taş alma ve şahlarla tamamlanır
  for (const x of rated) {
    if (picked.length >= MIN_MOMENTS) break;
    if (!picked.includes(x) && /[x+]/.test(x.m.san)) picked.push(x);
  }
  const plies = new Set([last]);
  for (const { m } of picked) {
    plies.add(m.ply);
    // Hatanın cezası da görünür
    if (m.cls === 'blunder' || m.cls === 'mistake') plies.add(m.ply + 1);
  }
  const scenes: FilmScene[] = [];
  for (const p of [...plies].sort((a, b) => a - b)) {
    const s = scenes[scenes.length - 1];
    // Arada tek hamle varsa o da oynanır, taşlar iki sahne arasında yer değiştirmiş görünmez
    if (s && p - (s.from + s.count) <= 1) s.count = p - s.from + 1;
    else scenes.push({ from: p, count: 1 });
  }
  return scenes;
}

export type FilmTitles = {
  /** Açılış ve kapanış yazısı */
  card?: { title: string; sub: string } | null;
  /** Alt yazı: hamle, sınıfı ve kazanma şansı */
  move?: string | null;
  cls?: MoveClass | null;
  label?: string;
  odds?: string;
  /** Karartma: 1 tam siyah */
  black: number;
};

/** Film yazılarını çizer; ekranda ve kaydedilen görüntüde aynı işlev kullanılır */
export function drawTitles(ctx: CanvasRenderingContext2D, w: number, h: number, t: FilmTitles) {
  const u = h / 720;
  const bar = h * 0.1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
  if (t.black > 0) {
    ctx.globalAlpha = Math.min(1, t.black);
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  if (t.move && !t.card) {
    // Beyaz taşların önünde de okunsun
    const g = ctx.createLinearGradient(0, h * 0.62, 0, h - bar);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.62, w, h * 0.38 - bar);
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 14 * u;
  ctx.textBaseline = 'alphabetic';
  if (t.card) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d76e';
    ctx.font = `bold ${54 * u}px Georgia, serif`;
    ctx.fillText(t.card.title, w / 2, h * 0.5, w * 0.86);
    ctx.fillStyle = '#fff';
    ctx.font = `${26 * u}px "Segoe UI", sans-serif`;
    ctx.fillText(t.card.sub, w / 2, h * 0.5 + 48 * u, w * 0.86);
  } else if (t.move) {
    const x = 48 * u;
    const y = h - bar - 58 * u;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${44 * u}px Georgia, serif`;
    ctx.fillText(t.move, x, y, w * 0.4);
    if (t.cls && t.label) {
      const mx = x + Math.min(ctx.measureText(t.move).width, w * 0.4) + 20 * u;
      ctx.font = `bold ${24 * u}px "Segoe UI", sans-serif`;
      const pw = Math.min(ctx.measureText(t.label).width, w * 0.3);
      ctx.fillStyle = CLASS_INFO[t.cls].color;
      ctx.beginPath();
      ctx.roundRect(mx, y - 31 * u, pw + 28 * u, 40 * u, 20 * u);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = t.cls === 'blunder' ? '#fff' : '#10120f';
      ctx.fillText(t.label, mx + 14 * u, y - 3 * u, pw);
      ctx.shadowBlur = 14 * u;
    }
    if (t.odds) {
      ctx.fillStyle = '#fff';
      ctx.font = `${24 * u}px "Segoe UI", sans-serif`;
      ctx.fillText(t.odds, x, y + 40 * u, w * 0.8);
    }
  }
  ctx.restore();
}

/** 3D görüntüyü hedefi dolduracak şekilde ortadan kırparak çizer */
export function drawCover(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, w: number, h: number) {
  const k = Math.max(w / src.width, h / src.height);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
}

export const VIDEO_W = 1280;
export const VIDEO_H = 720;

const FORMATS = [
  ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm', 'webm']
];

export type FilmVideo = { blob: Blob; ext: string };

let warm: Promise<void> | null = null;
/**
 * Kodlayıcıyı ısıtır: oturumdaki ilk kayıt, kodlayıcı açılana kadar birkaç saniyelik görüntüyü kaybediyor.
 * İlk kare işlenene kadar boş bir kayıt yapılıp atılır; sonraki kayıtlar eksiksiz başlar.
 */
export function warmRecorder() {
  warm ??= new Promise((resolve) => {
    const cv = document.createElement('canvas');
    cv.width = VIDEO_W;
    cv.height = VIDEO_H;
    const ctx = cv.getContext('2d')!;
    let n = 0;
    const draw = window.setInterval(() => {
      ctx.fillStyle = n++ % 2 ? '#000' : '#111';
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    }, 33);
    const finish = () => {
      window.clearInterval(draw);
      window.clearTimeout(limit);
      rec?.stop();
      resolve();
    };
    const limit = window.setTimeout(finish, 10000);
    const rec = recordFilm(cv, null, finish);
    if (!rec) finish();
  });
  return warm;
}

/** Tuvali ve sesi kaydeder. Kayıt desteklenmiyorsa null döner, film yine izlenir. */
export function recordFilm(canvas: HTMLCanvasElement, audio: MediaStream | null, onStart?: () => void) {
  try {
    const [type, ext] = FORMATS.find(([t]) => MediaRecorder.isTypeSupported(t)) || [];
    if (!type || !ext) return null;
    const stream = canvas.captureStream(30);
    audio?.getAudioTracks().forEach((t) => stream.addTrack(t));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    if (onStart) rec.onstart = onStart;
    rec.start(1000);
    return {
      /** Pencere gizlenince film durur, kayıt da durmalı */
      hold: (v: boolean) => {
        if (rec.state === 'inactive') return;
        if (v) rec.pause();
        else rec.resume();
      },
      stop: () =>
        new Promise<FilmVideo | null>((resolve) => {
          const done = () => {
            stream.getTracks().forEach((t) => t.stop());
            resolve(chunks.length ? { blob: new Blob(chunks, { type: type.split(';')[0] }), ext } : null);
          };
          if (rec.state === 'inactive') return done();
          rec.onstop = done;
          rec.stop();
        })
    };
  } catch {
    return null;
  }
}
