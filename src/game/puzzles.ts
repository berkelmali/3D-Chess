// Günlük bulmaca ve alıştırma bulmacaları.
// Bulmacalar Lichess bulmaca veritabanından seçildi (CC0, kamu malı): https://database.lichess.org/#puzzles
// Biçim: FEN bulmaca başlamadan önceki konum; çözümün ilk hamlesi rakibindir, oyuncu ondan sonra oynar.

import { PUZZLE_DATA } from './puzzleData';

export type Puzzle = {
  id: string;
  fen: string;
  /** UCI hamleleri: [rakip, oyuncu, rakip, oyuncu, ...] */
  moves: string[];
  /** Son hamlede kabul edilen, çözüme denk öteki hamleler (yalnızca Kırık Cam) */
  alts?: string[];
  rating: number;
  themes: string[];
};

type Cell = { type: string; color: 'w' | 'b' } | null;

const PIECES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function parseFen(fen: string) {
  const [placement, turn, castling = '-', ep = '-'] = fen.trim().split(/\s+/);
  const cells: Cell[][] = [];
  for (const row of placement.split('/')) {
    const out: Cell[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push({ type: PIECES[ch.toLowerCase()], color: ch === ch.toUpperCase() ? 'w' : 'b' });
    }
    cells.push(out);
  }
  return {
    cells,
    turn: (turn === 'b' ? 'b' : 'w') as 'w' | 'b',
    castling: castling === '-' ? '' : castling,
    ep: ep === '-' ? null : { r: 8 - Number(ep[1]), c: 'abcdefgh'.indexOf(ep[0]) }
  };
}

let cache: Puzzle[] | null = null;
export function allPuzzles(): Puzzle[] {
  if (!cache) {
    cache = PUZZLE_DATA.map(([id, fen, moves, rating, themes]) => ({
      id,
      fen,
      moves: moves.split(' '),
      rating,
      themes: themes ? themes.split(' ') : []
    }));
  }
  return cache;
}

/** Yerel tarih anahtarı: YYYY-AA-GG */
export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** İki gün anahtarı arasındaki gün farkı (b - a) */
export function dayDiff(a: string, b: string) {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  const ta = Date.UTC(pa[0], pa[1] - 1, pa[2]);
  const tb = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  return Math.round((tb - ta) / 86400000);
}

/** Haftanın günü zorluğu: pazartesi en kolay, pazar en zor (0 = pazartesi) */
export const WEEKDAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const WEEKDAY_LEVEL = ['Kolay', 'Kolay', 'Orta', 'Orta', 'Zor', 'Zor', 'Usta'];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Günün bulmacası: herkese aynı gün aynı bulmaca. Puanına göre sıralı havuz 7 dilime bölünür,
 * haftanın günü dilimi seçer, tarih karması dilimin içinden bulmacayı seçer.
 */
export function dailyPuzzle(key = dayKey()): { puzzle: Puzzle; weekday: number } {
  const list = allPuzzles()
    .filter((p) => p.rating >= 900 && p.rating <= 2300)
    .sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1));
  const [y, m, d] = key.split('-').map(Number);
  const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const band = Math.floor(list.length / 7);
  const slice = list.slice(weekday * band, weekday === 6 ? list.length : (weekday + 1) * band);
  return { puzzle: slice[hash('cm-daily-' + key) % slice.length], weekday };
}

/** Alıştırma: oyuncunun puanına yakın, yakında çözülmemiş rastgele bulmaca */
export function practicePuzzle(rating: number, recent: string[] = [], dailyId?: string): Puzzle {
  const all = allPuzzles();
  const avoid = new Set([...recent, dailyId || '']);
  let window = 150;
  let pool: Puzzle[] = [];
  while (pool.length < 12 && window < 3000) {
    pool = all.filter((p) => Math.abs(p.rating - rating) <= window && !avoid.has(p.id));
    window *= 2;
  }
  if (!pool.length) pool = all;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Taktik Zindanı: süre, can ve zorluk artışı */
export const RUSH_SECONDS = 180;
export const RUSH_LIVES = 3;
export const RUSH_START_RATING = 700;
export const RUSH_STEP = 75;
export const RUSH_GOLD_PER = 3;
export function rushPuzzle(rating: number, seen: string[]): Puzzle {
  const all = allPuzzles();
  const avoid = new Set(seen);
  // hedef puanın biraz üstünde/altında, kısa bulmacalar (en fazla 3 oyuncu hamlesi)
  let window = 60;
  let pool: Puzzle[] = [];
  while (pool.length < 8 && window < 3000) {
    pool = all.filter((p) => Math.abs(p.rating - rating) <= window && !avoid.has(p.id) && p.moves.length <= 6);
    window *= 2;
  }
  if (!pool.length) pool = all.filter((p) => !avoid.has(p.id));
  if (!pool.length) pool = all;
  return pool[Math.floor(Math.random() * pool.length)];
}

const THEME_TR: Record<string, string> = {
  mate: 'Mat',
  mateIn1: '1 hamlede mat',
  mateIn2: '2 hamlede mat',
  mateIn3: '3 hamlede mat',
  mateIn4: '4 hamlede mat',
  mateIn5: 'Uzun mat',
  fork: 'Çatal',
  pin: 'Açmaz',
  skewer: 'Şiş',
  sacrifice: 'Feda',
  discoveredAttack: 'Açarak saldırı',
  doubleCheck: 'Çifte şah',
  hangingPiece: 'Korumasız taş',
  backRankMate: 'Son sıra matı',
  smotheredMate: 'Boğmaca mat',
  deflection: 'Saptırma',
  attraction: 'Çekme',
  clearance: 'Yol açma',
  interference: 'Araya girme',
  intermezzo: 'Ara hamle',
  quietMove: 'Sessiz hamle',
  xRayAttack: 'Röntgen saldırısı',
  zugzwang: 'Zugzwang',
  trappedPiece: 'Kapana kısılmış taş',
  capturingDefender: 'Savunanı alma',
  exposedKing: 'Açık şah',
  kingsideAttack: 'Şah kanadı saldırısı',
  queensideAttack: 'Vezir kanadı saldırısı',
  promotion: 'Terfi',
  underPromotion: 'Küçük terfi',
  advancedPawn: 'İlerlemiş piyon',
  enPassant: 'Geçerken alma',
  castling: 'Rok',
  endgame: 'Oyun sonu',
  middlegame: 'Oyun ortası',
  opening: 'Açılış',
  rookEndgame: 'Kale oyun sonu',
  pawnEndgame: 'Piyon oyun sonu',
  queenEndgame: 'Vezir oyun sonu',
  bishopEndgame: 'Fil oyun sonu',
  knightEndgame: 'At oyun sonu',
  defensiveMove: 'Savunma hamlesi',
  crushing: 'Ezici üstünlük',
  advantage: 'Üstünlük',
  equality: 'Dengeyi kurtar',
  arabianMate: 'Arap matı',
  anastasiaMate: 'Anastasia matı',
  bodenMate: 'Boden matı',
  hookMate: 'Kanca matı',
  dovetailMate: 'Kırlangıç kuyruğu matı',
  doubleBishopMate: 'Çift fil matı'
};

/** Gösterilecek en fazla 3 tema, Türkçe */
export function themeLabels(themes: string[]) {
  const skip = new Set(['short', 'long', 'veryLong', 'oneMove', 'master', 'masterVsMaster', 'superGM', 'mate']);
  return themes.filter((t) => !skip.has(t) && THEME_TR[t]).slice(0, 3).map((t) => THEME_TR[t]);
}

/** Lichess bağlantısı (Hakkında / kaynak gösterimi için) */
export function puzzleUrl(id: string) {
  return `https://lichess.org/training/${id}`;
}

export const DAILY_REWARD = 30;
export const DAILY_STREAK_BONUS = 5; // her seri günü için, en fazla 10 gün
export const PRACTICE_REWARD = 8;
