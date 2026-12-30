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
  /** Son hamlede kabul edilen öteki matlar */
  alts?: string[];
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

export const IMMORTAL: Master = {
  id: 'immortal',
  title: 'Ölümsüz Oyun',
  when: 'Londra, 1851',
  white: 'Adolf Anderssen',
  black: 'Lionel Kieseritzky',
  hero: 'Anderssen',
  color: 'w',
  m: 'e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6 h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7',
  sans: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
  evals: [17, 15, 11, -53, -46, -81, -66, -55, -5, 0, 12, 12, 11, -52, -7, -20, 4, -20, -25, -130, -124, -276, -271, -240, -240, -194, -207, -183, -166, -163, -155, -157, 31, -55, -38, -598, -327, -509, -440, -340, 1500, 1500, 1500, 1500, 1500, 1500],
  cls: { 0: 'book', 1: 'book', 2: 'inaccuracy', 3: 'book', 4: 'book', 5: 'book', 7: 'good', 9: 'excellent', 12: 'inaccuracy', 13: 'good', 14: 'excellent', 15: 'excellent', 18: 'inaccuracy', 20: 'mistake', 31: 'mistake', 32: 'inaccuracy', 34: 'blunder', 35: 'blunder', 36: 'mistake', 39: 'blunder', 42: 'brilliant' },
  asks: [
    { ply: 20, q: 'Siyahın piyonu filine saldırıyor. Fili bırak, kaleni oynat.', a: 'Fil gidiyor, ama siyahın veziri sıkışıyor.' },
    { ply: 34, q: 'İki kalen birden saldırı altında. Onları savunma, filini saldırıya sok.', a: 'Anderssen iki kalesini de feda ediyor.' },
    { ply: 36, q: 'Siyah vezirin savunmaya dönmesini engelle.', a: 'Piyon, vezirin g7 karesine giden yolunu kesti.' },
    { ply: 40, q: 'Şah çekerek matı başlat.', a: 'Siyah şah köşeye sıkıştı.' },
    { ply: 42, q: 'Bir hamle sonra mat var. Bunun için en değerli taşını ver.', a: 'Vezir fedası! At veziri almak zorunda ve e7 karesini bırakıyor.' },
    { ply: 44, q: 'Maçı bitir.', a: 'Mat. Anderssen bir filini, iki kalesini ve vezirini verdi; kalan üç hafif taş yetti.' }
  ],
  scenes: [{ from: 26, count: 3 }, { from: 40, count: 5 }],
  relic: 'altın kum saati'
};

export const EVERGREEN: Master = {
  id: 'evergreen',
  title: 'Her Dem Yeşil Oyun',
  when: 'Berlin, 1852',
  white: 'Adolf Anderssen',
  black: 'Jean Dufresne',
  hero: 'Anderssen',
  color: 'w',
  m: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 e5d4 e1g1 d4d3 d1b3 d8f6 e4e5 f6g6 f1e1 g8e7 c1a3 b7b5 b3b5 a8b8 b5a4 a5b6 b1d2 c8b7 d2e4 g6f5 c4d3 f5h5 e4f6 g7f6 e5f6 h8g8 a1d1 h5f3 e1e7 c6e7 a4d7 e8d7 d3f5 d7e8 f5d7 e8f8 a3e7',
  sans: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
  evals: [17, 15, 0, 25, 5, 12, 26, -52, -52, -50, -62, -67, -67, -65, -15, 5, 1, -8, -23, -8, -27, -96, -51, -44, -41, 54, 64, 12, -18, 48, 141, 141, 142, 103, 74, 74, 108, -7, 258, 234, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500],
  cls: { 0: 'book', 1: 'book', 2: 'book', 3: 'book', 4: 'book', 5: 'book', 6: 'inaccuracy', 13: 'good', 16: 'excellent', 20: 'inaccuracy', 21: 'good', 25: 'excellent', 26: 'good', 29: 'inaccuracy', 32: 'good', 36: 'inaccuracy', 37: 'blunder', 39: 'blunder', 40: 'brilliant' },
  asks: [
    { ply: 6, q: 'Bir piyon ver, karşılığında merkezi hızla ele geçir.', a: 'Evans Gambiti. Fil piyonu alırsa c3 ve d4 zaman kazanarak geliyor.' },
    { ply: 36, q: 'Siyah karşı saldırıya geçti. Geri çekilme, oyuna girmemiş son kaleni getir.', a: 'Kale d hattında. Son darbe onun önünden gelecek.' },
    { ply: 38, q: 'Siyah şahın önündeki savunmayı kır: kaleni ver.', a: 'Kale feda edildi, siyahın savunması dağılıyor.' },
    { ply: 40, q: 'Şimdi en değerli taşını ver.', a: 'Vezir fedası! Şah veziri alınca açığa çıkıyor.' },
    { ply: 42, q: 'Tek hamleyle iki taştan birden şah çek.', a: 'Çifte şah: hem fil hem kale. Şah kaçmak zorunda.' },
    { ply: 46, q: 'Maçı bitir.', a: 'Mat. Siyah da bir hamle sonra mat edebilirdi, ama sırası gelmedi.' }
  ],
  scenes: [{ from: 30, count: 3 }, { from: 38, count: 3 }, { from: 42, count: 5 }],
  relic: 'yeşil defne çelengi'
};

export const CENTURY: Master = {
  id: 'century',
  title: 'Yüzyılın Oyunu',
  when: 'New York, 1956',
  white: 'Donald Byrne',
  black: 'Bobby Fischer',
  hero: 'Fischer',
  color: 'b',
  m: 'g1f3 g8f6 c2c4 g7g6 b1c3 f8g7 d2d4 e8g8 c1f4 d7d5 d1b3 d5c4 b3c4 c7c6 e2e4 b8d7 a1d1 d7b6 c4c5 c8g4 f4g5 b6a4 c5a3 a4c3 b2c3 f6e4 g5e7 d8b6 f1c4 e4c3 e7c5 f8e8 e1f1 g4e6 c5b6 e6c4 f1g1 c3e2 g1f1 e2d4 f1g1 d4e2 g1f1 e2c3 f1g1 a7b6 a3b4 a8a4 b4b6 c3d1 h2h3 a4a2 g1h2 d1f2 h1e1 e8e1 b6d8 g7f8 f3e1 c4d5 e1f3 f2e4 d8b8 b7b5 h3h4 h7h5 f3e5 g8g7 h2g1 f8c5 g1f1 e4g3 f1e1 c5b4 e1d1 d5b3 d1c1 g3e2 c1b1 e2c3 b1c1 a2c2',
  sans: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#',
  alts: ['b4a3'],
  evals: [17, 13, 12, 11, 34, 20, 29, 29, 41, 30, 21, 5, 4, 5, -6, -17, 33, 30, 21, 28, 46, -37, -46, -66, -61, -61, 12, 26, 7, -45, -42, -88, -30, -30, -68, -236, -236, -236, -236, -236, -215, -215, -234, -234, -264, -264, -302, -302, -298, -325, -346, -445, -457, -501, -487, -513, -575, -588, -593, -608, -606, -634, -642, -678, -620, -715, -640, -875, -888, -1336, -1287, -1500, -1500, -1500, -1500, -1500, -1500, -1500, -1500, -1500, -1500, -1500, -1500],
  cls: { 0: 'book', 1: 'book', 2: 'book', 3: 'book', 4: 'book', 5: 'book', 8: 'excellent', 10: 'excellent', 15: 'good', 19: 'excellent', 20: 'inaccuracy', 21: 'brilliant', 22: 'excellent', 25: 'inaccuracy', 28: 'good', 30: 'good', 31: 'good', 33: 'brilliant', 48: 'good', 50: 'inaccuracy', 52: 'good', 53: 'excellent', 54: 'good', 60: 'good', 62: 'good', 63: 'good', 64: 'inaccuracy', 65: 'inaccuracy', 66: 'mistake', 68: 'blunder', 69: 'good', 70: 'mistake' },
  asks: [
    { ply: 21, q: 'Beyaz vezir c5’te. Atını tahtanın kenarına koy ve c3 atını zorla.', a: 'Beyaz bu atı alırsa siyah, e4’e giren atıyla hem vezire hem file saldırır.' },
    { ply: 33, q: 'Vezirin saldırı altında. Onu kaçırma, daha büyük bir planın var.', a: 'Vezir fedası! Bu hamleyi yapan Fischer 13 yaşındaydı.' },
    { ply: 35, q: 'Vezirini alan fili alma. Önce şah çek.', a: 'Şahlar başlıyor. At her dönüşte bir şey koparacak.' },
    { ply: 45, q: 'Hesaplaşma zamanı: beyazın filini al.', a: 'a hattı açıldı, kale beyaz vezire saldırıyor.' },
    { ply: 75, q: 'Kral avı sürüyor. Filinle şah çek.', a: 'Siyahın taşları şahı birlikte köşeye sürüyor.' },
    { ply: 81, q: 'Maçı bitir.', a: 'Mat. Beyazın veziri uzakta kaldı, oyuna yetişemedi.' }
  ],
  scenes: [{ from: 21, count: 3 }, { from: 33, count: 3 }, { from: 77, count: 5 }],
  relic: 'altın elma'
};

export const RETI: Master = {
  id: 'reti',
  title: 'Viyana Minyatürü',
  when: 'Viyana, 1910',
  white: 'Richard Réti',
  black: 'Savielly Tartakower',
  hero: 'Réti',
  color: 'w',
  m: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 d1d3 e7e5 d4e5 d8a5 c1d2 a5e5 e1c1 f6e4 d3d8 e8d8 d2g5 d8c7 g5d8',
  sans: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
  evals: [17, 15, 43, 45, 47, 28, 37, 37, 37, 1, 17, 18, 31, 32, 32, 32, 1500, 1500, 1500, 1500, 1500, 1500],
  cls: { 0: 'book', 1: 'book', 2: 'book', 3: 'book', 4: 'book', 5: 'book', 8: 'good', 9: 'excellent', 15: 'blunder', 16: 'brilliant' },
  asks: [
    { ply: 14, q: 'Şahını güvene al ve kaleni d hattına getir.', a: 'Siyah e4 atını alabilir, ama bu bir tuzak.' },
    { ply: 16, q: 'En değerli taşını ver ve siyah şahı d8 karesine çek.', a: 'Vezir fedası! Şah almak zorunda.' },
    { ply: 18, q: 'Tek hamleyle iki taştan birden şah çek.', a: 'Çifte şah: hem fil hem kale. Araya taş konamaz, şah kaçmalı.' },
    { ply: 20, q: 'Maçı bitir.', a: 'On bir hamlede mat.' }
  ],
  scenes: [{ from: 14, count: 2 }, { from: 16, count: 5 }],
  relic: 'porselen kahve fincanı'
};

export const KING_WALK: Master = {
  id: 'kingwalk',
  title: 'Şahın Yürüyüşü',
  when: 'Londra, 1912',
  white: 'Edward Lasker',
  black: 'George Alan Thomas',
  hero: 'Lasker',
  color: 'w',
  m: 'd2d4 f7f5 g1f3 g8f6 c1g5 e7e6 b1c3 f8e7 g5f6 e7f6 e2e4 f5e4 c3e4 b7b6 f3e5 e8g8 f1d3 c8b7 d1h5 d8e7 h5h7 g8h7 e4f6 h7h6 e5g4 h6g5 h2h4 g5f4 g2g3 f4f3 d3e2 f3g2 h1h2 g2g1 e1d2',
  sans: 'd4 f5 Nf3 Nf6 Bg5 e6 Nc3 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+ Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#',
  alts: ['e1c1'],
  evals: [17, 8, 63, 69, 56, 34, 46, 43, 44, 25, 20, 20, 19, 32, 63, 36, 36, -26, 58, -44, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500],
  cls: { 0: 'book', 1: 'good', 2: 'book', 3: 'book', 4: 'book', 5: 'book', 8: 'excellent', 13: 'good', 14: 'good', 16: 'inaccuracy', 17: 'inaccuracy', 18: 'inaccuracy', 19: 'blunder', 20: 'brilliant' },
  asks: [
    { ply: 18, q: 'Siyah şaha saldırı hazırla: vezirini oyuna sok.', a: 'Vezir ve fil birlikte h7 karesine bakıyor.' },
    { ply: 20, q: 'En değerli taşını ver ve siyah şahı dışarı çek.', a: 'Vezir fedası! Şah almak zorunda ve yürüyüşü başlıyor.' },
    { ply: 22, q: 'Atınla çifte şah çek.', a: 'At ve fil birlikte şah çekiyor. Şah öne çıkıyor.' },
    { ply: 24, q: 'Öteki atınla şahı daha da ileri sür.', a: 'Şah kendi taşlarından uzaklaşıyor.' },
    { ply: 34, q: 'Mat için kendi şahını oynat.', a: 'Mat. Şah yoldan çekildi ve kale işi bitirdi. Siyah şah tahtanın bir ucundan öbür ucuna yürüdü.' }
  ],
  scenes: [{ from: 20, count: 5 }, { from: 30, count: 5 }],
  relic: 'pirinç pusula'
};

export const MASTERS = [OPERA, RETI, KING_WALK, IMMORTAL, EVERGREEN, CENTURY];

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
