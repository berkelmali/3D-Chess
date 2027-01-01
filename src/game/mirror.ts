// Ayna Rakip: oyuncunun kendi maçlarından açılışlarını, tarzını ve gücünü alan bot.
import { BOTS, type Bot } from './data.ts';
import type { VitrayMap } from './vitray.ts';

/** Bitmiş bir klasik maç. m: UCI hamleleri, c: oyuncunun rengi, t: bittiği zaman (ms) */
export type ArchivedGame = { m: string; c: 'w' | 'b'; t: number };

export const ARCHIVE_MAX = 40;
/** Aynanın açılması için gereken maç sayısı */
export const MIRROR_MIN = 5;
/** Açılış repertuvarına alınan yarım hamle sayısı (motor da ilk 16'da kitaba bakar) */
const BOOK_PLIES = 16;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function normalizeArchive(raw: unknown): ArchivedGame[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.values(raw as Record<string, Partial<ArchivedGame> | null>)
    .filter((g): g is ArchivedGame => {
      if (!g || typeof g.m !== 'string' || (g.c !== 'w' && g.c !== 'b')) return false;
      const list = g.m.split(' ');
      return list.length <= 600 && list.every((u) => UCI.test(u));
    })
    .map((g) => ({ m: g.m, c: g.c, t: Number(g.t) || 0 }))
    .sort((a, b) => b.t - a.t)
    .slice(0, ARCHIVE_MAX);
}

/** İki listeyi birleştirir; aynı maç bir kez, en yeniler başta */
export function mergeArchives(a: ArchivedGame[], b: ArchivedGame[]): ArchivedGame[] {
  return normalizeArchive([...a, ...b.filter((g) => !a.some((x) => x.t === g.t && x.m === g.m))]);
}

/** Aynanın öğrendiği maçlar: arşiv ve (arşivden önce kazanılmış) vitraylar */
export function mirrorGames(p: { archive: ArchivedGame[]; vitray: VitrayMap }): ArchivedGame[] {
  return mergeArchives(p.archive, Object.values(p.vitray).map(({ m, c, t }) => ({ m, c, t })));
}

/** Tarz için gereken en az hamle sayısı (açılıştan sonra) */
const LEAN_MIN = 30;
/** Oyuncunun taşları rakip şaha mı kendi şahına mı yakın oynadı: ortalama uzaklık farkı; az hamlede null */
export function lean(games: ArchivedGame[]): number | null {
  let sum = 0, n = 0;
  for (const g of games) {
    const king = { w: 'e1', b: 'e8' };
    g.m.split(' ').forEach((u, i) => {
      const side = i % 2 ? 'b' : 'w';
      const from = u.slice(0, 2), to = u.slice(2, 4);
      if (from === king[side]) king[side] = to;
      else if (side === g.c && i >= 10) {
        sum += dist(to, king[side]) - dist(to, king[side === 'w' ? 'b' : 'w']);
        n++;
      }
    });
  }
  return n >= LEAN_MIN ? sum / n : null;
}
const dist = (a: string, b: string) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a.charCodeAt(1) - b.charCodeAt(1)));

/**
 * Saldırganlık (-1 … +1). Oyunun motoruyla oynanan maçlarda savunmacı bot -1,6, dengeli -1,4, saldırgan -1,1
 * ortalama verdi; ünlü saldırı maçlarının çoğu +1 dolayında.
 */
export function aggressionOf(games: ArchivedGame[]): number {
  const v = lean(games);
  return v === null ? 0 : Math.round(Math.max(-1, Math.min(1, (v + 1.4) / 2)) * 100) / 100;
}

/** En sık görülen değer */
function favorite(list: string[]): string | null {
  const count: Record<string, number> = {};
  for (const x of list) count[x] = (count[x] || 0) + 1;
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || null;
}
/** İlk hamlenin yazılışı: "e2e4" -> "e4", "g1f3" -> "Nf3" */
const firstSan = (u: string) => (/[18]/.test(u[1]) ? 'N' : '') + u.slice(2, 4);

/** Oyuncunun açılış alışkanlıkları: beyazla ilk hamlesi, siyahla en sık karşılaştığı hamleye cevabı */
export function habits(games: ArchivedGame[]): { white: string | null; against: string | null; reply: string | null } {
  const open = games.map((g) => ({ c: g.c, u: g.m.split(' ') })).filter((g) => g.u.length > 1);
  const black = open.filter((g) => g.c === 'b');
  const white = favorite(open.filter((g) => g.c === 'w').map((g) => g.u[0]));
  const against = favorite(black.map((g) => g.u[0]));
  const reply = against && favorite(black.filter((g) => g.u[0] === against).map((g) => g.u[1]));
  return { white: white && firstSan(white), against: against && firstSan(against), reply: reply && firstSan(reply) };
}

/** Aynanın botu. color: botun bu maçta oynayacağı renk; yalnızca oyuncunun o renkle oynadığı maçlar kitap olur */
export function mirrorBot(p: { archive: ArchivedGame[]; vitray: VitrayMap; rating: number }, color?: 'w' | 'b'): Bot {
  const games = mirrorGames(p);
  // Puana en yakın bot: gücü ve ödülü ondan gelir
  const twin = BOTS.reduce((a, b) => (Math.abs(b.elo - p.rating) < Math.abs(a.elo - p.rating) ? b : a));
  const aggression = aggressionOf(games);
  const h = habits(games);
  const label = [
    aggression > 0.25 ? 'Saldırgan' : aggression < -0.25 ? 'Savunmacı' : 'Dengeli',
    h.white && `Beyazla ${h.white}`,
    h.reply && `${h.against} hamlesine ${h.reply}`
  ];
  return {
    id: 'mirror',
    level: twin.level,
    name: 'Yansıman',
    title: 'Ayna Rakip',
    elo: twin.elo,
    avatar: '🪞',
    color: '#9fd8e8',
    reward: twin.reward,
    quote: 'Seni senden iyi kim tanır?',
    description: 'Son maçlarındaki açılışları ve tarzını kullanır. Gücü, puanına en yakın botunki kadardır.',
    style: {
      label: label.filter(Boolean).join(' • '),
      aggression,
      // Oyuncunun kaybettiği maçlardaki tuzaklara yeniden düşmesin
      careful: true,
      book: games.filter((g) => g.c === color).map((g) => g.m.split(' ').slice(0, BOOK_PLIES).join(' '))
    }
  };
}
