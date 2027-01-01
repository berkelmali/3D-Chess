// Başarımlar: maç sonunda ve hamle sırasında kontrol edilir, profilde açılış zamanıyla saklanır.
import type { Profile } from './profile';
import { BOTS, STORY } from './data.ts';

export type Tier = 'bronz' | 'gumus' | 'altin' | 'efsane';

export type Achievement = {
  id: string;
  icon: string;
  name: string;
  desc: string;
  reward: number;
  /** Rozet kademesi: çerçeve rengi ve parıltı */
  tier: Tier;
};

export const TIER_INFO: Record<Tier, { label: string; ring: [string, string]; glow: string }> = {
  bronz: { label: 'Bronz', ring: ['#f0b27a', '#8a4b1e'], glow: 'rgba(205,127,50,0.45)' },
  gumus: { label: 'Gümüş', ring: ['#ffffff', '#8c96a3'], glow: 'rgba(200,210,225,0.45)' },
  altin: { label: 'Altın', ring: ['#fff3c4', '#b08a1c'], glow: 'rgba(212,175,55,0.55)' },
  efsane: { label: 'Efsane', ring: ['#e9b8ff', '#6a1fa8'], glow: 'rgba(170,90,255,0.6)' }
};

/** Profilde aynı anda sergilenebilecek rozet sayısı */
export const SHOWCASE_MAX = 3;

/** Sergileme listesini temizler: sadece açılmış ve var olan rozetler, en fazla SHOWCASE_MAX */
export function cleanShowcase(p: Pick<Profile, 'showcase' | 'achievements'>): string[] {
  const have = p.achievements || {};
  const out: string[] = [];
  for (const id of p.showcase || []) {
    if (out.length >= SHOWCASE_MAX) break;
    if (have[id] && !out.includes(id) && ACHIEVEMENTS.some((a) => a.id === id)) out.push(id);
  }
  return out;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', icon: '🗡️', name: 'İlk Zafer', desc: 'Bir bota ya da online rakibe karşı ilk maçını kazan.', reward: 25, tier: 'bronz' },
  { id: 'mate-10', icon: '♛', name: 'Mat Ustası', desc: '10 maçı şah matla kazan.', reward: 75, tier: 'altin' },
  { id: 'quick-mate', icon: '⚡', name: 'Yıldırım Büyücü', desc: '25 hamle dolmadan şah mat yap.', reward: 50, tier: 'gumus' },
  { id: 'en-passant', icon: '👻', name: 'Geçerken Selam', desc: 'Geçerken alma (en passant) ile bir piyon al.', reward: 30, tier: 'bronz' },
  { id: 'underpromote', icon: '🐴', name: 'Mütevazı Terfi', desc: 'Piyonunu vezir dışında bir taşa terfi ettir.', reward: 30, tier: 'bronz' },
  { id: 'queen-safe', icon: '👑', name: 'Kraliçeye Dokunulmaz', desc: 'Vezirini hiç kaybetmeden şah matla kazan.', reward: 40, tier: 'gumus' },
  { id: 'clock-win', icon: '⏳', name: 'Zamana Hükmet', desc: 'Satranç saatiyle oynanan bir maçı kazan.', reward: 40, tier: 'gumus' },
  { id: 'online-win', icon: '🌍', name: 'Uzak Diyar Zaferi', desc: 'Online bir maç kazan.', reward: 50, tier: 'gumus' },
  { id: 'beat-malakar', icon: '🔮', name: 'Başbüyücüyü Devir', desc: 'En güçlü botu, Malakar\'ı yen.', reward: 150, tier: 'efsane' },
  { id: 'all-bots', icon: '🏰', name: 'Katedral Fatihi', desc: 'Altı botun hepsini en az bir kez yen.', reward: 200, tier: 'efsane' },
  { id: 'story-all', icon: '📖', name: 'Dört Diyarın Ustası', desc: 'Hikâye modundaki dört diyarı da tamamla.', reward: 250, tier: 'efsane' },
  { id: 'rating-1200', icon: '🛡️', name: 'Şövalye Rütbesi', desc: 'Puanını 1200\'e çıkar.', reward: 60, tier: 'altin' },
  { id: 'rating-1600', icon: '🧙', name: 'Başbüyücü Rütbesi', desc: 'Puanını 1600\'e çıkar.', reward: 150, tier: 'efsane' },
  { id: 'games-50', icon: '🕯️', name: 'Katedral Müdavimi', desc: '50 maç oyna.', reward: 100, tier: 'altin' },
  { id: 'puzzle-first', icon: '🧩', name: 'İlk Bilmece', desc: 'Günün bulmacasını ilk kez çöz.', reward: 20, tier: 'bronz' },
  { id: 'puzzle-streak-7', icon: '🔥', name: 'Yedi Mühür', desc: 'Günün bulmacasını 7 gün art arda çöz.', reward: 80, tier: 'altin' },
  { id: 'duel-win', icon: '🪄', name: 'Büyü Ustası', desc: 'Büyücü Düellosu modunda bir botu yen.', reward: 50, tier: 'gumus' },
  { id: 'rush-10', icon: '⛓️', name: 'Zindan Fatihi', desc: 'Taktik Zindanı\'nda tek turda 10 bulmaca çöz.', reward: 60, tier: 'gumus' },
  { id: 'brilliant', icon: '💎', name: 'Parlak Zihin', desc: 'Bir maçta parlak (!!) bir taş fedası yap.', reward: 40, tier: 'gumus' },
  { id: 'variant-win', icon: '🌀', name: 'Kural Bükücü', desc: 'Chess960, Sunak Hâkimiyeti, Atomik ya da Savaş Sisi modunda bir botu yen.', reward: 40, tier: 'gumus' },
  { id: 'seal-run', icon: '🔏', name: 'Mühür Kırıcı', desc: 'Katedral Mührü seferini 6 zaferle bitir.', reward: 100, tier: 'altin' },
  { id: 'puzzle-50', icon: '📜', name: 'Bilmeceler Kitabı', desc: 'Toplam 50 bulmaca çöz.', reward: 60, tier: 'gumus' }
];

/** Bulmaca çözüldükten sonra (güncellenmiş profile göre) açılan başarımlar */
export function puzzleAchievements(p: Profile): string[] {
  const out: string[] = [];
  const pz = p.puzzles;
  if (!pz) return out;
  if (Object.values(pz.days || {}).some((v) => v === 'clean' || v === 'solved')) out.push('puzzle-first');
  if (pz.streak >= 7 || pz.best >= 7) out.push('puzzle-streak-7');
  if (pz.solved >= 50) out.push('puzzle-50');
  return out;
}

export type GameFacts = {
  outcome: 'win' | 'loss' | 'draw';
  reason: string;
  botId: string;
  ply: number;
  clock: boolean;
  /** Oyuncunun vezirini kaybedip kaybetmediği */
  lostQueen: boolean;
};

/** Hamle sırasında açılabilecek başarımlar (oyuncunun kendi hamlesi) */
export function moveAchievements(d: { enPassant?: boolean; promotion?: boolean; promotionType?: string | null }): string[] {
  const out: string[] = [];
  if (d.enPassant) out.push('en-passant');
  if (d.promotion && d.promotionType && d.promotionType !== 'queen') out.push('underpromote');
  return out;
}

/**
 * Maç sonu: güncellenmiş profile (bu maçın istatistikleri işlenmiş) ve maç bilgilerine göre
 * yeni açılan başarımları döner. Aynı ekranda 2 kişilik maçlar için çağrılmamalı.
 */
export function gameAchievements(p: Profile, f: GameFacts): string[] {
  const out: string[] = [];
  const win = f.outcome === 'win';
  const mate = win && f.reason === 'checkmate';
  if (win) out.push('first-win');
  if ((p.feats?.mates || 0) >= 10) out.push('mate-10');
  if (mate && f.ply <= 50) out.push('quick-mate');
  if (mate && !f.lostQueen) out.push('queen-safe');
  if (win && f.clock) out.push('clock-win');
  if (win && f.botId === 'online') out.push('online-win');
  if ((p.bots.malakar?.wins || 0) > 0) out.push('beat-malakar');
  if (BOTS.every((b) => (p.bots[b.id]?.wins || 0) > 0)) out.push('all-bots');
  if (STORY.every((r) => (p.story?.[r.themeId] || 0) >= r.opponents.length)) out.push('story-all');
  if (p.rating >= 1200) out.push('rating-1200');
  if (p.rating >= 1600) out.push('rating-1600');
  if (p.games >= 50) out.push('games-50');
  return out;
}

/** Profilde henüz açılmamış olanları süzer */
export function newOnes(p: Profile, ids: string[]): Achievement[] {
  const have = p.achievements || {};
  const seen = new Set<string>();
  return ids
    .filter((id) => !have[id] && !seen.has(id) && (seen.add(id), true))
    .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a): a is Achievement => Boolean(a));
}

/** Açılan başarımları profile yazar ve altın ödülünü ekler */
export function grant(p: Profile, list: Achievement[], now = Date.now()): Profile {
  if (!list.length) return p;
  const achievements = { ...(p.achievements || {}) };
  let gold = 0;
  for (const a of list) {
    if (achievements[a.id]) continue;
    achievements[a.id] = now;
    gold += a.reward;
  }
  return { ...p, achievements, gold: p.gold + gold };
}
