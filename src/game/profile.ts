// Oyuncu profili: altın, Elo puanı, istatistikler, skinler, ayarlar (bilgisayarda yerel saklanır)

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
  /** Tepkisel katedral: şahta kızıl meşaleler, oyun sonunda sis */
  atmosphere: boolean;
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
  /** Son değişiklik zamanı (ms). Bulut ile yerel kopya arasında yenisini seçmek için. */
  updatedAt: number;
};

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
      atmosphere: true
    },
    story: {},
    achievements: {},
    feats: { mates: 0 },
    showcase: [],
    updatedAt: 0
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
  settings.cinematic = settings.animSpeed === 'cinematic';
  return {
    ...base,
    ...parsed,
    settings,
    achievements: parsed.achievements && typeof parsed.achievements === 'object' ? parsed.achievements : {},
    feats: { mates: Number(parsed.feats?.mates) || 0 },
    showcase: Array.isArray(parsed.showcase) ? parsed.showcase.filter((x) => typeof x === 'string').slice(0, 3) : [],
    bots: parsed.bots || {},
    story: parsed.story && typeof parsed.story === 'object' ? parsed.story : {},
    ownedPieces: Array.isArray(parsed.ownedPieces) && parsed.ownedPieces.length ? parsed.ownedPieces : base.ownedPieces,
    ownedBoards: Array.isArray(parsed.ownedBoards) && parsed.ownedBoards.length ? parsed.ownedBoards : base.ownedBoards,
    updatedAt: Number(parsed.updatedAt) || 0
  } as Profile;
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
