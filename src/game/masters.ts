// Ölümsüz Maçlar: oyuncu ünlü bir maçta ustanın yerine oturur. Hamleler kendiliğinden oynanır,
// dönüm noktalarında oyun durur ve ustanın hamlesini ister.
import type { AnalyzedMove, MoveClass } from './analysis';
import type { FilmScene } from './film';

export type Ask = {
  /** Oyuncudan istenen yarım hamle (0'dan başlar) */
  ply: number;
  /** Soru */
  q: string;
  /** Doğru hamleden sonra görünen açıklama */
  a: string;
};
export type Master = {
  id: string;
  title: string;
  /** Yeri ve yılı */
  when: string;
  white: string;
  black: string;
  /** Oyuncunun oynadığı usta ve rengi */
  hero: string;
  color: 'w' | 'b';
  /** Hamleler (UCI) */
  m: string;
  sans: string;
  /** Oyunun kendi motoruyla hesaplanan değerler: başlangıç ve her yarım hamleden sonrası (beyaz açısından, santipiyon) */
  evals: number[];
  /** Filmde görünen hamle sınıfları (yazılmayanlar 'best') */
  cls: Record<number, MoveClass>;
  asks: Ask[];
  scenes: FilmScene[];
  relic: string;
};

export const MASTER_LIVES = 3;
export const MASTER_REWARD = 60;

export const OPERA: Master = {
  id: 'opera',
  title: 'Opera Maçı',
  when: 'Paris, 1858',
  white: 'Paul Morphy',
  black: 'Brunswick Dükü ve Kont Isouard',
  hero: 'Morphy',
  color: 'w',
  m: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8',
  sans: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  evals: [17, 29, 10, 5, 44, 44, 72, 68, 106, 107, 103, 90, 189, 186, 226, 91, 71, 43, 18, -3, 80, 102, 286, 292, 350, 344, 521, 521, 1010, 1010, 1500, 1500, 1500, 1500],
  cls: { 18: 'excellent', 19: 'inaccuracy', 23: 'good', 30: 'brilliant' },
  asks: [
    { ply: 12, q: 'Tek hamleyle iki zayıf noktaya birden saldır.', a: 'Vezir hem f7 hem b7 piyonuna bakıyor. Siyah ikisini birden koruyamaz.' },
    { ply: 18, q: 'Siyahın piyonu filine saldırıyor. Morphy geri çekilmedi, bir taş feda etti.', a: 'At feda edildi. Siyahın şahı ortada kaldı, hatlar açılıyor.' },
    { ply: 22, q: 'd7 atı açmazda. Tek hamleyle hem şahını güvene al hem yeni bir taşı saldırıya kat.', a: 'Uzun rok: şah güvende, kale d hattında.' },
    { ply: 24, q: 'Saldırıyı durdurma. Koruyan taşı ortadan kaldır.', a: 'Kale de feda edildi. Öteki kale onun yerini alacak.' },
    { ply: 30, q: 'Bir sonraki hamle mat olabilir. Bunun için en değerli taşını ver.', a: 'Vezir fedası! At veziri almak zorunda ve d8 karesi açılıyor.' },
    { ply: 32, q: 'Maçı bitir.', a: 'Mat. Morphy’nin tahtada yalnızca bir kalesi ve bir fili kaldı, ama ikisi yetti.' }
  ],
  scenes: [{ from: 18, count: 3 }, { from: 22, count: 3 }, { from: 30, count: 3 }],
  relic: 'altın opera dürbünü'
};

export const MASTERS = [OPERA];

/** Filmin beklediği analiz listesi */
export function masterMoves(g: Master): AnalyzedMove[] {
  return g.sans.split(' ').map((san, ply) => ({
    ply,
    color: ply % 2 ? 'b' : 'w',
    san,
    evalBefore: g.evals[ply],
    evalAfter: g.evals[ply + 1],
    loss: 0,
    cls: g.cls[ply] || 'best',
    bestSan: null,
    accuracy: 100
  }));
}

/** Kazanılan emanetler: maç kimliği → kazanıldığı zaman */
export function normalizeMasters(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of MASTERS) {
    const t = Number((raw as Record<string, unknown> | null | undefined)?.[g.id]);
    if (t > 0) out[g.id] = t;
  }
  return out;
}
