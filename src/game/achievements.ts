// Başarımlar: maç sonunda ve hamle sırasında kontrol edilir, profilde açılış zamanıyla saklanır.
import type { Profile } from './profile';
import { BOTS, STORY } from './data';

export type Achievement = {
  id: string;
  icon: string;
  name: string;
  desc: string;
  reward: number;
};

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', icon: '🗡️', name: 'İlk Zafer', desc: 'Bir bota ya da online rakibe karşı ilk maçını kazan.', reward: 25 },
  { id: 'mate-10', icon: '♛', name: 'Mat Ustası', desc: '10 maçı şah matla kazan.', reward: 75 },
  { id: 'quick-mate', icon: '⚡', name: 'Yıldırım Büyücü', desc: '25 hamle dolmadan şah mat yap.', reward: 50 },
  { id: 'en-passant', icon: '👻', name: 'Geçerken Selam', desc: 'Geçerken alma (en passant) ile bir piyon al.', reward: 30 },
  { id: 'underpromote', icon: '🐴', name: 'Mütevazı Terfi', desc: 'Piyonunu vezir dışında bir taşa terfi ettir.', reward: 30 },
  { id: 'queen-safe', icon: '👑', name: 'Kraliçeye Dokunulmaz', desc: 'Vezirini hiç kaybetmeden şah matla kazan.', reward: 40 },
  { id: 'clock-win', icon: '⏳', name: 'Zamana Hükmet', desc: 'Satranç saatiyle oynanan bir maçı kazan.', reward: 40 },
  { id: 'online-win', icon: '🌍', name: 'Uzak Diyar Zaferi', desc: 'Online bir maç kazan.', reward: 50 },
  { id: 'beat-malakar', icon: '🔮', name: 'Başbüyücüyü Devir', desc: 'En güçlü botu, Malakar\'ı yen.', reward: 150 },
  { id: 'all-bots', icon: '🏰', name: 'Katedral Fatihi', desc: 'Altı botun hepsini en az bir kez yen.', reward: 200 },
  { id: 'story-all', icon: '📖', name: 'Dört Diyarın Ustası', desc: 'Hikâye modundaki dört diyarı da tamamla.', reward: 250 },
  { id: 'rating-1200', icon: '🛡️', name: 'Şövalye Rütbesi', desc: 'Puanını 1200\'e çıkar.', reward: 60 },
  { id: 'rating-1600', icon: '🧙', name: 'Başbüyücü Rütbesi', desc: 'Puanını 1600\'e çıkar.', reward: 150 },
  { id: 'games-50', icon: '🕯️', name: 'Katedral Müdavimi', desc: '50 maç oyna.', reward: 100 }
];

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
