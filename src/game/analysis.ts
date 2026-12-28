// Maç sonu analizi: kendi motorumuzla her pozisyonu değerlendirir, hamleleri sınıflandırır,
// isabet yüzdesini hesaplar ve çevrimdışı "Katedral Anlatıcısı" yorumlarını üretir.
// İnternet ya da API anahtarı gerekmez.

export type Cells = ({ type: string; color: 'w' | 'b'; hasMoved?: boolean } | null)[][];
export type PosReq = { cells: Cells; turn: 'w' | 'b'; ep?: { r: number; c: number } | null; skip?: { fromR: number; fromC: number; toR: number; toC: number }[] };
export type EvalResult = {
  score: number; // beyaz açısından santipiyon (mat ±10000'e yakın)
  mate: number | null;
  best: { fromR: number; fromC: number; toR: number; toC: number; promotion: string | null } | null;
  bestSan: string | null;
  depth: number;
  terminal: boolean;
};

export type MoveClass = 'brilliant' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'book';

export type AnalyzedMove = {
  ply: number;
  color: 'w' | 'b';
  san: string;
  evalBefore: number;
  evalAfter: number;
  loss: number; // hamleyi yapan açısından kaybedilen santipiyon
  cls: MoveClass;
  bestSan: string | null;
  accuracy: number;
};

export type Analysis = {
  moves: AnalyzedMove[];
  evals: number[]; // her yarım hamleden sonra beyaz açısından (0. eleman başlangıç)
  accuracy: { w: number; b: number };
  counts: { w: Record<MoveClass, number>; b: Record<MoveClass, number> };
  narration: string[];
};

export const CLASS_INFO: Record<MoveClass, { label: string; icon: string; color: string }> = {
  brilliant: { label: 'Parlak', icon: '!!', color: '#1fbfa5' },
  best: { label: 'En iyi', icon: '★', color: '#81b64c' },
  excellent: { label: 'Mükemmel', icon: '!', color: '#96bc4b' },
  good: { label: 'İyi', icon: '✓', color: '#97af8b' },
  book: { label: 'Açılış', icon: '📖', color: '#a88865' },
  inaccuracy: { label: 'Kusurlu', icon: '?!', color: '#f7c045' },
  mistake: { label: 'Hata', icon: '?', color: '#e58f2a' },
  blunder: { label: 'Büyük hata', icon: '??', color: '#ca3431' }
};

/** Mat skorlarını yumuşatarak sınırla (grafik ve kayıp hesabı için) */
export function clampEval(cp: number) {
  if (cp > 5000) return 1500;
  if (cp < -5000) return -1500;
  return Math.max(-1500, Math.min(1500, cp));
}

/** Kazanma yüzdesi (Lichess formülü) */
export function winPercent(cp: number) {
  const c = clampEval(cp);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

function moveAccuracy(winBefore: number, winAfter: number) {
  const diff = Math.max(0, winBefore - winAfter);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * diff) - 3.1669));
}

function classify(loss: number, isBest: boolean, ply: number): MoveClass {
  if (ply < 6 && loss < 40) return 'book';
  if (isBest || loss <= 8) return 'best';
  if (loss <= 25) return 'excellent';
  if (loss <= 60) return 'good';
  if (loss <= 120) return 'inaccuracy';
  if (loss <= 260) return 'mistake';
  return 'blunder';
}

const SAC_VALUE: Record<string, number> = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 0 };

/**
 * Taş fedası mı? Piyon dışı bir taş, alınabileceği bir kareye gider ve alındığında en az ~2 piyonluk
 * malzeme verilmiş olur (aldığı taş düşülerek). Parlak (!!) hamle sınıfı için kullanılır.
 */
export function isSacrifice(
  req: PosReq,
  mv: { fromR: number; fromC: number; toR: number; toC: number },
  legalAfter: (cells: Cells, turn: 'w' | 'b') => { fromR: number; fromC: number; toR: number; toC: number }[]
) {
  const piece = req.cells[mv.fromR]?.[mv.fromC];
  if (!piece || piece.type === 'pawn' || piece.type === 'king') return false;
  const taken = req.cells[mv.toR]?.[mv.toC];
  const gain = taken ? SAC_VALUE[taken.type] || 0 : 0;
  if (SAC_VALUE[piece.type] - gain < 200) return false;
  const next = req.cells.map((row) => row.map((p) => (p ? { ...p } : null))) as Cells;
  next[mv.toR][mv.toC] = { ...piece, hasMoved: true };
  next[mv.fromR][mv.fromC] = null;
  const opp = req.turn === 'w' ? 'b' : 'w';
  return legalAfter(next, opp).some((m) => m.toR === mv.toR && m.toC === mv.toC);
}

/** Parlak hamle: en iyi (ya da çok yakın) bir fedadır ve hamleden sonra pozisyon kaybedilmiş değildir. */
export function isBrilliant(loss: number, sacrifice: boolean, winBeforeMover: number, winAfterMover: number) {
  return sacrifice && loss <= 15 && winAfterMover >= 45 && winBeforeMover <= 97;
}

function fmtEval(cp: number, mate: number | null) {
  if (mate !== null && mate !== undefined) return `M${Math.abs(mate)}`;
  const v = cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}
export { fmtEval };

type Runner = (req: PosReq, timeMs: number) => Promise<EvalResult | null>;

/** Analiz işçisi (bot işçisinden ayrı, oyun donmaz) */
export function createRunner(): { run: Runner; dispose: () => void } {
  let worker: Worker | null = null;
  const pending = new Map<string, (r: EvalResult | null) => void>();
  try {
    worker = new Worker(new URL('./aiWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, result } = e.data || {};
      const cb = pending.get(id);
      if (cb) {
        pending.delete(id);
        cb(result);
      }
    };
  } catch (e) {
    worker = null;
  }
  const run: Runner = (req, timeMs) =>
    new Promise((resolve) => {
      if (!worker) {
        import('./chessAI.js').then((m) => resolve(m.analyzePosition(req, timeMs) as EvalResult)).catch(() => resolve(null));
        return;
      }
      const id = 'an' + Math.random().toString(36).slice(2);
      pending.set(id, resolve);
      worker.postMessage({ id, kind: 'analyze', request: req, time: timeMs });
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          resolve(null);
        }
      }, timeMs + 8000);
    });
  return {
    run,
    dispose: () => {
      worker?.terminate();
      worker = null;
    }
  };
}

const PIECE_TR: Record<string, string> = { K: 'şah', Q: 'vezir', R: 'kale', B: 'fil', N: 'at' };
function pieceWord(san: string) {
  return PIECE_TR[san[0]] || 'piyon';
}

/** Çevrimdışı anlatıcı: kritik anlardan Türkçe yorumlar */
function narrate(moves: AnalyzedMove[], evals: number[], playerColor: 'w' | 'b', oppName: string, result: string) {
  const lines: string[] = [];
  const me = (c: 'w' | 'b') => (c === playerColor ? 'Sen' : oppName);
  const moveNo = (ply: number) => `${Math.floor(ply / 2) + 1}.${ply % 2 === 0 ? '' : '..'}`;
  const big = moves
    .filter((m) => m.cls === 'blunder' || m.cls === 'mistake')
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 3);
  const best = moves.filter((m) => m.cls === 'best' && m.ply >= 6 && Math.abs(m.evalAfter - m.evalBefore) < 400);

  // Kırılma anı: değerlendirmedeki en büyük sıçrama
  let turnPly = -1;
  let turnSwing = 0;
  for (let i = 1; i < evals.length; i++) {
    const sw = Math.abs(winPercent(evals[i]) - winPercent(evals[i - 1]));
    if (sw > turnSwing) {
      turnSwing = sw;
      turnPly = i - 1;
    }
  }

  const final = evals[evals.length - 1] || 0;
  if (result === 'win') lines.push('Katedralin çanları senin için çalıyor. Zafer hak edildi!');
  else if (result === 'loss') lines.push(`Bu sefer kazanan ${oppName} oldu, ama her yenilgi bir derstir.`);
  else lines.push('Kılıçlar kınına girdi: maç berabere bitti.');

  if (turnPly >= 0 && turnSwing > 18) {
    const m = moves[turnPly];
    lines.push(
      `Maçın kırılma anı ${moveNo(m.ply)} ${m.san} oldu. ${me(m.color)} bu hamleyle dengeyi ${
        (m.color === 'w' ? evals[turnPly + 1] - evals[turnPly] : evals[turnPly] - evals[turnPly + 1]) > 0
          ? 'kendi lehine çevirdi'
          : 'rakibine kaptırdı'
      }.`
    );
  }
  for (const m of big) {
    if (m.ply === turnPly) continue;
    const who = me(m.color);
    const alt = m.bestSan ? ` Bunun yerine ${m.bestSan} çok daha güçlüydü.` : '';
    if (m.cls === 'blunder') {
      lines.push(`${moveNo(m.ply)} ${m.san} büyük bir hataydı: ${who === 'Sen' ? 'bu' : who + ' için bu'} ${pieceWord(m.san)} hamlesi yaklaşık ${(m.loss / 100).toFixed(1)} piyonluk avantajı çöpe attı.${alt}`);
    } else {
      lines.push(`${moveNo(m.ply)} ${m.san} küçük bir hataydı.${alt}`);
    }
  }
  const brill = moves.find((m) => m.cls === 'brilliant');
  if (brill) lines.push(`${moveNo(brill.ply)} ${brill.san}!! parlak bir fedaydı: ${me(brill.color) === 'Sen' ? 'taşını verdin ama' : me(brill.color) + ' taşını verdi ama'} pozisyon daha da güçlendi.`);
  const mine = moves.filter((m) => m.color === playerColor);
  const myBest = best.filter((m) => m.color === playerColor);
  if (myBest.length >= 3) {
    const pick = myBest[Math.floor(myBest.length / 2)];
    lines.push(`${moveNo(pick.ply)} ${pick.san} motorun da seçeceği hamleydi. Böyle ${myBest.length} hamle buldun.`);
  }
  const myBlunders = mine.filter((m) => m.cls === 'blunder').length;
  if (myBlunders === 0 && mine.length >= 10) lines.push('Hiç büyük hata yapmadan oynadın. Usta işi!');
  if (Math.abs(final) < 60 && result !== 'draw' && moves.length > 20) {
    lines.push('Son pozisyon aslında dengedeydi; maç sinirlere ve saate kaldı.');
  }
  return lines;
}

export async function analyzeGame(
  history: { positions: (PosReq & { move: { color: 'w' | 'b' } })[]; final: PosReq },
  sans: string[],
  opts: { playerColor: 'w' | 'b'; oppName: string; result: 'win' | 'loss' | 'draw'; timePerMove?: number },
  onProgress?: (done: number, total: number) => void
): Promise<Analysis> {
  const { run, dispose } = createRunner();
  const reqs: PosReq[] = [...history.positions.map((p) => ({ cells: p.cells, turn: p.turn, ep: p.ep })), history.final];
  const evals: EvalResult[] = [];
  const t = opts.timePerMove ?? 280;
  try {
    for (let i = 0; i < reqs.length; i++) {
      const r = (await run(reqs[i], t)) || { score: 0, mate: null, best: null, bestSan: null, depth: 0, terminal: false };
      evals.push(r);
      onProgress?.(i + 1, reqs.length);
    }
  } finally {
    dispose();
  }
  const evalCp = evals.map((e) => clampEval(e.score));
  const moves: AnalyzedMove[] = [];
  const { legalMoveList } = await import('./chessAI.js');
  const legalAfter = (cells: Cells, turn: 'w' | 'b') => legalMoveList(cells, turn, null);
  const emptyCounts = (): Record<MoveClass, number> => ({ brilliant: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, blunder: 0 });
  const counts = { w: emptyCounts(), b: emptyCounts() };
  const accSum = { w: 0, b: 0 };
  const accN = { w: 0, b: 0 };
  for (let i = 0; i < history.positions.length; i++) {
    const pos = history.positions[i];
    const color = pos.turn;
    const sgn = color === 'w' ? 1 : -1;
    const before = evalCp[i];
    const after = evalCp[i + 1];
    const loss = Math.max(0, sgn * (before - after));
    const bm = evals[i].best;
    const mv = pos.move as unknown as { fromR: number; fromC: number; toR: number; toC: number };
    const isBest = Boolean(bm && mv && bm.fromR === mv.fromR && bm.fromC === mv.fromC && bm.toR === mv.toR && bm.toC === mv.toC);
    const wb = winPercent(sgn * before);
    const wa = winPercent(sgn * after);
    let cls = classify(loss, isBest, i);
    if (cls !== 'book' && mv && isBrilliant(loss, isSacrifice(pos, mv, legalAfter), wb, wa)) cls = 'brilliant';
    const acc = moveAccuracy(wb, wa);
    accSum[color] += acc;
    accN[color] += 1;
    counts[color][cls] += 1;
    moves.push({
      ply: i,
      color,
      san: sans[i] || '?',
      evalBefore: before,
      evalAfter: after,
      loss,
      cls,
      bestSan: isBest ? null : evals[i].bestSan,
      accuracy: acc
    });
  }
  const accuracy = {
    w: accN.w ? Math.round((accSum.w / accN.w) * 10) / 10 : 0,
    b: accN.b ? Math.round((accSum.b / accN.b) * 10) / 10 : 0
  };
  return {
    moves,
    evals: evalCp,
    accuracy,
    counts,
    narration: narrate(moves, evalCp, opts.playerColor, opts.oppName, opts.result)
  };
}
