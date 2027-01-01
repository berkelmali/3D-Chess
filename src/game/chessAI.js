// =============================================================================
// Cathedral Mate – Yerel satranç motoru (API anahtarı / internet gerektirmez)
// 0x88 tahta, alfa-beta (PVS), iteratif derinleştirme, sessizlik araması,
// transpozisyon tablosu, null-move ve geç hamle azaltma (LMR).
// Kurallar oyunun 3D motoruyla aynıdır: rok var, piyon otomatik vezir olur,
// geçerken alma (en passant) yok.
// =============================================================================

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const WHITE = 0, BLACK = 8;
const TYPE_NAMES = [null, 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const TYPE_IDS = { pawn: PAWN, knight: KNIGHT, bishop: BISHOP, rook: ROOK, queen: QUEEN, king: KING };
const SAN_LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];
const FILES = 'abcdefgh';

const KNIGHT_OFFS = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING_OFFS = [-17, -16, -15, -1, 1, 15, 16, 17];
const BISHOP_DIRS = [-17, -15, 15, 17];
const ROOK_DIRS = [-16, -1, 1, 16];

const CR_WK = 1, CR_WQ = 2, CR_BK = 4, CR_BQ = 8;

// Varyantlar: 0 klasik (Chess960 ve Savaş Sisi de kural olarak klasiktir), 1 Sunak Hâkimiyeti, 2 Atomik
export const V_STANDARD = 0, V_KOTH = 1, V_ATOMIC = 2;
const VARIANT_IDS = { standard: V_STANDARD, chess960: V_STANDARD, fog: V_STANDARD, koth: V_KOTH, atomic: V_ATOMIC };
const HILL = [0x33, 0x34, 0x43, 0x44]; // d5 e5 d4 e4
function onHill(sq) { return sq === 0x33 || sq === 0x34 || sq === 0x43 || sq === 0x44; }
function kingsTouch(a, b) {
  if (a < 0 || b < 0) return false;
  return Math.abs((a >> 4) - (b >> 4)) <= 1 && Math.abs((a & 7) - (b & 7)) <= 1;
}
const AROUND = [-17, -16, -15, -1, 1, 15, 16, 17];

const MATE = 30000;
const INF = 32000;

// -----------------------------------------------------------------------------
// Değerlendirme tabloları (beyaz bakış açısı, indeks = satır*8+sütun, satır 0 = 8. yatay)
// -----------------------------------------------------------------------------
const VAL_MG = [0, 82, 337, 365, 477, 1025, 0];
const VAL_EG = [0, 94, 281, 297, 512, 936, 0];
const PHASE_W = [0, 0, 1, 1, 2, 4, 0];

const PST_MG = [
  null,
  [ // pawn
    0, 0, 0, 0, 0, 0, 0, 0,
    98, 134, 61, 95, 68, 126, 34, -11,
    -6, 7, 26, 31, 65, 56, 25, -20,
    -14, 13, 6, 21, 23, 12, 17, -23,
    -27, -2, -5, 12, 17, 6, 10, -25,
    -26, -4, -4, -10, 3, 3, 33, -12,
    -35, -1, -20, -23, -15, 24, 38, -22,
    0, 0, 0, 0, 0, 0, 0, 0],
  [ // knight
    -167, -89, -34, -49, 61, -97, -15, -107,
    -73, -41, 72, 36, 23, 62, 7, -17,
    -47, 60, 37, 65, 84, 129, 73, 44,
    -9, 17, 19, 53, 37, 69, 18, 22,
    -13, 4, 16, 13, 28, 19, 21, -8,
    -23, -9, 12, 10, 19, 17, 25, -16,
    -29, -53, -12, -3, -1, 18, -14, -19,
    -105, -21, -58, -33, -17, -28, -19, -23],
  [ // bishop
    -29, 4, -82, -37, -25, -42, 7, -8,
    -26, 16, -18, -13, 30, 59, 18, -47,
    -16, 37, 43, 40, 35, 50, 37, -2,
    -4, 5, 19, 50, 37, 37, 7, -2,
    -6, 13, 13, 26, 34, 12, 10, 4,
    0, 15, 15, 15, 14, 27, 18, 10,
    4, 15, 16, 0, 7, 21, 33, 1,
    -33, -3, -14, -21, -13, -12, -39, -21],
  [ // rook
    32, 42, 32, 51, 63, 9, 31, 43,
    27, 32, 58, 62, 80, 67, 26, 44,
    -5, 19, 26, 36, 17, 45, 61, 16,
    -24, -11, 7, 26, 24, 35, -8, -20,
    -36, -26, -12, -1, 9, -7, 6, -23,
    -45, -25, -16, -17, 3, 0, -5, -33,
    -44, -16, -20, -9, -1, 11, -6, -71,
    -19, -13, 1, 17, 16, 7, -37, -26],
  [ // queen
    -28, 0, 29, 12, 59, 44, 43, 45,
    -24, -39, -5, 1, -16, 57, 28, 54,
    -13, -17, 7, 8, 29, 56, 47, 57,
    -27, -27, -16, -16, -1, 17, -2, 1,
    -9, -26, -9, -10, -2, -4, 3, -3,
    -14, 2, -11, -2, -5, 2, 14, 5,
    -35, -8, 11, 2, 8, 15, -3, 1,
    -1, -18, -9, 10, -15, -25, -31, -50],
  [ // king
    -65, 23, 16, -15, -56, -34, 2, 13,
    29, -1, -20, -7, -8, -4, -38, -29,
    -9, 24, 2, -16, -20, 6, 22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49, -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
    1, 7, -8, -64, -43, -16, 9, 8,
    -15, 36, 12, -54, 8, -28, 24, 14]
];

const PST_EG = [
  null,
  [ // pawn
    0, 0, 0, 0, 0, 0, 0, 0,
    178, 173, 158, 134, 147, 132, 165, 187,
    94, 100, 85, 67, 56, 53, 82, 84,
    32, 24, 13, 5, -2, 4, 17, 17,
    13, 9, -3, -7, -7, -8, 3, -1,
    4, 7, -6, 1, 0, -5, -1, -8,
    13, 8, 8, 10, 13, 0, 2, -7,
    0, 0, 0, 0, 0, 0, 0, 0],
  [ // knight
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25, -8, -25, -2, -9, -25, -24, -52,
    -24, -20, 10, 9, -1, -9, -19, -41,
    -17, 3, 22, 22, 22, 11, 8, -18,
    -18, -6, 16, 25, 16, 17, 4, -18,
    -23, -3, -1, 15, 10, -3, -20, -22,
    -42, -20, -10, -5, -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64],
  [ // bishop
    -14, -21, -11, -8, -7, -9, -17, -24,
    -8, -4, 7, -12, -3, -13, -4, -14,
    2, -8, 0, -1, -2, 6, 0, 4,
    -3, 9, 12, 9, 14, 10, 3, 2,
    -6, 3, 13, 19, 7, 10, -3, -9,
    -12, -3, 8, 10, 13, 3, -7, -15,
    -14, -18, -7, -1, 4, -9, -15, -27,
    -23, -9, -23, -5, -9, -16, -5, -17],
  [ // rook
    13, 10, 18, 15, 12, 12, 8, 5,
    11, 13, 13, 11, -3, 3, 8, 3,
    7, 7, 7, 5, 4, -3, -5, -3,
    4, 3, 13, 1, 2, 1, -1, 2,
    3, 5, 8, 4, -5, -6, -8, -11,
    -4, 0, -5, -1, -7, -12, -8, -16,
    -6, -6, 0, 2, -9, -9, -11, -3,
    -9, 2, 3, -1, -5, -13, 4, -20],
  [ // queen
    -9, 22, 22, 27, 27, 19, 10, 20,
    -17, 20, 32, 41, 58, 25, 30, 0,
    -20, 6, 9, 49, 47, 35, 19, 9,
    3, 22, 24, 45, 57, 40, 57, 36,
    -18, 28, 19, 47, 31, 34, 39, 23,
    -16, -27, 15, 6, 9, 17, 10, 5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43, -5, -32, -20, -41],
  [ // king
    -74, -35, -18, -18, -11, 15, 4, -17,
    -12, 17, 14, 17, 17, 38, 23, 11,
    10, 17, 23, 15, 20, 45, 44, 13,
    -8, 22, 24, 27, 26, 33, 26, 3,
    -18, -4, 21, 24, 27, 23, 9, -11,
    -19, -3, 11, 21, 23, 16, 7, -9,
    -27, -11, 4, 13, 14, 4, -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43]
];

// Önceden hesaplanmış [renk][tip][0x88 kare] -> mg / eg puanı (malzeme dahil)
const MG = [[], []];
const EG = [[], []];
for (let side = 0; side < 2; side++) {
  for (let t = 1; t <= 6; t++) {
    MG[side][t] = new Int16Array(128);
    EG[side][t] = new Int16Array(128);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const idx = side === 0 ? r * 8 + c : (7 - r) * 8 + c;
        MG[side][t][r * 16 + c] = VAL_MG[t] + PST_MG[t][idx];
        EG[side][t][r * 16 + c] = VAL_EG[t] + PST_EG[t][idx];
      }
    }
  }
}

// -----------------------------------------------------------------------------
// Zobrist anahtarları (deterministik 32-bit, iki bağımsız anahtar)
// -----------------------------------------------------------------------------
let seed = 0x9e3779b9;
function rnd32() {
  seed ^= seed << 13; seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5; seed >>>= 0;
  return seed | 0;
}
const ZP1 = [], ZP2 = [];
for (let p = 0; p < 16; p++) {
  ZP1.push(new Int32Array(128));
  ZP2.push(new Int32Array(128));
  for (let s = 0; s < 128; s++) { ZP1[p][s] = rnd32(); ZP2[p][s] = rnd32(); }
}
const ZC1 = new Int32Array(16), ZC2 = new Int32Array(16);
for (let i = 0; i < 16; i++) { ZC1[i] = rnd32(); ZC2[i] = rnd32(); }
const ZS1 = rnd32(), ZS2 = rnd32();
// geçerken alma (en passant) sütunu için anahtar
const ZE1 = new Int32Array(8), ZE2 = new Int32Array(8);
for (let i = 0; i < 8; i++) { ZE1[i] = rnd32(); ZE2[i] = rnd32(); }
// Hamle bayrakları: 1=rok, 2=terfi, 4=geçerken alma. Terfi taşı (m >> 17) & 7
const F_CASTLE = 1, F_PROMO = 2, F_EP = 4;
const PROMO_TYPES = [QUEEN, KNIGHT, ROOK, BISHOP];
export function moveFlags(m) { return (m >> 14) & 7; }
export function promoOf(m) { return ((m >> 14) & F_PROMO) ? ((m >> 17) & 7) || QUEEN : 0; }

// -----------------------------------------------------------------------------
// Pozisyon
// -----------------------------------------------------------------------------
export class Position {
  constructor() {
    this.b = new Int8Array(128);
    this.side = WHITE;
    this.castle = 0;
    this.ep = -1; // geçerken alınabilecek kare (0x88), yoksa -1
    this.kings = [0, 0];
    this.h1 = 0; this.h2 = 0;
    this.stack = [];
    this.hist1 = [];
    this.hist2 = [];
    this.variant = V_STANDARD;
    // rok dosyaları (Chess960 için): şah, şah kanadı kalesi, vezir kanadı kalesi
    this.kf = 4; this.kr = 7; this.qr = 0;
    this.boom = []; // Atomik: patlayan taşlar (hamle başına)
    // Bot kişiliği: aggr > 0 saldırgan (taşlarını rakip şaha yaklaştırır), < 0 savunmacı (kendi şahının çevresinde tutar)
    this.aggr = 0;
    this.aggrSide = -1; // botun rengi (WHITE/BLACK)
  }

  /** ep: geçerken alma hedef karesi {r,c} (son hamle iki kare piyon ilerlemesiyse) */
  static fromCells(cells, turn, ep, opts) {
    const p = new Position();
    if (opts && typeof opts === 'object') {
      p.variant = VARIANT_IDS[opts.variant] || V_STANDARD;
      const cf = opts.castle;
      if (cf && typeof cf.k === 'number') { p.kf = cf.k; p.kr = cf.kr; p.qr = cf.qr; }
    }
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = cells[r][c];
        if (!cell) continue;
        const t = TYPE_IDS[cell.type];
        const col = cell.color === 'w' ? WHITE : BLACK;
        const sq = r * 16 + c;
        p.b[sq] = col | t;
        if (t === KING) p.kings[col ? 1 : 0] = sq;
      }
    }
    if (p.variant === V_ATOMIC) {
      // şahı olmayan taraf (patlamış) için -1
      let wk = false, bk = false;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) continue;
        if (p.b[sq] === (WHITE | KING)) wk = true;
        if (p.b[sq] === (BLACK | KING)) bk = true;
      }
      if (!wk) p.kings[0] = -1;
      if (!bk) p.kings[1] = -1;
    }
    const moved = (r, c) => Boolean(cells[r][c] && cells[r][c].hasMoved);
    const is = (r, c, type, color) => cells[r][c] && cells[r][c].type === type && cells[r][c].color === color;
    const kf = p.kf, kr = p.kr, qr = p.qr;
    if (is(7, kf, 'king', 'w') && !moved(7, kf)) {
      if (is(7, kr, 'rook', 'w') && !moved(7, kr)) p.castle |= CR_WK;
      if (is(7, qr, 'rook', 'w') && !moved(7, qr)) p.castle |= CR_WQ;
    }
    if (is(0, kf, 'king', 'b') && !moved(0, kf)) {
      if (is(0, kr, 'rook', 'b') && !moved(0, kr)) p.castle |= CR_BK;
      if (is(0, qr, 'rook', 'b') && !moved(0, qr)) p.castle |= CR_BQ;
    }
    p.side = turn === 'b' ? BLACK : WHITE;
    if (ep && typeof ep.r === 'number') {
      const esq = ep.r * 16 + ep.c;
      // yalnızca gerçekten geçerken alma yapabilecek bir piyon varsa say (tekrar sayımı doğru olsun)
      const dir = p.side === WHITE ? 16 : -16;
      const pawn = p.side | PAWN;
      const canCap = [esq + dir - 1, esq + dir + 1].some((s) => !(s & 0x88) && p.b[s] === pawn);
      if (canCap && !p.b[esq]) p.ep = esq;
    }
    p.computeHash();
    return p;
  }

  computeHash() {
    let h1 = 0, h2 = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const pc = this.b[sq];
      if (pc) { h1 ^= ZP1[pc][sq]; h2 ^= ZP2[pc][sq]; }
    }
    h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
    if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
    if (this.side) { h1 ^= ZS1; h2 ^= ZS2; }
    this.h1 = h1; this.h2 = h2;
  }

  key() { return `${this.h1 >>> 0}:${this.h2 >>> 0}`; }

  attacked(sq, by) {
    if (sq < 0) return false;
    const b = this.b;
    // piyonlar
    if (by === WHITE) {
      const a = sq + 15, c = sq + 17;
      if (!(a & 0x88) && b[a] === (WHITE | PAWN)) return true;
      if (!(c & 0x88) && b[c] === (WHITE | PAWN)) return true;
    } else {
      const a = sq - 15, c = sq - 17;
      if (!(a & 0x88) && b[a] === (BLACK | PAWN)) return true;
      if (!(c & 0x88) && b[c] === (BLACK | PAWN)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const t = sq + KNIGHT_OFFS[i];
      if (!(t & 0x88) && b[t] === (by | KNIGHT)) return true;
      const k = sq + KING_OFFS[i];
      if (!(k & 0x88) && b[k] === (by | KING)) return true;
    }
    for (let i = 0; i < 4; i++) {
      const d = BISHOP_DIRS[i];
      let t = sq + d;
      while (!(t & 0x88)) {
        const pc = b[t];
        if (pc) {
          if (pc === (by | BISHOP) || pc === (by | QUEEN)) return true;
          break;
        }
        t += d;
      }
      const d2 = ROOK_DIRS[i];
      t = sq + d2;
      while (!(t & 0x88)) {
        const pc = b[t];
        if (pc) {
          if (pc === (by | ROOK) || pc === (by | QUEEN)) return true;
          break;
        }
        t += d2;
      }
    }
    return false;
  }

  inCheck(side = this.side) {
    const k = this.kings[side ? 1 : 0];
    if (this.variant === V_ATOMIC) {
      if (k < 0 || this.kings[side ? 0 : 1] < 0) return false;
      if (kingsTouch(k, this.kings[side ? 0 : 1])) return false;
    }
    return this.attacked(k, side ^ 8);
  }

  /** make() sonrasında: hamleyi yapan taraf için hamle yasa dışı mı? */
  illegalAfter() {
    const mover = this.side ^ 8;
    if (this.variant === V_ATOMIC) {
      const mine = this.kings[mover ? 1 : 0], theirs = this.kings[mover ? 0 : 1];
      if (mine < 0) return true; // kendi şahını patlatamazsın
      if (theirs < 0) return false; // rakip şah patladı: kazanan hamle
      if (kingsTouch(mine, theirs)) return false;
      return this.attacked(mine, this.side);
    }
    return this.attacked(this.kings[mover ? 1 : 0], this.side);
  }

  /** Sıradaki taraf varyant kuralıyla kaybetti mi (atomik: şahı patladı, tepe: rakip şah merkezde)? */
  lost() {
    if (this.variant === V_ATOMIC) return this.kings[this.side ? 1 : 0] < 0;
    if (this.variant === V_KOTH) return onHill(this.kings[this.side ? 0 : 1]);
    return false;
  }

  // Hamle kodlama: from | to<<7 | flags<<14  (flags: 1=rok, 2=terfi)
  genMoves(out, capturesOnly = false) {
    const b = this.b, us = this.side, them = us ^ 8;
    let n = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = b[sq];
      if (!pc || (pc & 8) !== us) continue;
      const t = pc & 7;
      if (t === PAWN) {
        const dir = us === WHITE ? -16 : 16;
        const startRank = us === WHITE ? 6 : 1;
        const promoRank = us === WHITE ? 0 : 7;
        const one = sq + dir;
        if (!(one & 0x88) && !b[one]) {
          const promo = (one >> 4) === promoRank;
          if (promo) {
            // vezir her zaman; alt terfiler yalnızca tam aramada
            for (const pt of capturesOnly ? [QUEEN] : PROMO_TYPES) out[n++] = sq | (one << 7) | (F_PROMO << 14) | (pt << 17);
          } else if (!capturesOnly) {
            out[n++] = sq | (one << 7);
            if ((sq >> 4) === startRank) {
              const two = one + dir;
              if (!b[two]) out[n++] = sq | (two << 7);
            }
          }
        }
        for (const cd of [dir - 1, dir + 1]) {
          const to = sq + cd;
          if (to & 0x88) continue;
          const tp = b[to];
          if (tp && (tp & 8) === them) {
            const promo = (to >> 4) === promoRank;
            if (promo) {
              for (const pt of capturesOnly ? [QUEEN] : PROMO_TYPES) out[n++] = sq | (to << 7) | (F_PROMO << 14) | (pt << 17);
            } else {
              out[n++] = sq | (to << 7);
            }
          } else if (to === this.ep) {
            out[n++] = sq | (to << 7) | (F_EP << 14);
          }
        }
      } else if (t === KNIGHT || t === KING) {
        const offs = t === KNIGHT ? KNIGHT_OFFS : KING_OFFS;
        for (let i = 0; i < 8; i++) {
          const to = sq + offs[i];
          if (to & 0x88) continue;
          const tp = b[to];
          if (tp) {
            if ((tp & 8) === them && !(t === KING && this.variant === V_ATOMIC)) out[n++] = sq | (to << 7);
          } else if (!capturesOnly) {
            out[n++] = sq | (to << 7);
          }
        }
        if (t === KING && !capturesOnly && this.castle) n = this.genCastles(out, n, sq, us);
      } else {
        const dirs = t === BISHOP ? BISHOP_DIRS : t === ROOK ? ROOK_DIRS : KING_OFFS;
        for (let i = 0; i < dirs.length; i++) {
          const d = dirs[i];
          let to = sq + d;
          while (!(to & 0x88)) {
            const tp = b[to];
            if (tp) {
              if ((tp & 8) === them) out[n++] = sq | (to << 7);
              break;
            }
            if (!capturesOnly) out[n++] = sq | (to << 7);
            to += d;
          }
        }
      }
    }
    return n;
  }

  // Rok (klasik ve Chess960): şah g/c dosyasına, kale f/d dosyasına gider.
  // Şahla kale arasındaki ve gidecekleri karelerdeki tüm kareler (kendileri hariç) boş olmalı,
  // şahın geçtiği kareler (başlangıç ve varış dahil) saldırı altında olmamalı.
  genCastles(out, n, sq, us) {
    const b = this.b;
    const hr = us === WHITE ? 0x70 : 0x00;
    if (sq !== hr + this.kf) return n;
    const them = us ^ 8;
    const wings = us === WHITE ? [[CR_WK, this.kr, 6, 5], [CR_WQ, this.qr, 2, 3]] : [[CR_BK, this.kr, 6, 5], [CR_BQ, this.qr, 2, 3]];
    for (const [right, rf, kt, rt] of wings) {
      if (!(this.castle & right)) continue;
      const rsq = hr + rf;
      if (b[rsq] !== (us | ROOK)) continue;
      const lo = Math.min(this.kf, rf, kt, rt), hi = Math.max(this.kf, rf, kt, rt);
      let clear = true;
      for (let f = lo; f <= hi; f++) {
        const s2 = hr + f;
        if (s2 !== sq && s2 !== rsq && b[s2]) { clear = false; break; }
      }
      if (!clear) continue;
      // saldırı kontrolü: şah ve kale tahtadan kaldırılmış gibi
      const kp = b[sq], rp = b[rsq];
      b[sq] = 0; b[rsq] = 0;
      let safe = true;
      const k0 = Math.min(this.kf, kt), k1 = Math.max(this.kf, kt);
      for (let f = k0; f <= k1; f++) {
        if (this.attacked(hr + f, them)) { safe = false; break; }
      }
      b[sq] = kp; b[rsq] = rp;
      if (safe) out[n++] = sq | ((hr + kt) << 7) | (F_CASTLE << 14);
    }
    return n;
  }

  castleRookSquares(to) {
    const hr = to & 0x70;
    return (to & 7) === 6 ? [hr + this.kr, hr + 5] : [hr + this.qr, hr + 3];
  }

  make(m) {
    const from = m & 127, to = (m >> 7) & 127, flags = (m >> 14) & 7;
    const b = this.b;
    const pc = b[from];
    const castling = (flags & F_CASTLE) !== 0;
    const cap = castling ? 0 : b[to];
    this.stack.push(cap, this.castle, this.ep, this.h1, this.h2, this.kings[0], this.kings[1]);
    this.hist1.push(this.h1); this.hist2.push(this.h2);
    let h1 = this.h1 ^ ZC1[this.castle] ^ ZS1;
    let h2 = this.h2 ^ ZC2[this.castle] ^ ZS2;
    if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
    this.ep = -1;
    const white = (pc & 8) === 0;
    if (castling) {
      const [rf, rt] = this.castleRookSquares(to);
      const rook = b[rf];
      h1 ^= ZP1[pc][from] ^ ZP1[rook][rf] ^ ZP1[pc][to] ^ ZP1[rook][rt];
      h2 ^= ZP2[pc][from] ^ ZP2[rook][rf] ^ ZP2[pc][to] ^ ZP2[rook][rt];
      b[from] = 0; b[rf] = 0;
      b[to] = pc; b[rt] = rook;
      this.kings[white ? 0 : 1] = to;
      this.castle &= white ? ~(CR_WK | CR_WQ) : ~(CR_BK | CR_BQ);
      if (this.variant === V_ATOMIC) this.boom.push(null);
    } else {
      h1 ^= ZP1[pc][from]; h2 ^= ZP2[pc][from];
      if (cap) { h1 ^= ZP1[cap][to]; h2 ^= ZP2[cap][to]; }
      let epCap = false;
      if (flags & F_EP) {
        const csq = to + (pc & 8 ? -16 : 16);
        const cp = b[csq];
        h1 ^= ZP1[cp][csq]; h2 ^= ZP2[cp][csq];
        b[csq] = 0;
        epCap = true;
      }
      let placed = pc;
      if (flags & F_PROMO) placed = (pc & 8) | (((m >> 17) & 7) || QUEEN);
      b[to] = placed; b[from] = 0;
      if ((pc & 7) === PAWN && Math.abs(to - from) === 32) {
        const esq = (from + to) >> 1;
        const theirPawn = (pc & 8 ^ 8) | PAWN;
        if ((!((to - 1) & 0x88) && b[to - 1] === theirPawn) || (!((to + 1) & 0x88) && b[to + 1] === theirPawn)) {
          this.ep = esq;
          h1 ^= ZE1[esq & 7]; h2 ^= ZE2[esq & 7];
        }
      }
      h1 ^= ZP1[placed][to]; h2 ^= ZP2[placed][to];
      if ((pc & 7) === KING) {
        this.kings[white ? 0 : 1] = to;
        this.castle &= white ? ~(CR_WK | CR_WQ) : ~(CR_BK | CR_BQ);
      }
      // Atomik: taş alınca alan taş, alınan taş ve çevredeki piyon dışı taşlar patlar
      if (this.variant === V_ATOMIC) {
        if (cap || epCap) {
          const gone = [to, placed];
          b[to] = 0;
          h1 ^= ZP1[placed][to]; h2 ^= ZP2[placed][to];
          if ((placed & 7) === KING) this.kings[white ? 0 : 1] = -1;
          for (let i = 0; i < 8; i++) {
            const s2 = to + AROUND[i];
            if (s2 & 0x88) continue;
            const q = b[s2];
            if (!q || (q & 7) === PAWN) continue;
            gone.push(s2, q);
            b[s2] = 0;
            h1 ^= ZP1[q][s2]; h2 ^= ZP2[q][s2];
            if ((q & 7) === KING) this.kings[q & 8 ? 1 : 0] = -1;
          }
          this.boom.push(gone);
          for (let i = 0; i < gone.length; i += 2) this.clearRightsAt(gone[i]);
        } else {
          this.boom.push(null);
        }
      }
      this.clearRightsAt(from);
      this.clearRightsAt(to);
    }
    h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
    this.side ^= 8;
    this.h1 = h1; this.h2 = h2;
  }

  clearRightsAt(sq) {
    if (sq === 0x70 + this.kr) this.castle &= ~CR_WK;
    else if (sq === 0x70 + this.qr) this.castle &= ~CR_WQ;
    else if (sq === this.kr) this.castle &= ~CR_BK;
    else if (sq === this.qr) this.castle &= ~CR_BQ;
    if (sq === 0x70 + this.kf) this.castle &= ~(CR_WK | CR_WQ);
    else if (sq === this.kf) this.castle &= ~(CR_BK | CR_BQ);
  }

  unmake(m) {
    const from = m & 127, to = (m >> 7) & 127, flags = (m >> 14) & 7;
    const b = this.b;
    if (this.variant === V_ATOMIC) {
      const gone = this.boom.pop();
      if (gone) for (let i = 0; i < gone.length; i += 2) b[gone[i]] = gone[i + 1];
    }
    this.kings[1] = this.stack.pop();
    this.kings[0] = this.stack.pop();
    this.h2 = this.stack.pop();
    this.h1 = this.stack.pop();
    this.ep = this.stack.pop();
    this.castle = this.stack.pop();
    const cap = this.stack.pop();
    this.hist1.pop(); this.hist2.pop();
    this.side ^= 8;
    if (flags & F_CASTLE) {
      const [rf, rt] = this.castleRookSquares(to);
      const king = b[to], rook = b[rt];
      b[to] = 0; b[rt] = 0;
      b[from] = king; b[rf] = rook;
      return;
    }
    let pc = b[to];
    if (flags & F_PROMO) pc = (pc & 8) | PAWN;
    b[from] = pc; b[to] = cap;
    if (flags & F_EP) b[to + (pc & 8 ? -16 : 16)] = (pc & 8 ^ 8) | PAWN;
  }

  makeNull() {
    this.stack.push(this.ep, this.h1, this.h2);
    this.hist1.push(this.h1); this.hist2.push(this.h2);
    this.side ^= 8;
    this.h1 ^= ZS1; this.h2 ^= ZS2;
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep & 7]; this.h2 ^= ZE2[this.ep & 7]; this.ep = -1; }
  }

  unmakeNull() {
    this.h2 = this.stack.pop();
    this.h1 = this.stack.pop();
    this.ep = this.stack.pop();
    this.hist1.pop(); this.hist2.pop();
    this.side ^= 8;
  }

  legalMoves() {
    const buf = new Int32Array(256);
    const n = this.genMoves(buf);
    const res = [];
    for (let i = 0; i < n; i++) {
      const m = buf[i];
      this.make(m);
      if (!this.illegalAfter()) res.push(m);
      this.unmake(m);
    }
    return res;
  }

  isRepetition() {
    // Arama içinde tek tekrar beraberlik sayılır
    const h1 = this.h1, h2 = this.h2;
    const len = this.hist1.length;
    for (let i = len - 2; i >= 0; i -= 2) {
      if (this.hist1[i] === h1 && this.hist2[i] === h2) return true;
    }
    return false;
  }

  evaluate() {
    const b = this.b;
    let mgW = 0, mgB = 0, egW = 0, egB = 0, phase = 0;
    let wBishops = 0, bBishops = 0;
    const wPawnFiles = new Int8Array(8), bPawnFiles = new Int8Array(8);
    const wPawnMaxRank = new Int8Array(8).fill(-1); // en ileri beyaz piyon (küçük satır)
    const bPawnMaxRank = new Int8Array(8).fill(-1);
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = b[sq];
      if (!pc) continue;
      const t = pc & 7;
      phase += PHASE_W[t];
      if (pc & 8) {
        mgB += MG[1][t][sq]; egB += EG[1][t][sq];
        if (t === BISHOP) bBishops++;
        if (t === PAWN) bPawnFiles[sq & 7]++;
      } else {
        mgW += MG[0][t][sq]; egW += EG[0][t][sq];
        if (t === BISHOP) wBishops++;
        if (t === PAWN) wPawnFiles[sq & 7]++;
      }
    }
    let extra = 0;
    if (wBishops >= 2) extra += 30;
    if (bBishops >= 2) extra -= 30;
    // Piyon yapısı ve geçer piyonlar
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = b[sq];
      if ((pc & 7) !== PAWN) continue;
      const f = sq & 7, r = sq >> 4;
      if (pc & 8) {
        const isolated = (f === 0 || !bPawnFiles[f - 1]) && (f === 7 || !bPawnFiles[f + 1]);
        if (isolated) extra += 12;
        // geçer piyon: önünde (daha büyük satır) ve yan sütunlarda beyaz piyon yok
        let passed = true;
        for (let rr = r + 1; rr < 8 && passed; rr++) {
          for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) {
            if (b[rr * 16 + ff] === (WHITE | PAWN)) { passed = false; break; }
          }
        }
        if (passed) extra -= [0, 5, 10, 18, 30, 50, 80, 0][r];
      } else {
        const isolated = (f === 0 || !wPawnFiles[f - 1]) && (f === 7 || !wPawnFiles[f + 1]);
        if (isolated) extra -= 12;
        let passed = true;
        for (let rr = r - 1; rr >= 0 && passed; rr--) {
          for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) {
            if (b[rr * 16 + ff] === (BLACK | PAWN)) { passed = false; break; }
          }
        }
        if (passed) extra += [0, 80, 50, 30, 18, 10, 5, 0][r];
      }
    }
    for (let f = 0; f < 8; f++) {
      if (wPawnFiles[f] > 1) extra -= 14 * (wPawnFiles[f] - 1);
      if (bPawnFiles[f] > 1) extra += 14 * (bPawnFiles[f] - 1);
    }
    void wPawnMaxRank; void bPawnMaxRank;
    if (this.aggr && this.aggrSide >= 0) {
      const bot = this.aggrSide;
      const target = this.kings[(this.aggr > 0 ? bot ^ 8 : bot) ? 1 : 0];
      if (target >= 0) {
        let near = 0;
        for (let sq = 0; sq < 128; sq++) {
          if (sq & 0x88) { sq += 7; continue; }
          const pc = b[sq];
          if (!pc || (pc & 8) !== bot) continue;
          const t = pc & 7;
          if (t === PAWN || t === KING) continue;
          if (Math.max(Math.abs((sq >> 4) - (target >> 4)), Math.abs((sq & 7) - (target & 7))) <= 2) near++;
        }
        const bonus = Math.round(Math.abs(this.aggr) * near * 12);
        extra += bot === WHITE ? bonus : -bonus;
      }
    }
    if (this.variant === V_KOTH) {
      // Sunak Hâkimiyeti: şahı merkeze yaklaştırmak değerli
      const hillDist = (k) => (k < 0 ? 4 : Math.max(Math.abs((k >> 4) * 2 - 7), Math.abs((k & 7) * 2 - 7)) >> 1);
      extra += (3 - hillDist(this.kings[0])) * 45 - (3 - hillDist(this.kings[1])) * 45;
    }
    const ph = Math.min(24, phase);
    const mg = mgW - mgB, eg = egW - egB;
    const score = ((mg * ph + eg * (24 - ph)) / 24 | 0) + extra;
    return this.side === WHITE ? score + 10 : -score + 10; // +10 sıra avantajı
  }

  hasNonPawnMaterial(side) {
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = this.b[sq];
      if (pc && (pc & 8) === side) {
        const t = pc & 7;
        if (t !== PAWN && t !== KING) return true;
      }
    }
    return false;
  }
}

// -----------------------------------------------------------------------------
// Arama
// -----------------------------------------------------------------------------
const TT_BITS = 19;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const ttKey = new Int32Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);
const ttScore = new Int16Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE); // 1 exact, 2 lower, 3 upper

const VICTIM = [0, 100, 320, 330, 500, 900, 2000];

class Searcher {
  constructor(pos, timeMs, maxDepth) {
    this.pos = pos;
    this.deadline = Date.now() + timeMs;
    this.maxDepth = maxDepth;
    this.nodes = 0;
    this.stop = false;
    this.killers = Array.from({ length: 128 }, () => [0, 0]);
    this.history = new Int32Array(128 * 128);
    this.moveBufs = Array.from({ length: 128 }, () => new Int32Array(256));
    this.scoreBufs = Array.from({ length: 128 }, () => new Int32Array(256));
  }

  checkTime() {
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stop = true;
  }

  orderMoves(moves, scores, n, ply, ttm) {
    const b = this.pos.b;
    const k = this.killers[ply];
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const from = m & 127, to = (m >> 7) & 127;
      let s;
      if (m === ttm) s = 10000000;
      else if (b[to]) s = 1000000 + VICTIM[b[to] & 7] * 10 - (b[from] & 7);
      else if ((m >> 14) & F_EP) s = 1000000 + VICTIM[PAWN] * 10 - PAWN;
      else if ((m >> 14) & F_PROMO) s = ((m >> 17) & 7) === QUEEN ? 900000 : 100;
      else if (m === k[0]) s = 800000;
      else if (m === k[1]) s = 790000;
      else s = this.history[from * 128 + to];
      scores[i] = s;
    }
  }

  pickNext(moves, scores, n, i) {
    let best = i;
    for (let j = i + 1; j < n; j++) if (scores[j] > scores[best]) best = j;
    if (best !== i) {
      const tm = moves[i]; moves[i] = moves[best]; moves[best] = tm;
      const ts = scores[i]; scores[i] = scores[best]; scores[best] = ts;
    }
    return moves[i];
  }

  quiesce(alpha, beta, ply) {
    this.checkTime();
    if (this.stop) return 0;
    const pos = this.pos;
    if (pos.variant && pos.lost()) return -MATE + ply;
    const stand = pos.evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply >= 120) return stand;
    const moves = this.moveBufs[ply], scores = this.scoreBufs[ply];
    const n = pos.genMoves(moves, true);
    this.orderMoves(moves, scores, n, ply, 0);
    for (let i = 0; i < n; i++) {
      const m = this.pickNext(moves, scores, n, i);
      const to = (m >> 7) & 127;
      // delta budama
      if (pos.b[to] && stand + VICTIM[pos.b[to] & 7] + 200 < alpha && !(m >> 14 & 2)) continue;
      pos.make(m);
      if (pos.illegalAfter()) { pos.unmake(m); continue; }
      const sc = -this.quiesce(-beta, -alpha, ply + 1);
      pos.unmake(m);
      if (this.stop) return 0;
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  search(depth, alpha, beta, ply, allowNull) {
    const pos = this.pos;
    if (pos.variant && pos.lost()) return -MATE + ply;
    if (ply > 0 && pos.isRepetition()) return 0;
    const inCheck = pos.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    this.checkTime();
    if (this.stop) return 0;
    if (ply >= 120) return pos.evaluate();

    const isPV = beta - alpha > 1;
    const idx = pos.h1 & TT_MASK;
    let ttm = 0;
    if (ttKey[idx] === pos.h2) {
      ttm = ttMove[idx];
      if (!isPV && ttDepth[idx] >= depth && ply > 0) {
        let s = ttScore[idx];
        if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
        const f = ttFlag[idx];
        if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
      }
    }

    // Null-move budama
    if (allowNull && !isPV && !inCheck && depth >= 3 && pos.hasNonPawnMaterial(pos.side) && pos.evaluate() >= beta) {
      pos.makeNull();
      const sc = -this.search(depth - 3, -beta, -beta + 1, ply + 1, false);
      pos.unmakeNull();
      if (this.stop) return 0;
      if (sc >= beta) return beta;
    }

    const moves = this.moveBufs[ply], scores = this.scoreBufs[ply];
    const n = pos.genMoves(moves, false);
    this.orderMoves(moves, scores, n, ply, ttm);
    let legal = 0, bestScore = -INF, bestMove = 0;
    const origAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const m = this.pickNext(moves, scores, n, i);
      const isCap = pos.b[(m >> 7) & 127] !== 0 || ((m >> 14) & F_EP) !== 0;
      pos.make(m);
      if (pos.illegalAfter()) { pos.unmake(m); continue; }
      legal++;
      let sc;
      if (legal === 1) {
        sc = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        let red = 0;
        if (depth >= 3 && legal > 3 && !isCap && !inCheck && !(m >> 14) && !pos.inCheck()) {
          red = legal > 8 ? 2 : 1;
        }
        sc = -this.search(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (sc > alpha && red) sc = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (sc > alpha && sc < beta) sc = -this.search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake(m);
      if (this.stop) return 0;
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = m;
        if (sc > alpha) {
          alpha = sc;
          if (sc >= beta) {
            if (!isCap) {
              const k = this.killers[ply];
              if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
              this.history[(m & 127) * 128 + ((m >> 7) & 127)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return inCheck ? -MATE + ply : 0;

    let store = bestScore;
    if (store > MATE - 200) store += ply; else if (store < -MATE + 200) store -= ply;
    ttKey[idx] = pos.h2;
    ttMove[idx] = bestMove;
    ttScore[idx] = store;
    ttDepth[idx] = depth;
    ttFlag[idx] = bestScore >= beta ? 2 : bestScore > origAlpha ? 1 : 3;
    return bestScore;
  }

  // Kök: her hamlenin puanını döndürür (zayıf botlar için gürültü eklemeye uygun)
  rootScores(depth, rootMoves) {
    const pos = this.pos;
    const res = [];
    for (const m of rootMoves) {
      pos.make(m);
      const sc = -this.search(depth - 1, -INF, INF, 1, true);
      pos.unmake(m);
      if (this.stop) break;
      res.push({ m, sc });
    }
    return res;
  }

  iterate(rootMoves) {
    const pos = this.pos;
    let best = rootMoves[0], bestScore = 0, reached = 0;
    let order = rootMoves.slice();
    for (let depth = 1; depth <= this.maxDepth; depth++) {
      let alpha = -INF;
      let iterBest = 0, iterScore = -INF;
      const scored = [];
      for (let i = 0; i < order.length; i++) {
        const m = order[i];
        pos.make(m);
        let sc;
        if (i === 0) sc = -this.search(depth - 1, -INF, -alpha, 1, true);
        else {
          sc = -this.search(depth - 1, -alpha - 1, -alpha, 1, true);
          if (sc > alpha && !this.stop) sc = -this.search(depth - 1, -INF, -alpha, 1, true);
        }
        pos.unmake(m);
        if (this.stop) break;
        scored.push({ m, sc });
        if (sc > iterScore) { iterScore = sc; iterBest = m; }
        if (sc > alpha) alpha = sc;
      }
      if (this.stop && !iterBest) break;
      if (iterBest) { best = iterBest; bestScore = iterScore; reached = depth; }
      if (this.stop) break;
      scored.sort((a, b) => b.sc - a.sc);
      const rest = order.filter((m) => !scored.some((s) => s.m === m));
      order = scored.map((s) => s.m).concat(rest);
      if (Math.abs(bestScore) > MATE - 100) break;
      if (Date.now() > this.deadline - (this.deadline - Date.now()) * 0) {
        // süre doldu
      }
    }
    return { move: best, score: bestScore, depth: reached };
  }
}

// -----------------------------------------------------------------------------
// Botlar
// -----------------------------------------------------------------------------
export const BOT_LEVELS = {
  1: { depth: 1, time: 400, noise: 260, blunder: 0.25 },
  2: { depth: 2, time: 600, noise: 130, blunder: 0.1 },
  3: { depth: 3, time: 800, noise: 60, blunder: 0.03 },
  4: { depth: 4, time: 900, noise: 22, blunder: 0 },
  5: { depth: 64, time: 1600, noise: 0, blunder: 0 },
  6: { depth: 64, time: 3200, noise: 0, blunder: 0 }
};

/** Kitap hamlesi sağlam mı: mata ya da taş kaybına giren, kötü konumu daha da bozan hamle değil */
function soundMove(pos, rootMoves, move) {
  const searcher = new Searcher(pos, 1200, 3);
  let scored = [];
  for (let d = 1; d <= 3 && !searcher.stop; d++) {
    const s = searcher.rootScores(d, rootMoves);
    if (s.length === rootMoves.length) scored = s;
  }
  if (!scored.length) return false;
  const best = Math.max(...scored.map((s) => s.sc));
  const own = scored.find((s) => s.m === move).sc;
  return best - own <= (own < -100 ? 30 : 150);
}

function gaussian() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function decodeMove(m) {
  const from = m & 127, to = (m >> 7) & 127;
  const pt = promoOf(m);
  const castle = (m >> 14) & F_CASTLE ? ((to & 7) === 6 ? 'k' : 'q') : null;
  return { fromR: from >> 4, fromC: from & 7, toR: to >> 4, toC: to & 7, promotion: pt ? TYPE_NAMES[pt] : null, enPassant: Boolean((m >> 14) & F_EP), castle };
}

/**
 * En iyi hamleyi bulur.
 * @param {{cells:any[][], turn:'w'|'b', history?:string[][]}} req
 * @param {number|{depth:number,time:number,noise:number,blunder:number}} level
 */
export function findBestMove(req, level) {
  const cfg = typeof level === 'object' ? level : (BOT_LEVELS[level] || BOT_LEVELS[4]);
  const pos = Position.fromCells(req.cells, req.turn, req.ep, req);
  // oyun geçmişindeki pozisyonlar (tekrar tespiti için)
  if (Array.isArray(req.history)) {
    for (const h of req.history) {
      const hp = Position.fromCells(h.cells, h.turn, h.ep, req);
      pos.hist1.push(hp.h1); pos.hist2.push(hp.h2);
    }
  }
  let rootMoves = pos.legalMoves();
  // Bot kişiliği: açılış repertuvarı ve saldırganlık
  const style = req.style && typeof req.style === 'object' ? req.style : null;
  if (style && typeof style.aggression === 'number' && style.aggression) {
    pos.aggr = Math.max(-1, Math.min(1, style.aggression));
    pos.aggrSide = pos.side;
  }
  if (style && Array.isArray(style.book) && Array.isArray(req.uciHistory) && req.uciHistory.length < 16) {
    const played = req.uciHistory.join(' ');
    const options = [];
    for (const line of style.book) {
      const mv = String(line).trim().split(/\s+/);
      if (mv.length <= req.uciHistory.length) continue;
      if (mv.slice(0, req.uciHistory.length).join(' ') !== played) continue;
      options.push(mv[req.uciHistory.length]);
    }
    if (options.length) {
      const pick = options[Math.floor(Math.random() * options.length)];
      const hit = rootMoves.find((m) => {
        const d = decodeMove(m);
        const u = FILES[d.fromC] + (8 - d.fromR) + FILES[d.toC] + (8 - d.toR);
        return u === pick.slice(0, 4) && (!d.promotion || d.promotion === 'queen');
      });
      if (hit && (!style.careful || soundMove(pos, rootMoves, hit))) return { ...decodeMove(hit), score: 0, depth: 0, book: true };
    }
  }
  // Büyücü Düellosu: donmuş taşlar oynayamaz, kalkanlı taşlar alınamaz (yalnızca bu hamle için)
  const frozen = Array.isArray(req.frozen) ? req.frozen : [];
  const shielded = Array.isArray(req.shielded) ? req.shielded : [];
  if (frozen.length || shielded.length) {
    const limited = rootMoves.filter((m) => {
      const from = m & 127, to = (m >> 7) & 127;
      if (frozen.some((s) => s.r * 16 + s.c === from)) return false;
      if (shielded.some((s) => s.r * 16 + s.c === to)) return false;
      if (((m >> 14) & F_EP) && shielded.some((s) => s.r * 16 + s.c === ((from & 0x70) | (to & 7)))) return false;
      return true;
    });
    if (limited.length) rootMoves = limited;
  }
  if (rootMoves.length === 0) return null;
  if (rootMoves.length === 1) return { ...decodeMove(rootMoves[0]), score: 0, depth: 0 };

  if (cfg.blunder > 0 && Math.random() < cfg.blunder) {
    const m = rootMoves[Math.floor(Math.random() * rootMoves.length)];
    return { ...decodeMove(m), score: 0, depth: 0 };
  }

  const searcher = new Searcher(pos, cfg.time, cfg.depth);
  if (cfg.noise > 0) {
    // Sabit derinlikte her kök hamlesini puanla, gürültü ekle
    let scored = [];
    for (let d = 1; d <= cfg.depth; d++) {
      const s = searcher.rootScores(d, rootMoves);
      if (s.length === rootMoves.length) scored = s;
      if (searcher.stop) break;
    }
    if (!scored.length) scored = rootMoves.map((m) => ({ m, sc: 0 }));
    let best = null, bestVal = -Infinity;
    for (const s of scored) {
      // Matı kaçırmasın: mat puanlarında gürültü yok
      const noisy = Math.abs(s.sc) > MATE - 200 ? s.sc : s.sc + gaussian() * cfg.noise;
      if (noisy > bestVal) { bestVal = noisy; best = s; }
    }
    return { ...decodeMove(best.m), score: best.sc, depth: cfg.depth };
  }
  const res = searcher.iterate(rootMoves);
  return { ...decodeMove(res.move), score: res.score, depth: res.depth };
}

// -----------------------------------------------------------------------------
// Notasyon ve beraberlik yardımcıları (arayüz için)
// -----------------------------------------------------------------------------
function sqName(sq) { return FILES[sq & 7] + (8 - (sq >> 4)); }

function encode(pos, fromR, fromC, toR, toC, promo, castle) {
  const from = fromR * 16 + fromC, to = toR * 16 + toC;
  const want = promo ? TYPE_IDS[promo] || QUEEN : QUEEN;
  const list = pos.legalMoves().filter(
    (m) => (m & 127) === from && ((m >> 7) & 127) === to && (!((m >> 14) & F_PROMO) || promoOf(m) === want)
  );
  if (castle === true) return list.find((m) => (m >> 14) & F_CASTLE) || 0;
  if (castle === false) return list.find((m) => !((m >> 14) & F_CASTLE)) || 0;
  return list.find((m) => !((m >> 14) & F_CASTLE)) || list[0] || 0;
}

const PROMO_LETTER = { [QUEEN]: 'Q', [ROOK]: 'R', [BISHOP]: 'B', [KNIGHT]: 'N' };

/** Hamle yapılmadan önceki pozisyona göre SAN (Nf3, exd5, O-O, e8=Q+, Qh7#). */
export function moveToSAN(cells, turn, fromR, fromC, toR, toC, ep, promo, opts) {
  const pos = Position.fromCells(cells, turn, ep, opts);
  const m = encode(pos, fromR, fromC, toR, toC, promo, opts ? opts.castleMove : undefined);
  if (!m) return `${FILES[fromC]}${8 - fromR}-${FILES[toC]}${8 - toR}`;
  const from = m & 127, to = (m >> 7) & 127;
  const pc = pos.b[from], t = pc & 7;
  const cap = pos.b[to] !== 0 || ((m >> 14) & F_EP) !== 0;
  let san;
  if (m >> 14 & 1) {
    san = (to & 7) === 6 ? 'O-O' : 'O-O-O';
  } else if (t === PAWN) {
    san = (cap ? FILES[from & 7] + 'x' : '') + sqName(to) + ((m >> 14) & F_PROMO ? '=' + PROMO_LETTER[promoOf(m)] : '');
  } else {
    const others = pos.legalMoves().filter((o) => o !== m && ((o >> 7) & 127) === to && pos.b[o & 127] === pc && !((o >> 14) & F_CASTLE));
    let dis = '';
    if (others.length) {
      const sameFile = others.some((o) => ((o & 127) & 7) === (from & 7));
      const sameRank = others.some((o) => ((o & 127) >> 4) === (from >> 4));
      if (!sameFile) dis = FILES[from & 7];
      else if (!sameRank) dis = String(8 - (from >> 4));
      else dis = sqName(from);
    }
    san = SAN_LETTER[t] + dis + (cap ? 'x' : '') + sqName(to);
  }
  pos.make(m);
  if (pos.variant && pos.lost()) san += '#';
  else if (pos.inCheck()) san += pos.legalMoves().length === 0 ? '#' : '+';
  return san;
}

/** Açılış kitabı anahtarı: FEN'in taş dizilimi, sıra ve rok hakları (ör. "rnbqkbnr/... w KQkq"). */
export function fenKey(cells, turn, opts) {
  const LET = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  let s = '';
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const p = cells[r][c];
      if (!p) { e++; continue; }
      if (e) { s += e; e = 0; }
      s += p.color === 'w' ? LET[p.type].toUpperCase() : LET[p.type];
    }
    if (e) s += e;
    if (r < 7) s += '/';
  }
  const pos = Position.fromCells(cells, turn, null, opts);
  let cr = '';
  if (pos.castle & CR_WK) cr += 'K';
  if (pos.castle & CR_WQ) cr += 'Q';
  if (pos.castle & CR_BK) cr += 'k';
  if (pos.castle & CR_BQ) cr += 'q';
  return `${s} ${turn} ${cr || '-'}`;
}

/** Tam FEN. Chess960'ta rok hakları kale dosya harfleriyle (Shredder-FEN) yazılır. */
export function toFEN(cells, turn, ep, opts, halfmove = 0, fullmove = 1) {
  const key = fenKey(cells, turn, opts);
  const [placement, side] = key.split(' ');
  const pos = Position.fromCells(cells, turn, ep, opts);
  let cr = '';
  const shredder = opts && opts.variant === 'chess960';
  const F = 'abcdefgh';
  if (pos.castle & CR_WK) cr += shredder ? F[pos.kr].toUpperCase() : 'K';
  if (pos.castle & CR_WQ) cr += shredder ? F[pos.qr].toUpperCase() : 'Q';
  if (pos.castle & CR_BK) cr += shredder ? F[pos.kr] : 'k';
  if (pos.castle & CR_BQ) cr += shredder ? F[pos.qr] : 'q';
  const eps = ep && typeof ep.r === 'number' ? F[ep.c] + (8 - ep.r) : '-';
  return `${placement} ${side} ${cr || '-'} ${eps} ${halfmove} ${fullmove}`;
}

/** Oynanamaz pozisyon nedenini (Türkçe) döndürür, sorun yoksa null. */
export function positionProblem(cells, turn) {
  let wk = 0, bk = 0, wp = 0, bp = 0, w = 0, b = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = cells[r] && cells[r][c];
      if (!p) continue;
      if (p.color === 'w') w++; else b++;
      if (p.type === 'king') { if (p.color === 'w') wk++; else bk++; }
      if (p.type === 'pawn') {
        if (r === 0 || r === 7) return 'Birinci veya sekizinci sırada piyon olamaz.';
        if (p.color === 'w') wp++; else bp++;
      }
    }
  }
  if (wk !== 1 || bk !== 1) return 'Her iki tarafın da tam olarak bir şahı olmalı.';
  if (wp > 8 || bp > 8 || w > 16 || b > 16) return 'Bir tarafta çok fazla taş var.';
  const pos = Position.fromCells(cells, turn, null);
  if (pos.inCheck(pos.side ^ 8)) return 'Sırası olmayan tarafın şahı tehdit altında; bu pozisyon oynanamaz.';
  return null;
}

/** Pozisyon anahtarı (üç kez tekrar için). */
export function positionKey(cells, turn, ep, opts) {
  return Position.fromCells(cells, turn, ep, opts).key();
}

/** Arayüz için: verilen pozisyondaki yasal hamleler [{fromR,fromC,toR,toC,promotion,enPassant}] */
export function legalMoveList(cells, turn, ep, opts) {
  const pos = Position.fromCells(cells, turn, ep, opts);
  if (pos.variant && pos.lost()) return [];
  return pos.legalMoves().map(decodeMove);
}

/**
 * Varyant kurallarıyla oyun durumu.
 * @returns {{moves:number, inCheck:boolean, over:boolean, winner:'w'|'b'|null, reason:string|null}}
 */
export function gameStatus(cells, turn, ep, opts) {
  const pos = Position.fromCells(cells, turn, ep, opts);
  const other = turn === 'w' ? 'b' : 'w';
  if (pos.variant === V_ATOMIC && pos.lost()) return { moves: 0, inCheck: false, over: true, winner: other, reason: 'explosion' };
  if (pos.variant === V_KOTH && pos.lost()) return { moves: 0, inCheck: false, over: true, winner: other, reason: 'hill' };
  const n = pos.legalMoves().length;
  const inCheck = pos.inCheck();
  if (n === 0) return { moves: 0, inCheck, over: true, winner: inCheck ? other : null, reason: inCheck ? 'checkmate' : 'stalemate' };
  return { moves: n, inCheck, over: false, winner: null, reason: null };
}

/** Atomik: (toR,toC) karesindeki bir alışta patlayacak kareler (alan taş dahil). */
export function atomicBlast(cells, toR, toC) {
  const out = [[toR, toC]];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const r = toR + dr, c = toC + dc;
      if (r < 0 || r > 7 || c < 0 || c > 7) continue;
      const p = cells[r][c];
      if (p && p.type !== 'pawn') out.push([r, c]);
    }
  }
  return out;
}

/** Chess960 başlangıç dizilimi (0..959). Dönen dizi a..h dosyaları için taş adları. */
export function chess960BackRank(n) {
  n = ((Math.floor(n) % 960) + 960) % 960;
  const row = new Array(8).fill(null);
  const free = () => row.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
  row[[1, 3, 5, 7][n % 4]] = 'bishop'; n = Math.floor(n / 4);
  row[[0, 2, 4, 6][n % 4]] = 'bishop'; n = Math.floor(n / 4);
  row[free()[n % 6]] = 'queen'; n = Math.floor(n / 6);
  const KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n];
  const f1 = free();
  row[f1[KN[0]]] = 'knight'; row[f1[KN[1]]] = 'knight';
  const f2 = free();
  row[f2[0]] = 'rook'; row[f2[1]] = 'king'; row[f2[2]] = 'rook';
  return row;
}

/** Mat için yetersiz malzeme. */
export function insufficientMaterial(cells) {
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = cells[r][c];
      if (p && p.type !== 'king') pieces.push({ ...p, sqColor: (r + c) % 2 });
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.some((p) => p.type === 'pawn' || p.type === 'rook' || p.type === 'queen')) return false;
  if (pieces.length === 1) return true; // tek fil veya at
  if (pieces.every((p) => p.type === 'bishop')) {
    return pieces.every((p) => p.sqColor === pieces[0].sqColor);
  }
  return false;
}

export { TYPE_NAMES };

// -----------------------------------------------------------------------------
// Analiz (maç sonu analizi ve değerlendirme çubuğu)
// -----------------------------------------------------------------------------
/**
 * Pozisyonu değerlendirir. Puan beyaz açısından santipiyon (mat: ±(10000 - hamle)).
 * @param {{cells:any[][], turn:'w'|'b', ep?:{r:number,c:number}|null, skip?:{fromR:number,fromC:number,toR:number,toC:number}[]}} req
 */
export function analyzePosition(req, timeMs = 300, maxDepth = 64) {
  const pos = Position.fromCells(req.cells, req.turn, req.ep, req);
  const sign = req.turn === 'b' ? -1 : 1;
  if (pos.variant && pos.lost()) return { score: -sign * 10000, mate: 0, best: null, bestSan: null, depth: 0, terminal: true };
  const moves = pos.legalMoves();
  if (moves.length === 0) {
    // mat ya da pat
    const mated = pos.inCheck();
    return { score: mated ? -sign * 10000 : 0, mate: mated ? 0 : null, best: null, bestSan: null, depth: 0, terminal: true };
  }
  // skip: bu hamleler dışındaki en iyi hamle aranır (başka iyi cevap olup olmadığını ölçmek için)
  const root = (req.skip || []).length ? moves.filter((m) => { const d = decodeMove(m); return !req.skip.some((s) => d.fromR === s.fromR && d.fromC === s.fromC && d.toR === s.toR && d.toC === s.toC); }) : moves;
  if (root.length === 0) return null;
  const searcher = new Searcher(pos, timeMs, maxDepth);
  const res = searcher.iterate(root);
  let score = res.score;
  let mate = null;
  if (Math.abs(score) > MATE - 200) {
    const plies = MATE - Math.abs(score);
    mate = Math.sign(score) * Math.ceil(plies / 2);
    score = Math.sign(score) * (10000 - plies);
  }
  const best = decodeMove(res.move);
  let bestSan = null;
  try {
    bestSan = moveToSAN(req.cells, req.turn, best.fromR, best.fromC, best.toR, best.toC, req.ep, best.promotion, { ...req, castleMove: Boolean(best.castle) });
  } catch (e) {}
  return { score: sign * score, mate: mate === null ? null : sign * mate, best, bestSan, depth: res.depth, terminal: false };
}
