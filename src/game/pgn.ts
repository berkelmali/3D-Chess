// FEN ve PGN içe aktarma: metni okuyup oyuna başlanabilecek son pozisyonu verir.
import { legalMoveList, moveToSAN, positionProblem } from './chessAI.js';

type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export interface PCell {
  type: PieceType;
  color: 'w' | 'b';
  hasMoved: boolean;
}
export interface ImportedPosition {
  cells: (PCell | null)[][];
  turn: 'w' | 'b';
  castling: string; // 'KQkq' biçimi
  ep: { r: number; c: number } | null;
  halfmove: number;
  fullmove: number;
  plies: number; // PGN'den oynanan yarım hamle sayısı
  sans: string[];
  source: 'fen' | 'pgn';
}

const PIECES: Record<string, PieceType> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function hasMovedFor(type: PieceType, color: 'w' | 'b', r: number, c: number, castling: string) {
  const home = color === 'w' ? 7 : 0;
  if (type === 'pawn') return r !== (color === 'w' ? 6 : 1);
  if (type === 'king') return !(r === home && c === 4 && (color === 'w' ? /[KQ]/ : /[kq]/).test(castling));
  if (type === 'rook') {
    const flag = c === 7 ? 'K' : c === 0 ? 'Q' : '';
    return !(r === home && flag && castling.includes(color === 'w' ? flag : flag.toLowerCase()));
  }
  return true;
}

export function parseFenStrict(fen: string): ImportedPosition | string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 2) return 'FEN eksik: en az taş dizilimi ve sıra (w/b) olmalı.';
  const [placement, turnRaw, castlingRaw = '-', epRaw = '-', hm = '0', fm = '1'] = parts;
  const rows = placement.split('/');
  if (rows.length !== 8) return 'FEN taş diziliminde 8 sıra olmalı.';
  if (turnRaw !== 'w' && turnRaw !== 'b') return 'FEN sırası "w" ya da "b" olmalı.';
  if (!/^(-|[KQkq]{1,4})$/.test(castlingRaw)) return 'Rok hakları KQkq biçiminde olmalı.';
  const castling = castlingRaw === '-' ? '' : castlingRaw;
  const cells: (PCell | null)[][] = [];
  for (let r = 0; r < 8; r++) {
    const out: (PCell | null)[] = [];
    for (const ch of rows[r]) {
      if (/[1-8]/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else if (PIECES[ch.toLowerCase()]) {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const type = PIECES[ch.toLowerCase()];
        out.push({ type, color, hasMoved: false });
      } else return `FEN'de tanınmayan karakter: "${ch}".`;
    }
    if (out.length !== 8) return `FEN'in ${r + 1}. sırasında 8 kare yok.`;
    cells.push(out);
  }
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = cells[r][c];
      if (p) p.hasMoved = hasMovedFor(p.type, p.color, r, c, castling);
    }
  // rok hakkı yazılıp şah ya da kale yerinde değilse hak düşer (hasMoved zaten doğru kurar)
  let ep: { r: number; c: number } | null = null;
  if (epRaw !== '-') {
    if (!/^[a-h][36]$/.test(epRaw)) return 'Geçerken alma karesi geçersiz.';
    ep = { r: 8 - Number(epRaw[1]), c: 'abcdefgh'.indexOf(epRaw[0]) };
  }
  const problem = positionProblem(cells, turnRaw);
  if (problem) return problem;
  if (legalMoveList(cells, turnRaw, ep).length === 0) return 'Bu pozisyonda oynanacak hamle yok (mat ya da pat).';
  return {
    cells,
    turn: turnRaw,
    castling,
    ep,
    halfmove: Math.max(0, parseInt(hm, 10) || 0),
    fullmove: Math.max(1, parseInt(fm, 10) || 1),
    plies: 0,
    sans: [],
    source: 'fen'
  };
}

const strip = (san: string) => san.replace(/[+#?!]+$/g, '').replace('=', '').replace(/0/g, 'O').replace(/^([NBRQK])x?/, '$1');

/** PGN metnini oynar; hatalı hamlede hangi hamle olduğunu söyler. */
export function parsePgn(text: string): ImportedPosition | string {
  const fenTag = /\[FEN\s+"([^"]+)"\]/i.exec(text);
  const variantTag = /\[Variant\s+"([^"]+)"\]/i.exec(text);
  if (variantTag && !/^(standard|from position)$/i.test(variantTag[1].trim())) return `Bu PGN "${variantTag[1]}" varyantında; yalnızca klasik satranç PGN'i yüklenebilir.`;
  let start: ImportedPosition | string = parseFenStrict(fenTag ? fenTag[1] : START_FEN);
  if (typeof start === 'string') return 'PGN içindeki FEN geçersiz: ' + start;
  let body = text.replace(/\[[^\]]*\]/g, ' ');
  body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  // varyasyonları (iç içe parantez) sil
  let prev = '';
  while (prev !== body) {
    prev = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  }
  const tokens = body
    .replace(/\$\d+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.(\.\.)?/, '').trim())
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) && !/^\d+\.*$/.test(t));
  if (!tokens.length) return 'PGN içinde hamle bulunamadı.';
  let { cells, turn, ep } = start;
  let halfmove = start.halfmove;
  let fullmove = start.fullmove;
  const sans: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const want = strip(tokens[i]);
    const legal = legalMoveList(cells, turn, ep);
    let hit: (typeof legal)[number] | null = null;
    for (const m of legal) {
      const san = moveToSAN(cells, turn, m.fromR, m.fromC, m.toR, m.toC, ep, m.promotion);
      if (strip(san) === want) {
        hit = m;
        sans.push(san);
        break;
      }
    }
    if (!hit) {
      const no = Math.floor(i / 2) + start.fullmove;
      return `PGN'deki ${no}. hamle oynanamadı: "${tokens[i]}".`;
    }
    const next = cells.map((row) => row.map((p) => (p ? { ...p } : null)));
    const p = next[hit.fromR][hit.fromC]!;
    const capture = Boolean(next[hit.toR][hit.toC]) || hit.enPassant;
    if (hit.enPassant) next[hit.fromR][hit.toC] = null;
    next[hit.fromR][hit.fromC] = null;
    next[hit.toR][hit.toC] = { type: (hit.promotion as PieceType) || p.type, color: p.color, hasMoved: true };
    if (hit.castle) {
      const rf = hit.castle === 'k' ? 7 : 0;
      const rt = hit.castle === 'k' ? 5 : 3;
      const rook = next[hit.fromR][rf]!;
      next[hit.fromR][rf] = null;
      next[hit.fromR][rt] = { ...rook, hasMoved: true };
    }
    ep = p.type === 'pawn' && Math.abs(hit.toR - hit.fromR) === 2 ? { r: (hit.fromR + hit.toR) / 2, c: hit.fromC } : null;
    halfmove = capture || p.type === 'pawn' ? 0 : halfmove + 1;
    if (turn === 'b') fullmove++;
    cells = next;
    turn = turn === 'w' ? 'b' : 'w';
  }
  if (legalMoveList(cells, turn, ep).length === 0) return 'PGN mat ya da patla bitiyor; devam edilecek hamle yok.';
  return { cells, turn, castling: '', ep, halfmove, fullmove, plies: sans.length, sans, source: 'pgn' };
}

/** Metin FEN mi PGN mi kendisi anlar. */
export function importPosition(text: string): ImportedPosition | string {
  const t = text.trim();
  if (!t) return 'Bir FEN ya da PGN yapıştır.';
  const looksFen = /^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s+[wb]\b/.test(t);
  return looksFen ? parseFenStrict(t) : parsePgn(t);
}
