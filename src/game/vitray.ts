// Zafer Vitrayları: kazanılan maçın hamlelerinden vitray deseni üretir ve canvas'a çizer.
// Desen yalnızca hamlelerden türer: aynı maç her bilgisayarda aynı vitrayı verir.
import { legalMoveList, gameStatus } from './chessAI.js';

export type VitrayEntry = {
  /** Hamleler, UCI biçiminde boşlukla ayrılmış ("e2e4 e7e5 …") */
  m: string;
  /** Oyuncunun (kazananın) rengi */
  c: 'w' | 'b';
  /** Rakibin adı */
  o: string;
  /** Rakibin puanı (online maçta 0) */
  e: number;
  /** Bitiş nedeni (checkmate, resign, timeout …) */
  r: string;
  /** Maçın bittiği zaman (ms) */
  t: number;
};
export type VitrayMap = Record<string, VitrayEntry>;

export const VITRAY_SLOTS = 24;
/** Gül pencere: kendiliğinden dolmaz, oyuncu buraya en değerli maçını taşır */
export const ROSE_SLOT = 23;
/** Bütün pencereler doluyken gelen, yer bekleyen ilk vitray; arkasındakiler "new1", "new2"… sırasında bekler */
export const PENDING_KEY = 'new';
export const isPending = (key: string) => /^new\d*$/.test(key);
const queueKey = (i: number) => (i ? PENDING_KEY + i : PENDING_KEY);
/** Yer bekleyen vitraylar, geliş sırasıyla */
export const pendingVitrays = (map: VitrayMap) =>
  Object.keys(map)
    .filter(isPending)
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
    .map((k) => map[k]);
const MAX_PLIES = 600;

export const slotKey = (i: number) => `w${i}`;

type Pt = [number, number];
type Cell = { type: string; color: 'w' | 'b'; hasMoved: boolean } | null;
type Move = { fromR: number; fromC: number; toR: number; toC: number; type: string; color: 'w' | 'b'; cap: boolean; check: boolean };
/** prev: son hamleden önceki konum */
export type VitrayGame = { prev: { cells: Cell[][]; turn: 'w' | 'b'; ep: { r: number; c: number } | null }; moves: Move[]; king: { r: number; c: number }; winner: 'w' | 'b'; mate: boolean; piece: string };
export type Pane = { poly: Pt[]; color: string; glow: number; lead: number };
export type VitrayDesign = { w: number; h: number; unit: number; panes: Pane[]; medal: { at: Pt; r: number; piece: string } };

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const PROMO: Record<string, string> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

/** Buluttan ya da diskten gelen kaydı süzer; bozuk olanlar atılır */
export function normalizeVitray(raw: unknown): VitrayMap {
  const out: VitrayMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of [...Array.from({ length: VITRAY_SLOTS }, (_, i) => slotKey(i)), ...Object.keys(raw).filter(isPending)]) {
    const v = (raw as Record<string, Partial<VitrayEntry> | undefined>)[key];
    if (!v || typeof v !== 'object' || typeof v.m !== 'string' || (v.c !== 'w' && v.c !== 'b')) continue;
    const list = v.m.split(' ');
    if (list.length > MAX_PLIES || !list.every((u) => UCI.test(u))) continue;
    out[key] = { m: v.m, c: v.c, o: String(v.o ?? '').slice(0, 24), e: Number(v.e) || 0, r: String(v.r ?? '').slice(0, 24), t: Number(v.t) || 0 };
  }
  return out;
}

/** Yeni vitrayı ilk boş pencereye koyar; yer yoksa sıraya alır */
export function addVitray(map: VitrayMap, entry: VitrayEntry): { map: VitrayMap; key: string } {
  for (let i = 0; i < ROSE_SLOT; i++) if (!map[slotKey(i)]) return { map: { ...map, [slotKey(i)]: entry }, key: slotKey(i) };
  return { map: withQueue(map, [...pendingVitrays(map), entry]), key: PENDING_KEY };
}

function withQueue(map: VitrayMap, queue: VitrayEntry[]): VitrayMap {
  const next = Object.fromEntries(Object.entries(map).filter(([k]) => !isPending(k)));
  queue.forEach((e, i) => (next[queueKey(i)] = e));
  return next;
}

/** İki cihazın vitraylarını birleştirir: win'in yerleşimi korunur, yalnızca other'da olanlar eklenir */
export function mergeVitrays(win: VitrayMap, other: VitrayMap): VitrayMap {
  const id = (e: VitrayEntry) => `${e.t}|${e.m}`;
  const have = new Set(Object.values(win).map(id));
  let next = { ...win };
  const rest: VitrayEntry[] = [];
  for (const [key, e] of Object.entries(other)) {
    if (have.has(id(e))) continue;
    if (!isPending(key) && !next[key]) next[key] = e;
    else rest.push(e);
  }
  for (const e of rest.sort((a, b) => a.t - b.t)) next = addVitray(next, e).map;
  return next;
}

/** Bir vitrayı başka pencereye taşır. Hedef doluysa yer değiştirirler; bekleyen vitray hedeftekinin yerine geçer, sıradaki öne gelir. */
export function moveVitray(map: VitrayMap, from: string, to: string): VitrayMap {
  if (from === to || !map[from] || isPending(to)) return map;
  const next = { ...map, [to]: map[from] };
  if (from === PENDING_KEY) return withQueue(next, pendingVitrays(map).slice(1));
  if (map[to]) next[from] = map[to];
  else delete next[from];
  return next;
}

/** Motorun maç geçmişinden UCI dizisi */
export function historyToUci(positions: { move: unknown }[]): string {
  const P: Record<string, string> = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };
  const sq = (r: number, c: number) => 'abcdefgh'[c] + (8 - r);
  return positions
    .map((p) => {
      const m = p.move as { fromR: number; fromC: number; toR: number; toC: number; promotion?: string | null };
      return sq(m.fromR, m.fromC) + sq(m.toR, m.toC) + (m.promotion ? P[m.promotion] || '' : '');
    })
    .join(' ');
}

/** "e7e8q" -> tahta kareleri ve terfi taşı */
export function parseUci(u: string) {
  return { fromR: 8 - Number(u[1]), fromC: 'abcdefgh'.indexOf(u[0]), toR: 8 - Number(u[3]), toC: 'abcdefgh'.indexOf(u[2]), promotion: u[4] ? PROMO[u[4]] : null };
}

/** Hamleleri kurallara göre oynatır; kurala uymayan kayıt için null döner */
export function replayGame(entry: Pick<VitrayEntry, 'm' | 'c'>): VitrayGame | null {
  let cells: Cell[][] = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => {
      const color = r < 2 ? 'b' : 'w';
      const type = r === 0 || r === 7 ? BACK[c] : r === 1 || r === 6 ? 'pawn' : null;
      return type ? { type, color, hasMoved: false } : null;
    })
  );
  let turn: 'w' | 'b' = 'w';
  let ep: { r: number; c: number } | null = null;
  let prev: VitrayGame['prev'] = { cells, turn, ep };
  const moves: Move[] = [];
  for (const u of entry.m.split(' ')) {
    const want = parseUci(u);
    const mv: ReturnType<typeof legalMoveList>[number] | undefined = legalMoveList(cells, turn, ep, undefined).find(
      (m) => m.fromR === want.fromR && m.fromC === want.fromC && m.toR === want.toR && m.toC === want.toC && (m.promotion || null) === want.promotion
    );
    if (!mv) return null;
    prev = { cells, turn, ep };
    const p: NonNullable<Cell> = cells[mv.fromR][mv.fromC]!;
    const cap = Boolean(cells[mv.toR][mv.toC]) || mv.enPassant;
    const next = cells.map((row) => row.slice());
    if (mv.enPassant) next[mv.fromR][mv.toC] = null;
    next[mv.fromR][mv.fromC] = null;
    next[mv.toR][mv.toC] = { type: mv.promotion || p.type, color: p.color, hasMoved: true };
    if (mv.castle) {
      const [a, b] = mv.castle === 'k' ? [7, 5] : [0, 3];
      next[mv.fromR][b] = { ...next[mv.fromR][a]!, hasMoved: true };
      next[mv.fromR][a] = null;
    }
    ep = p.type === 'pawn' && Math.abs(mv.toR - mv.fromR) === 2 ? { r: (mv.toR + mv.fromR) / 2, c: mv.fromC } : null;
    cells = next;
    const color = turn;
    turn = turn === 'w' ? 'b' : 'w';
    moves.push({ fromR: mv.fromR, fromC: mv.fromC, toR: mv.toR, toC: mv.toC, type: next[mv.toR][mv.toC]!.type, color, cap, check: gameStatus(cells, turn, ep, undefined).inCheck });
  }
  const loser = entry.c === 'w' ? 'b' : 'w';
  let king = { r: 0, c: 4 };
  cells.forEach((row, r) => row.forEach((p, c) => { if (p && p.type === 'king' && p.color === loser) king = { r, c }; }));
  const last = [...moves].reverse().find((m) => m.color === entry.c);
  const end = gameStatus(cells, turn, ep, undefined);
  return { prev, moves, king, winner: entry.c, mate: end.over && end.winner === entry.c, piece: last ? last.type : 'king' };
}

// ---------------------------------------------------------------------------
// Geometri (dışbükey çokgenler)
// ---------------------------------------------------------------------------
const side = (a: Pt, b: Pt, p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function cut(P: Pt[], a: Pt, b: Pt, keep: 1 | -1): Pt[] {
  const o: Pt[] = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    const x = side(a, b, p) * keep, y = side(a, b, q) * keep;
    if (x >= 0) o.push(p);
    if (x * y < 0) {
      const t = x / (x - y);
      o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return o;
}
export function polyArea(P: Pt[]) {
  return Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
}
function center(P: Pt[]): Pt {
  const s = P.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
  return [s[0] / P.length, s[1] / P.length];
}
function inset(P: Pt[], d: number): Pt[] {
  let o = P;
  const c = center(P);
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) return;
    const s = side(a, b, c) > 0 ? 1 : -1;
    const n: Pt = [(-(b[1] - a[1]) / L) * s * d, ((b[0] - a[0]) / L) * s * d];
    o = cut(o, [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], s);
  });
  return o;
}
function contains(P: Pt[], p: Pt) {
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    const z = side(P[i], P[(i + 1) % P.length], p);
    if (Math.abs(z) < 1e-9) continue;
    if (!s) s = Math.sign(z);
    else if (Math.sign(z) !== s) return false;
  }
  return true;
}
/** Doğru parçası çokgenin içinden geçiyor mu */
function crosses(P: Pt[], a: Pt, b: Pt) {
  for (let k = 1; k < 24; k++) if (contains(P, [a[0] + ((b[0] - a[0]) * k) / 24, a[1] + ((b[1] - a[1]) * k) / 24])) return true;
  return false;
}
/** Çevre üzerinde t (0–1) noktası */
function along(P: Pt[], t: number): Pt {
  const L = P.map((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  let d = t * L.reduce((a, b) => a + b, 0);
  for (let i = 0; i < P.length; i++) {
    if (d <= L[i] && L[i] > 0) {
      const q = P[(i + 1) % P.length], k = d / L[i];
      return [P[i][0] + (q[0] - P[i][0]) * k, P[i][1] + (q[1] - P[i][1]) * k];
    }
    d -= L[i];
  }
  return P[0];
}
function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Desen
// ---------------------------------------------------------------------------
const WHITE_GLASS = ['#f2b632', '#f7d774', '#e8892b', '#fbe9b0', '#d9a020'];
const BLACK_GLASS = ['#1d4fb8', '#2b7bd6', '#3a2f9e', '#0f7f9c', '#5a3cb4'];
const CLASH_GLASS = ['#b3182e', '#d8323c', '#157a4e', '#8c1240'];

/** Kenar camı: her yarım hamle bir cam (şah altın, taş alma kırmızı) */
function plyColor(g: VitrayGame, i: number) {
  const m = g.moves[i];
  if (g.mate && i === g.moves.length - 1) return '#fff3c4';
  if (m.check) return '#f7c93b';
  if (m.cap) return '#c01f33';
  return m.color === 'w' ? '#d8c48a' : '#27519a';
}
function seedOf(g: VitrayGame) {
  return g.moves.reduce((s, m) => (Math.imul(s, 31) + m.fromR * 512 + m.fromC * 64 + m.toR * 8 + m.toC) | 0, 7);
}
/** Karelerdeki etkinlik: kim daha çok oynadı, nerede taş alındı */
function heatOf(g: VitrayGame) {
  const heat = Array.from({ length: 64 }, () => ({ w: 0, b: 0, x: 0 }));
  for (const m of g.moves) {
    heat[m.fromR * 8 + m.fromC][m.color]++;
    const to = heat[m.toR * 8 + m.toC];
    to[m.color]++;
    if (m.cap) to.x += 1.5;
  }
  return heat;
}
type SquareAt = (r: number, c: number) => Pt;
function glassColor(at: Pt, heat: ReturnType<typeof heatOf>, sq: SquareAt, spread: number, R: () => number) {
  let w = 0.01, b = 0.01, x = 0;
  for (let i = 0; i < 64; i++) {
    const q = heat[i];
    if (!q.w && !q.b) continue;
    const z = sq(i >> 3, i & 7);
    const d = Math.exp(-((z[0] - at[0]) ** 2 + (z[1] - at[1]) ** 2) / spread);
    w += q.w * d;
    b += q.b * d;
    x += q.x * d;
  }
  const pal = x > (w + b) * 0.42 ? CLASH_GLASS : w > b ? WHITE_GLASS : BLACK_GLASS;
  return pal[Math.floor(R() * pal.length)];
}
function ringPane(c: Pt, a0: number, a1: number, r0: number, r1: number): Pt[] {
  const st = 5, P: Pt[] = [];
  for (let k = 0; k <= st; k++) { const a = a0 + ((a1 - a0) * k) / st; P.push([c[0] + Math.sin(a) * r1, c[1] + Math.cos(a) * r1]); }
  for (let k = st; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / st; P.push([c[0] + Math.sin(a) * r0, c[1] + Math.cos(a) * r0]); }
  return P;
}

function lancet(g: VitrayGame, hull: Pt[], w: number, h: number): VitrayDesign {
  const N = g.moves.length, R = seeded(seedOf(g)), u = Math.min(w, h);
  const panes: Pane[] = [];
  const edge = inset(hull, u * 0.02), inner = inset(hull, u * 0.115);
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, o: Pt[] = [], n: Pt[] = [];
    for (let k = 0; k <= 5; k++) { const t = a + ((b - a) * k) / 5; o.push(along(edge, t)); n.unshift(along(inner, t)); }
    panes.push({ poly: o.concat(n), color: plyColor(g, i), glow: 0.24, lead: u * 0.012 });
  }
  // İç alan: önemli hamlelerin yolları camı böler (kazananın tarafı altta)
  const xs = inner.map((p) => p[0]), ys = inner.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sq: SquareAt = (r, c) => {
    const f = g.winner === 'w' ? [c, 7 - r] : [7 - c, r];
    return [x0 + ((f[0] + 0.5) / 8) * (x1 - x0), y0 + ((f[1] + 0.5) / 8) * (y1 - y0) * 0.94];
  };
  const keys = g.moves
    .map((m, i) => ({ m, s: (g.mate && i === N - 1 ? 9 : 0) + (m.check ? 3 : 0) + (m.cap ? 2 : 0) + Math.hypot(m.toR - m.fromR, m.toC - m.fromC) / 4 + i / N }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 22);
  const min = u * u * 0.0025;
  let cells: Pt[][] = [inner];
  for (const { m } of keys) {
    const a = sq(m.fromR, m.fromC), b = sq(m.toR, m.toC), next: Pt[][] = [];
    for (const P of cells) {
      const l = crosses(P, a, b) ? cut(P, a, b, 1) : [], r = l.length ? cut(P, a, b, -1) : [];
      if (l.length > 2 && r.length > 2 && polyArea(l) > min && polyArea(r) > min) next.push(l, r);
      else next.push(P);
    }
    cells = next;
  }
  const heat = heatOf(g);
  cells.sort((a, b) => center(a)[1] - center(b)[1]);
  for (const P of cells) panes.push({ poly: P, color: glassColor(center(P), heat, sq, u * u * 0.02, R), glow: 0.3, lead: u * 0.017 });
  // Madalyon: son sözü söyleyen taş, devrilen şahın karesinde
  const r = u * 0.17, room = inset(hull, u * 0.115 + r * 1.32);
  let at = sq(g.king.r, g.king.c);
  const rc = center(room);
  for (let k = 0; k < 90 && !contains(room, at); k++) at = [at[0] + (rc[0] - at[0]) * 0.05, at[1] + (rc[1] - at[1]) * 0.05];
  for (let i = 0; i < 16; i++) panes.push({ poly: ringPane(at, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2, r, r * 1.3), color: i % 2 ? '#fff0b8' : '#d3222f', glow: 0.24, lead: u * 0.012 });
  return { w, h, unit: u, panes, medal: { at, r, piece: g.piece } };
}

/** Gül pencere: dış halka maçın hamleleri, içteki 12'li yapraklar tahtanın bölgeleri */
function rose(g: VitrayGame, w: number, h: number): VitrayDesign {
  const N = g.moves.length, R = seeded(seedOf(g)), u = Math.min(w, h), rad = u / 2, c: Pt = [w / 2, h / 2], T = Math.PI * 2;
  const panes: Pane[] = [];
  for (let i = 0; i < N; i++) panes.push({ poly: ringPane(c, (i / N) * T, ((i + 1) / N) * T, rad * 0.86, rad * 0.985), color: plyColor(g, i), glow: 0.24, lead: u * 0.005 });
  const heat = heatOf(g);
  const sq: SquareAt = (r, f) => {
    const s = g.winner === 'w' ? [f, 7 - r] : [7 - f, r];
    return [c[0] + ((s[0] - 3.5) / 4) * rad * 0.8, c[1] + ((s[1] - 3.5) / 4) * rad * 0.8];
  };
  for (const [r0, r1, n] of [[0.62, 0.86, 24], [0.42, 0.62, 12], [0.2, 0.42, 12]] as const)
    for (let i = 0; i < n; i++) {
      const poly = ringPane(c, (i / n) * T, ((i + 1) / n) * T, rad * r0, rad * r1);
      panes.push({ poly, color: glassColor(center(poly), heat, sq, u * u * 0.012, R), glow: 0.3, lead: u * 0.007 });
    }
  return { w, h, unit: u, panes, medal: { at: c, r: rad * 0.2, piece: g.piece } };
}

/** Pencerenin dış çizgisi (metre, sol alt köşe 0,0) içine maçın desenini kurar */
export function designVitray(g: VitrayGame, hull: Pt[], isRose = false): VitrayDesign {
  const w = Math.max(...hull.map((p) => p[0])), h = Math.max(...hull.map((p) => p[1]));
  return isRose ? rose(g, w, h) : lancet(g, hull, w, h);
}

/** 3D model olmadan (galeri küçük resmi, PNG) kullanılan sivri kemerli pencere */
export const LANCET_HULL: Pt[] = (() => {
  const w = 1.44, spring = 1.22, P: Pt[] = [[0, 0], [w, 0]];
  for (let i = 0; i <= 14; i++) { const a = ((i / 14) * Math.PI) / 3; P.push([w * Math.cos(a), spring + w * Math.sin(a)]); }
  for (let i = 13; i >= 0; i--) { const a = ((i / 14) * Math.PI) / 3; P.push([w - w * Math.cos(a), spring + w * Math.sin(a)]); }
  return P;
})();
export const ROSE_HULL: Pt[] = Array.from({ length: 64 }, (_, i) => [1 + Math.sin((i / 64) * Math.PI * 2), 1 + Math.cos((i / 64) * Math.PI * 2)] as Pt);

// ---------------------------------------------------------------------------
// Çizim
// ---------------------------------------------------------------------------
const LEAD = '#08080a';
const GLYPH: Record<string, string> = { pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛', king: '♚' };

/** Deseni çizer. progress < 1 iken camlar hamle sırasıyla dolar (zafer töreni). */
export function paintVitray(ctx: CanvasRenderingContext2D, d: VitrayDesign, scale: number, progress = 1) {
  const S = scale, R = seeded(d.panes.length * 7919);
  const trace = (P: Pt[]) => {
    ctx.beginPath();
    P.forEach((p, i) => (i ? ctx.lineTo(p[0] * S, (d.h - p[1]) * S) : ctx.moveTo(p[0] * S, (d.h - p[1]) * S)));
    ctx.closePath();
  };
  const lit = progress >= 1 ? d.panes.length : Math.floor(progress * (d.panes.length + 1));
  ctx.lineJoin = 'round';
  d.panes.forEach((pane, i) => {
    const a = R() * Math.PI * 2;
    trace(pane.poly);
    if (i < lit) {
      const c = center(pane.poly), cx = c[0] * S, cy = (d.h - c[1]) * S, r = Math.sqrt(polyArea(pane.poly)) * S * 0.9;
      ctx.fillStyle = pane.color;
      ctx.fill();
      const g = ctx.createRadialGradient(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3, 0, cx, cy, r * 1.5);
      g.addColorStop(0, `rgba(255,255,255,${pane.glow})`);
      g.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = g;
    } else ctx.fillStyle = '#121722';
    ctx.fill();
    ctx.strokeStyle = LEAD;
    ctx.lineWidth = pane.lead * S;
    ctx.stroke();
  });
  const { at, r, piece } = d.medal, x = at[0] * S, y = (d.h - at[1]) * S;
  ctx.beginPath();
  ctx.arc(x, y, r * S, 0, Math.PI * 2);
  const done = progress >= 1;
  if (done) {
    const g = ctx.createRadialGradient(x, y - r * S * 0.3, 0, x, y, r * S);
    g.addColorStop(0, '#2f56b4');
    g.addColorStop(1, '#0f2358');
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#121722';
  ctx.fill();
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = r * S * 0.12;
  ctx.stroke();
  if (!done) return;
  ctx.font = `${r * S * 1.6}px "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = r * S * 0.08;
  // U+FE0E: taşın emoji yerine düz sembol olarak çizilmesi için
  const glyph = (GLYPH[piece] || GLYPH.king) + '\uFE0E';
  ctx.strokeText(glyph, x, y);
  ctx.fillStyle = '#ffe9a6';
  ctx.fillText(glyph, x, y);
}

/** Paylaşılabilir vitray kartı (900×1350 PNG) */
export function drawVitrayCard(canvas: HTMLCanvasElement, entry: VitrayEntry, text: { title: string; sub: string; sign: string }, isRose = false) {
  const g = replayGame(entry);
  const ctx = canvas.getContext('2d');
  if (!g || !ctx) return false;
  const W = (canvas.width = 900), H = (canvas.height = 1350);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#14161f');
  bg.addColorStop(1, '#07080c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const d = designVitray(g, isRose ? ROSE_HULL : LANCET_HULL, isRose);
  const S = Math.min(760 / d.w, 1080 / d.h);
  ctx.save();
  ctx.translate((W - d.w * S) / 2, 50 + (1080 - d.h * S) / 2);
  paintVitray(ctx, d, S);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f5d76e';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(text.title, W / 2, 1208, W - 80);
  ctx.fillStyle = '#cfd3dc';
  ctx.font = '26px "Segoe UI", sans-serif';
  ctx.fillText(text.sub, W / 2, 1254, W - 80);
  ctx.fillStyle = '#d4af37';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText(text.sign, W / 2, 1306, W - 80);
  return true;
}
