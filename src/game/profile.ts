// Oyuncu profili: altın, Elo puanı, istatistikler, skinler, ayarlar (bilgisayarda yerel saklanır)

import { normalizeMasters } from './masters.ts';
import { mergeDailySeal, normalizeDailySeal, type DailySeal } from './seal.ts';
import { mergeCracks, normalizeCracks, type Crack } from './cracks.ts';
import { normalizeArchive, mergeArchives, type ArchivedGame } from './mirror.ts';
import { mergeVitrays, normalizeVitray, type VitrayMap } from './vitray.ts';

export type Settings = {
  sound: boolean;
  cinematic: boolean;
  volume: number;
  /** Tahta kenarında a–h / 1–8 koordinatları */
  coords: boolean;
  /** Bot ve aynı ekran maçları için süre kontrolü: 'none' | '1+0' | '3+2' | '10+0' */
  clock: string;
  /** Maç sırasında canlı değerlendirme çubuğu */
  evalBar: boolean;
  /** Hamle animasyonu: 'cinematic' | 'fast' | 'instant' */
  animSpeed: 'cinematic' | 'fast' | 'instant';
  /** Grafik kalitesi: 'high' | 'medium' | 'low' */
  gfx: 'high' | 'medium' | 'low';
  /** Akıcı görüntü: oyun yavaşlarsa 3D çözünürlük kendiliğinden iner */
  smooth: boolean;
  /** Tepkisel katedral: şahta kızıl meşaleler, oyun sonunda sis */
  atmosphere: boolean;
  /** Zafer töreni: maç kazanılınca kamera yeni vitraya uçar */
  vitrayScene: boolean;
  /** Müzik ve tema ambiyansı */
  music: boolean;
  /** Müzik ses düzeyi (0–1), efektlerden ayrı */
  musicVolume: number;
  /** Mekân: 'cathedral' | 'ice' (Buz Mabedi) | 'obsidian' (Obsidyen Mahzen) */
  venue: 'cathedral' | 'ice' | 'obsidian';
  /** 3D ses: stereo konum ve ortam sesleri */
  sound3d: boolean;
  /** Arayüz dili */
  lang: 'tr' | 'en';
};

export type Profile = {
  version: 1;
  name: string;
  gold: number;
  rating: number;
  peakRating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  bots: Record<string, { wins: number; losses: number; draws: number }>;
  ownedPieces: string[];
  ownedBoards: string[];
  equippedPieces: string;
  equippedBoards: string;
  settings: Settings;
  /** Hikâye modu: diyar id → kazanılan düello sayısı */
  story: Record<string, number>;
  /** Başarımlar: id → açıldığı zaman (ms) */
  achievements: Record<string, number>;
  /** Başarımlar için sayaçlar */
  feats: { mates: number };
  /** Profilde sergilenen rozetler (başarım id'leri, en fazla 3) */
  showcase: string[];
  /** Bulmacalar: günlük seri ve sayaçlar */
  puzzles: PuzzleStats;
  /** Katedral Mührü: en iyi sefer (zafer sayısı), biten sefer sayısı, kırılan mühür sayısı */
  seal?: { best: number; runs: number; done: number };
  /** Günün Seferi: son oynanan gün ve zafer sayısı */
  dailySeal: DailySeal | null;
  /** Zafer Vitrayları: pencere ("w0"…"w23") → maç, "new", "new1"… → yer bekleyenler */
  vitray: VitrayMap;
  /** Kırık Camlar: çözülecek ve onarılmış hatalar */
  cracks: Crack[];
  /** Maç arşivi: son klasik maçlar (Ayna Rakip bunlardan öğrenir) */
  archive: ArchivedGame[];
  /** Ölümsüz Maçlar: kazanılan emanet → zamanı */
  masters: Record<string, number>;
  /** Son değişiklik zamanı (ms). Bulut ile yerel kopya arasında yenisini seçmek için. */
  updatedAt: number;
};

export type PuzzleStats = {
  /** Art arda çözülen günlük bulmaca sayısı */
  streak: number;
  best: number;
  /** Son çözülen günlük bulmacanın günü (YYYY-AA-GG) */
  lastDaily: string;
  /** Toplam çözülen bulmaca (günlük + alıştırma) */
  solved: number;
  /** Günlük bulmaca geçmişi: gün → 'clean' (hatasız) | 'solved' (hatalı ama çözdü) | 'revealed' (çözüme baktı) */
  days: Record<string, 'clean' | 'solved' | 'revealed'>;
  /** Son alıştırma bulmacaları (tekrar gelmesin diye) */
  recent: string[];
  /** Taktik Zindanı: en yüksek skor ve oynanan tur */
  rushBest: number;
  rushRuns: number;
};

export function defaultPuzzleStats(): PuzzleStats {
  return { streak: 0, best: 0, lastDaily: '', solved: 0, days: {}, recent: [], rushBest: 0, rushRuns: 0 };
}

const GUEST_KEY = 'cathedral_mate_profile_v1';

/** Misafir profili ve her hesap için ayrı yerel kayıt anahtarı */
export function profileKey(uid?: string | null) {
  return uid ? `cathedral_mate_profile_u_${uid}` : GUEST_KEY;
}

export function defaultProfile(): Profile {
  return {
    version: 1,
    name: 'Oyuncu',
    gold: 150,
    rating: 800,
    peakRating: 800,
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bots: {},
    ownedPieces: ['klasik'],
    ownedBoards: ['klasik'],
    equippedPieces: 'klasik',
    equippedBoards: 'klasik',
    settings: {
      sound: true,
      cinematic: true,
      volume: 0.7,
      coords: true,
      clock: 'none',
      evalBar: false,
      animSpeed: 'cinematic',
      gfx: 'high',
      smooth: true,
      atmosphere: true,
      vitrayScene: true,
      music: true,
      musicVolume: 0.5,
      venue: 'cathedral',
      sound3d: true,
      lang: 'tr'
    },
    story: {},
    achievements: {},
    feats: { mates: 0 },
    showcase: [],
    puzzles: defaultPuzzleStats(),
    vitray: {},
    cracks: [],
    archive: [],
    masters: {},
    dailySeal: null,
    updatedAt: 0
  };
}

function normalizePuzzles(p: Partial<PuzzleStats> | undefined): PuzzleStats {
  const d = defaultPuzzleStats();
  if (!p || typeof p !== 'object') return d;
  const days: PuzzleStats['days'] = {};
  if (p.days && typeof p.days === 'object') {
    // en fazla son 120 gün saklanır
    const keys = Object.keys(p.days).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-120);
    for (const k of keys) {
      const v = (p.days as Record<string, string>)[k];
      if (v === 'clean' || v === 'solved' || v === 'revealed') days[k] = v;
    }
  }
  return {
    streak: Math.max(0, Number(p.streak) || 0),
    best: Math.max(0, Number(p.best) || 0),
    lastDaily: typeof p.lastDaily === 'string' ? p.lastDaily : '',
    solved: Math.max(0, Number(p.solved) || 0),
    days,
    recent: Array.isArray(p.recent) ? p.recent.filter((x) => typeof x === 'string').slice(-40) : [],
    rushBest: Math.max(0, Number(p.rushBest) || 0),
    rushRuns: Math.max(0, Number(p.rushRuns) || 0)
  };
}

/** Buluttan ya da diskten gelen eksik/eski bir profili tamamlar */
export function normalizeProfile(parsed: Partial<Profile> | null | undefined): Profile {
  const base = defaultProfile();
  if (!parsed || typeof parsed !== 'object') return base;
  const ps: Partial<Settings> = parsed.settings || {};
  const settings: Settings = { ...base.settings, ...ps };
  // Eski profiller: animasyon hızı yoksa sinematik ayarından türet
  if (!ps.animSpeed) settings.animSpeed = ps.cinematic === false ? 'fast' : 'cinematic';
  if (!['cinematic', 'fast', 'instant'].includes(settings.animSpeed)) settings.animSpeed = 'cinematic';
  if (!['high', 'medium', 'low'].includes(settings.gfx)) settings.gfx = 'high';
  if (typeof settings.smooth !== 'boolean') settings.smooth = true;
  settings.cinematic = settings.animSpeed === 'cinematic';
  if (typeof settings.music !== 'boolean') settings.music = true;
  if (!['cathedral', 'ice', 'obsidian'].includes(settings.venue)) settings.venue = 'cathedral';
  if (settings.lang !== 'en') settings.lang = 'tr';
  if (typeof settings.sound3d !== 'boolean') settings.sound3d = true;
  if (typeof settings.musicVolume !== 'number' || !(settings.musicVolume >= 0 && settings.musicVolume <= 1)) settings.musicVolume = 0.5;
  return {
    ...base,
    ...parsed,
    settings,
    achievements: parsed.achievements && typeof parsed.achievements === 'object' ? parsed.achievements : {},
    feats: { mates: Number(parsed.feats?.mates) || 0 },
    puzzles: normalizePuzzles(parsed.puzzles),
    vitray: normalizeVitray(parsed.vitray),
    cracks: normalizeCracks(parsed.cracks),
    archive: normalizeArchive(parsed.archive),
    masters: normalizeMasters(parsed.masters),
    dailySeal: normalizeDailySeal(parsed.dailySeal),
    showcase: Array.isArray(parsed.showcase) ? parsed.showcase.filter((x) => typeof x === 'string').slice(0, 3) : [],
    bots: parsed.bots || {},
    story: parsed.story && typeof parsed.story === 'object' ? parsed.story : {},
    ownedPieces: Array.isArray(parsed.ownedPieces) && parsed.ownedPieces.length ? parsed.ownedPieces : base.ownedPieces,
    ownedBoards: Array.isArray(parsed.ownedBoards) && parsed.ownedBoards.length ? parsed.ownedBoards : base.ownedBoards,
    updatedAt: Number(parsed.updatedAt) || 0
  } as Profile;
}

/**
 * Bu cihazın kaydı ile buluttaki kayıttan hangisinin geçerli olduğunu seçer.
 * fresh: bu cihaz bulutu henüz hiç okumadı, yerel kayıt boş başladı; saati yeni olsa da bulut kazanır.
 * seen: bu cihazın bulutla en son eşitlediği updatedAt. Bulut değişmediyse yerel kayıt, yerel değişmediyse bulut
 * olduğu gibi geçerlidir; yalnızca ikisi de değiştiyse birleştirilir (yoksa silinenler geri gelirdi).
 */
export function resolveProfiles(local: Profile, cloud: Profile | null, o: { fresh?: boolean; seen?: number | null } = {}): { profile: Profile; cloudWon: boolean } {
  if (!cloud) return { profile: local, cloudWon: false };
  if (!o.fresh) {
    if (cloud.updatedAt === o.seen) return { profile: local, cloudWon: false };
    if (local.updatedAt === o.seen || local.updatedAt === cloud.updatedAt) return { profile: cloud, cloudWon: true };
  }
  const cloudWon = Boolean(o.fresh) || cloud.updatedAt >= local.updatedAt;
  const [win, other] = cloudWon ? [cloud, local] : [local, cloud];
  return { profile: mergeProfiles(win, other), cloudWon };
}

/** Altın, puan ve ayarlar geçerli kayıttan gelir; iki cihazda ayrı ayrı kazanılıp biriken şeyler birleşir */
function mergeProfiles(win: Profile, other: Profile): Profile {
  const story = { ...other.story };
  for (const k of Object.keys(win.story)) story[k] = Math.max(story[k] || 0, win.story[k]);
  return {
    ...win,
    ownedPieces: [...new Set([...win.ownedPieces, ...other.ownedPieces])],
    ownedBoards: [...new Set([...win.ownedBoards, ...other.ownedBoards])],
    achievements: { ...other.achievements, ...win.achievements },
    story,
    vitray: mergeVitrays(win.vitray, other.vitray),
    cracks: mergeCracks(win.cracks, other.cracks),
    archive: mergeArchives(win.archive, other.archive),
    masters: { ...other.masters, ...win.masters },
    dailySeal: mergeDailySeal(win.dailySeal, other.dailySeal),
    // İçerik değişti: öteki cihaz bunu kendi yazdığı kayıt sanmasın
    updatedAt: Math.max(win.updatedAt, other.updatedAt) + 1
  };
}

const freshKey = (uid: string) => `cm_cloud_fresh_${uid}`;
/** Hesap bu cihazda ilk kez açıldı ve bulut henüz okunamadı mı (uygulama kapanıp açılsa da hatırlanır) */
export function isCloudUnread(uid: string) {
  try {
    return localStorage.getItem(freshKey(uid)) === '1';
  } catch (e) {
    return false;
  }
}
export function setCloudUnread(uid: string, v: boolean) {
  try {
    if (v) localStorage.setItem(freshKey(uid), '1');
    else localStorage.removeItem(freshKey(uid));
  } catch (e) {}
}

const seenKey = (uid: string) => `cm_cloud_seen_${uid}`;
/** Bu cihazın bulutla en son eşitlediği kaydın updatedAt değeri */
export function getCloudSeen(uid: string): number | null {
  try {
    return Number(localStorage.getItem(seenKey(uid))) || null;
  } catch (e) {
    return null;
  }
}
export function setCloudSeen(uid: string, updatedAt: number) {
  try {
    localStorage.setItem(seenKey(uid), String(updatedAt));
  } catch (e) {}
}

export function hasLocalProfile(key = GUEST_KEY) {
  try {
    return localStorage.getItem(key) != null;
  } catch (e) {
    return false;
  }
}

export function loadProfile(key = GUEST_KEY): Profile {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultProfile();
    return normalizeProfile(JSON.parse(raw));
  } catch (e) {
    return defaultProfile();
  }
}

export function saveProfile(p: Profile, key = GUEST_KEY) {
  try {
    localStorage.setItem(key, JSON.stringify(p));
  } catch (e) {}
}

/** Standart Elo güncellemesi. score: 1 galibiyet, 0.5 beraberlik, 0 mağlubiyet */
export function eloDelta(player: number, opponent: number, score: number, games: number) {
  const k = games < 20 ? 40 : 24;
  const expected = 1 / (1 + Math.pow(10, (opponent - player) / 400));
  return Math.round(k * (score - expected));
}
