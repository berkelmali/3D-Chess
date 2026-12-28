// Kırık Cam: oyuncunun maç analizinde bulunan büyük hataları kırık birer cam olarak saklanır.
// Oyuncu o konuma dönüp doğru hamleyi bulunca cam altın dikişle onarılır.
import type { AnalyzedMove, EvalResult, PosReq } from './analysis';
import { winPercent } from './analysis.ts';
import { toFEN } from './chessAI.js';
import { historyToUci, replayGame, type VitrayDesign } from './vitray.ts';

/** m: hata dahil maçın hamleleri (UCI), c: oyuncunun rengi, b: doğru hamleler (en iyisi başta), s: hatanın notasyonu, o: rakip, t: tarih, d: onarıldığı tarih (0: kırık) */
export type Crack = { m: string; c: 'w' | 'b'; b: string; s: string; o: string; t: number; d: number };

export const CRACK_MAX = 24;
/** Bir maçtan en fazla kaç kırık cam çıkar */
export const CRACKS_PER_GAME = 3;
/** Hatanın kaybettirdiği en az kazanma yüzdesi */
const MIN_LOSS = 15;
/** Doğru cevaplar arasında izin verilen fark ve doğru cevaplarla geri kalanlar arasında aranan en az fark (kazanma yüzdesi) */
const EQUAL = 7;
const MIN_GAP = 15;
const MAX_ANSWERS = 3;
const VERIFY_MS = 1000;
const CONFIRM_MS = 3000;

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function normalizeCracks(raw: unknown): Crack[] {
  if (!raw || typeof raw !== 'object') return [];
  const out: Crack[] = [];
  for (const v of Object.values(raw as Record<string, Partial<Crack> | null>)) {
    if (!v || typeof v.m !== 'string' || (v.c !== 'w' && v.c !== 'b') || typeof v.b !== 'string' || !v.b.split(' ').every((u) => UCI.test(u))) continue;
    const list = v.m.split(' ');
    if (list.length < 2 || list.length > 600 || !list.every((u) => UCI.test(u))) continue;
    out.push({ m: v.m, c: v.c, b: v.b, s: String(v.s ?? '').slice(0, 12), o: String(v.o ?? '').slice(0, 24), t: Number(v.t) || 0, d: Number(v.d) || 0 });
  }
  return out.slice(0, CRACK_MAX);
}

/** Yeni camları başa ekler. Yer kalmazsa önce onarılmışların, sonra kırıkların en eskisi çıkar. */
export function addCracks(list: Crack[], fresh: Crack[]): Crack[] {
  const next = [...fresh.filter((f) => !list.some((x) => x.m === f.m)), ...list];
  while (next.length > CRACK_MAX) {
    let i = next.length - 1;
    while (i >= 0 && !next[i].d) i--;
    next.splice(i >= 0 ? i : next.length - 1, 1);
  }
  return next;
}

/** İki cihazın camlarını birleştirir; birinde onarılan cam onarılmış sayılır */
export function mergeCracks(win: Crack[], other: Crack[]): Crack[] {
  const all = win.map((k) => (k.d ? k : { ...k, d: other.find((x) => x.m === k.m)?.d || 0 }));
  all.push(...other.filter((k) => !win.some((x) => x.m === k.m)));
  return addCracks([], all.sort((a, b) => b.t - a.t));
}

/** Oyuncunun en pahalı hataları (rakibin en az bir hamlesinden sonra) */
export function crackCandidates(moves: AnalyzedMove[], color: 'w' | 'b'): AnalyzedMove[] {
  const sgn = color === 'w' ? 1 : -1;
  const loss = (m: AnalyzedMove) => winPercent(sgn * m.evalBefore) - winPercent(sgn * m.evalAfter);
  return moves
    .filter((m) => m.color === color && m.ply > 0 && loss(m) >= MIN_LOSS)
    .sort((a, b) => loss(b) - loss(a))
    .slice(0, CRACKS_PER_GAME);
}

type Run = (req: PosReq, ms: number) => Promise<EvalResult | null> | EvalResult | null;

/**
 * Konumun doğru cevapları (UCI, en iyisi başta). Birbirine denk en fazla 3 hamle kabul edilir;
 * onlarla geri kalanlar arasında belirgin fark yoksa ya da motor emin değilse null.
 */
export async function rightMoves(run: Run, pos: PosReq): Promise<string[] | null> {
  const sgn = pos.turn === 'w' ? 1 : -1;
  const found: NonNullable<EvalResult['best']>[] = [];
  let top = 0;
  while (found.length <= MAX_ANSWERS) {
    const r = await run({ ...pos, skip: found }, VERIFY_MS);
    if (!r?.best) return null;
    const win = winPercent(sgn * r.score);
    if (!found.length) top = win;
    else if (top - win >= MIN_GAP) {
      // Kısa aramanın gözden kaçırdığı iyi bir hamle var mı: geri kalanlara daha uzun bakılır
      const again = await run({ ...pos, skip: found }, CONFIRM_MS);
      if (!again || top - winPercent(sgn * again.score) < MIN_GAP) return null;
      return historyToUci(found.map((move) => ({ move }))).split(' ');
    }
    else if (top - win > EQUAL) return null;
    found.push(r.best);
  }
  return null;
}

/** Analizi biten maçtan kırık camları çıkarır */
export async function findCracks(
  run: Run,
  positions: (PosReq & { move: unknown })[],
  moves: AnalyzedMove[],
  who: { color: 'w' | 'b'; opp: string }
): Promise<Crack[]> {
  const uci = historyToUci(positions).split(' ');
  const out: Crack[] = [];
  for (const mv of crackCandidates(moves, who.color)) {
    const { cells, turn, ep } = positions[mv.ply];
    const right = await rightMoves(run, { cells, turn, ep });
    if (!right || right.includes(uci[mv.ply])) continue;
    const crack: Crack = { m: uci.slice(0, mv.ply + 1).join(' '), c: who.color, b: right.join(' '), s: mv.san, o: who.opp, t: Date.now(), d: 0 };
    if (crackPuzzle(crack)) out.push(crack);
  }
  return out;
}

/** Bulmaca olarak: rakibin hamlesinden önceki konum, rakibin hamlesi ve doğru cevap. Kurala uymayan kayıtta null. */
export function crackPuzzle(k: Crack) {
  const before = k.m.split(' ').slice(0, -1);
  const right = k.b.split(' ');
  const game = replayGame({ m: before.join(' '), c: k.c });
  if (!game || !right.every((u) => replayGame({ m: [...before, u].join(' '), c: k.c }))) return null;
  const { cells, turn, ep } = game.prev;
  return { id: 'kirik', fen: toFEN(cells, turn, ep, undefined) as string, moves: [before[before.length - 1], right[0]], alts: right.slice(1), rating: 0, themes: [] as string[] };
}

/** Camın üstündeki çatlaklar. seam 0: kırık, 1: bütün çatlaklar altınla dikilmiş */
export function paintCracks(ctx: CanvasRenderingContext2D, d: VitrayDesign, scale: number, seam: number) {
  let a = Math.round(d.medal.at[0] * 7919 + d.medal.at[1] * 104729 + d.panes.length * 31) | 0;
  const rnd = () => ((a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  const W = d.w * scale, H = d.h * scale, cx = d.medal.at[0] * scale, cy = (d.h - d.medal.at[1]) * scale;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = `rgba(6,8,14,${0.5 * (1 - seam)})`;
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = (pts: [number, number][], width: number, color: string) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const rays = 7;
  for (let i = 0; i < rays; i++) {
    const dir = ((i + rnd() * 0.7) / rays) * Math.PI * 2;
    const len = Math.hypot(W, H), n = 9;
    const pts: [number, number][] = [[cx, cy]];
    for (let k = 1; k <= n; k++) {
      const off = (rnd() - 0.5) * W * 0.16;
      pts.push([cx + Math.cos(dir) * ((len * k) / n) - Math.sin(dir) * off, cy + Math.sin(dir) * ((len * k) / n) + Math.cos(dir) * off]);
    }
    line(pts, W * 0.022, '#04050a');
    line(pts, W * 0.008, 'rgba(255,255,255,0.85)');
    const sewn = Math.round(seam * n);
    if (sewn) {
      line(pts.slice(0, sewn + 1), W * 0.034, '#6b4a10');
      line(pts.slice(0, sewn + 1), W * 0.02, '#ffd766');
    }
  }
  ctx.restore();
}
