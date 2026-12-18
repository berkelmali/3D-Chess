// Katedral Mührü: roguelike sefer. Beyazla 6 maçlık bir yol; her zaferden sonra 3 ründen biri seçilir,
// rünler sefer boyunca birikir ve başlangıç dizilimini ya da rakibi değiştirir. Kaybetmek ya da berabere kalmak seferi bitirir.
import { parseFenStrict, START_FEN, type ImportedPosition, type PCell } from './pgn';

export type RuneId = 'golge-piyon' | 'yedek-at' | 'yedek-fil' | 'kule-burcu' | 'donmus-kule' | 'sersem-buyu' | 'kahin-gozu' | 'altin-muhur';
export type Rune = { id: RuneId; icon: string; name: string; desc: string; stack: boolean; weight: number };

export const RUNES: Rune[] = [
  { id: 'golge-piyon', icon: '♟', name: 'Gölge Piyonu', desc: 'Üçüncü sırada fazladan bir piyonla başlarsın.', stack: true, weight: 5 },
  { id: 'yedek-at', icon: '♞', name: 'Yedek At', desc: 'Üçüncü sırada fazladan bir atla başlarsın.', stack: true, weight: 3 },
  { id: 'yedek-fil', icon: '♝', name: 'Yedek Fil', desc: 'Üçüncü sırada fazladan bir fille başlarsın.', stack: true, weight: 3 },
  { id: 'kule-burcu', icon: '♜', name: 'Kule Burcu', desc: 'Üçüncü sırada fazladan bir kaleyle başlarsın. Nadir.', stack: false, weight: 1 },
  { id: 'donmus-kule', icon: '❄', name: 'Donmuş Kule', desc: 'Rakibin vezir kanadı kalesi buzda kalır, tahtaya çıkmaz.', stack: false, weight: 2 },
  { id: 'sersem-buyu', icon: '🌀', name: 'Sersemlik Büyüsü', desc: 'Rakip bot bir kademe daha zayıf düşünür.', stack: false, weight: 3 },
  { id: 'kahin-gozu', icon: '👁', name: 'Kâhin Gözü', desc: 'Her maçta 2 ipucu hakkın olur (seferde ipucu normalde kapalıdır).', stack: false, weight: 3 },
  { id: 'altin-muhur', icon: '🪙', name: 'Altın Mühür', desc: 'Seferde kazandığın altın 1,5 katına çıkar.', stack: false, weight: 2 }
];

export const SEAL_ROUNDS = 6;
export const SEAL_FINAL_BONUS = 300;

export type SealRun = {
  /** Kazanılmış maç sayısı = sıradaki maçın indeksi (0…5) */
  round: number;
  runes: RuneId[];
  /** Seçilmeyi bekleyen 3 rün (zaferden sonra) */
  offer: RuneId[] | null;
  /** Seferde kazanılan toplam altın */
  gold: number;
  seed: number;
  /** maç başladı ama bitmedi: oyun kapandıysa sefer biter (yeniden denemeyle hile olmasın) */
  inMatch?: boolean;
};

const KEY = 'cm_seal_run_v1';

export function loadRun(): SealRun | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!r || typeof r.round !== 'number' || !Array.isArray(r.runes)) return null;
    if (r.inMatch) {
      // maç yarıda kaldı: sefer biter
      localStorage.removeItem(KEY);
      return null;
    }
    const ids = new Set(RUNES.map((x) => x.id));
    return {
      round: Math.max(0, Math.min(SEAL_ROUNDS - 1, r.round | 0)),
      runes: r.runes.filter((x: string) => ids.has(x as RuneId)),
      offer: Array.isArray(r.offer) ? r.offer.filter((x: string) => ids.has(x as RuneId)).slice(0, 3) : null,
      gold: Number(r.gold) || 0,
      seed: Number(r.seed) || 1
    };
  } catch (e) {
    return null;
  }
}
export function saveRun(r: SealRun | null) {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch (e) {}
}

// küçük, tekrarlanabilir rastgele sayı üreteci (aynı sefer kaydı aynı teklifi verir)
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function newRun(): SealRun {
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  // ilk maçtan önce de bir rün seçilir
  const run: SealRun = { round: 0, runes: [], offer: null, gold: 0, seed };
  run.offer = offerRunes(run);
  return run;
}

/** Sahip olunmayan (ya da yığılabilen) rünlerden ağırlıklı 3 farklı rün */
export function offerRunes(run: SealRun): RuneId[] {
  const rand = rng(run.seed + run.round * 7919 + run.runes.length * 131);
  const pool = RUNES.filter((r) => r.stack || !run.runes.includes(r.id));
  const out: RuneId[] = [];
  while (out.length < 3 && out.length < pool.length) {
    const left = pool.filter((r) => !out.includes(r.id));
    const total = left.reduce((n, r) => n + r.weight, 0);
    let x = rand() * total;
    let pick = left[left.length - 1];
    for (const r of left) {
      x -= r.weight;
      if (x <= 0) {
        pick = r;
        break;
      }
    }
    out.push(pick.id);
  }
  return out;
}

export const runeById = (id: string) => RUNES.find((r) => r.id === id);
export const count = (run: SealRun, id: RuneId) => run.runes.filter((x) => x === id).length;

/** Sefer maçının başlangıç dizilimi: oyuncu beyaz, fazladan taşlar 3. sıraya (a3, h3, b3, g3, c3, f3, d3, e3 sırasıyla) */
export function sealPosition(run: SealRun): ImportedPosition {
  const base = parseFenStrict(START_FEN) as ImportedPosition;
  const cells = base.cells.map((row) => row.map((c) => (c ? { ...c } : null)));
  const slots = [0, 7, 1, 6, 2, 5, 3, 4];
  let si = 0;
  const place = (type: PCell['type']) => {
    while (si < slots.length && cells[5][slots[si]]) si++;
    if (si >= slots.length) return;
    cells[5][slots[si]] = { type, color: 'w', hasMoved: true };
    si++;
  };
  // güçlü taşlar önce kenar karelere
  for (let i = 0; i < count(run, 'kule-burcu'); i++) place('rook');
  for (let i = 0; i < count(run, 'yedek-fil'); i++) place('bishop');
  for (let i = 0; i < count(run, 'yedek-at'); i++) place('knight');
  for (let i = 0; i < count(run, 'golge-piyon'); i++) place('pawn');
  let castling = 'KQkq';
  if (run.runes.includes('donmus-kule')) {
    cells[0][0] = null;
    castling = 'KQk';
  }
  return { ...base, cells: cells as ImportedPosition['cells'], castling, plies: 0, sans: [], source: 'fen' };
}

/** Rakip: 6 botun sırasıyla; Sersemlik Büyüsü bir kademe aşağı düşünür */
export function sealBotIndex(round: number) {
  return Math.max(0, Math.min(5, round));
}
export function sealThinkLevel(run: SealRun, level: number) {
  return run.runes.includes('sersem-buyu') ? Math.max(1, level - 1) : level;
}
export function sealHints(run: SealRun) {
  return run.runes.includes('kahin-gozu') ? 2 : 0;
}
/** Kazanılan maçın altını: 40 + 20 × tur, Altın Mühür ile 1,5 kat */
export function sealGold(run: SealRun, round: number) {
  const g = 40 + 20 * round;
  return Math.round(run.runes.includes('altin-muhur') ? g * 1.5 : g);
}
