// Oyun içeriği: botlar, skinler, ödüller

export type Bot = {
  id: string;
  level: number;
  name: string;
  title: string;
  elo: number;
  avatar: string;
  color: string;
  reward: number;
  quote: string;
  description: string;
  /** Oyun tarzı: açılış repertuvarı (başlangıçtan UCI hamle dizileri) ve saldırganlık (-1 savunmacı … +1 saldırgan) */
  style?: { label: string; aggression: number; book: string[]; /** Kitap hamlesi oynanmadan önce hesapla denetlenir */ careful?: boolean };
};

export const BOTS: Bot[] = [
  {
    id: 'mira',
    level: 1,
    name: 'Mira',
    title: 'Çırak Büyücü',
    elo: 400,
    avatar: '🪄',
    color: '#7bd389',
    reward: 15,
    quote: 'Taşlar ne tarafa gidiyordu?',
    description: 'Kurallara yeni alışıyor. Sık sık taş hediye eder.',
    style: { label: 'Meraklı: piyonlarla merkez', aggression: 0, book: ['e2e4 e7e5', 'd2d4 d7d5', 'e2e4 e7e5 d2d4', 'g1f3 d7d5'] }
  },
  {
    id: 'kaan',
    level: 2,
    name: 'Kaan',
    title: 'Kasaba Büyücüsü',
    elo: 800,
    avatar: '🧙',
    color: '#5bc0eb',
    reward: 30,
    quote: 'Bir iki numaram var.',
    description: 'Basit tuzakları görür ama dikkatsizdir.',
    style: {
      label: 'Saldırgan: Şah Gambiti, Kızarmış Ciğer',
      aggression: 0.7,
      book: ['e2e4 e7e5 f2f4', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5', 'd2d4 e7e5', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'c2c4 e7e5', 'g1f3 d7d5']
    }
  },
  {
    id: 'arda',
    level: 3,
    name: 'Arda',
    title: 'Kale Şövalyesi',
    elo: 1200,
    avatar: '🛡️',
    color: '#f4d35e',
    reward: 55,
    quote: 'Savunma en iyi saldırıdır.',
    description: 'Sağlam oynar, açıkta kalan taşı affetmez.',
    style: {
      label: 'Savunmacı: Caro-Kann, Vezir Gambiti Reddi',
      aggression: -0.6,
      book: ['e2e4 c7c6 d2d4 d7d5', 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6', 'c2c4 e7e6', 'g1f3 d7d5', 'd2d4 d7d5 c2c4 e7e6']
    }
  },
  {
    id: 'selin',
    level: 4,
    name: 'Selin',
    title: 'Kristal Kâhini',
    elo: 1600,
    avatar: '🔮',
    color: '#c77dff',
    reward: 90,
    quote: 'Üç hamle sonrasını şimdiden görüyorum.',
    description: 'Taktiklerde güçlüdür, hatalarınızı cezalandırır.',
    style: {
      label: 'Tuzakçı: İtalyan, Englund Gambiti',
      aggression: 0.35,
      book: ['e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'd2d4 e7e5', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6', 'c2c4 e7e5 b1c3 g8f6', 'g1f3 d7d5 g2g3 c7c5']
    }
  },
  {
    id: 'doruk',
    level: 5,
    name: 'Doruk',
    title: 'Başbüyücü',
    elo: 2000,
    avatar: '⚡',
    color: '#ff9f1c',
    reward: 140,
    quote: 'Katedralin efendisi benim.',
    description: 'Derin hesaplar, oyun sonlarını çok iyi bilir.',
    style: {
      label: 'Klasik: İspanyol, Najdorf',
      aggression: 0,
      book: [
        'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1',
        'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
        'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4',
        'c2c4 g8f6 b1c3 e7e5',
        'g1f3 d7d5 d2d4 g8f6'
      ]
    }
  },
  {
    id: 'malakar',
    level: 6,
    name: 'Malakar',
    title: 'Karanlık Lord',
    elo: 2400,
    avatar: '💀',
    color: '#ff3b3b',
    reward: 220,
    quote: 'Henüz kimse beni yenemedi.',
    description: 'Tam güç. Her hamlesi için uzun uzun düşünür.',
    style: {
      label: 'Keskin: Sicilya Dragon, Şah Hint',
      aggression: 0.45,
      book: [
        'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6',
        'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6',
        'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6',
        'c2c4 g8f6 b1c3 g7g6',
        'g1f3 g8f6 c2c4 g7g6'
      ]
    }
  }
];

export type PatternDef = {
  type: 'egypt' | 'viking' | 'japan' | 'maya';
  a: string;
  b: string;
  c: string;
  metal?: [number, number, number];
  rough?: [number, number, number];
  glow?: string;
  scale?: number;
};

export type Rarity = 'Sıradan' | 'Nadir' | 'Epik' | 'Efsanevi' | 'Tematik';

export type MatDef = {
  pattern?: PatternDef;
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
};

export type PieceSkin = {
  id: string;
  name: string;
  price: number;
  rarity: Rarity;
  theme?: string;
  /** Mağaza kartındaki taş simgesinin CSS degradesi */
  swatch?: [string, string];
  white: MatDef;
  black: MatDef;
  trim: MatDef;
};

export type BoardSkin = {
  id: string;
  name: string;
  price: number;
  rarity: Rarity;
  theme?: string;
  light: MatDef;
  dark: MatDef;
};

export const PIECE_SKINS: PieceSkin[] = [
  {
    id: 'klasik',
    name: 'Fildişi & Obsidyen',
    price: 0,
    rarity: 'Sıradan',
    white: { color: '#e6dfd0', roughness: 0.34, metalness: 0.06 },
    black: { color: '#222630', roughness: 0.28, metalness: 0.24 },
    trim: { color: '#d4af37', roughness: 0.26, metalness: 0.86 }
  },
  {
    id: 'gece-altini',
    name: 'Gece ve Altın',
    price: 200,
    rarity: 'Nadir',
    white: { color: '#f3e2b0', roughness: 0.22, metalness: 0.55 },
    black: { color: '#13204a', roughness: 0.25, metalness: 0.4 },
    trim: { color: '#ffd36b', roughness: 0.18, metalness: 0.95 }
  },
  {
    id: 'buz-ates',
    name: 'Buz ve Ateş',
    price: 400,
    rarity: 'Nadir',
    white: { color: '#cfeeff', roughness: 0.12, metalness: 0.1, emissive: '#1d4f7a', emissiveIntensity: 0.35 },
    black: { color: '#2a0800', roughness: 0.35, metalness: 0.2, emissive: '#ff3b00', emissiveIntensity: 0.4 },
    trim: { color: '#9fd8ff', roughness: 0.2, metalness: 0.9 }
  },
  {
    id: 'zumrut-yakut',
    name: 'Zümrüt ve Yakut',
    price: 650,
    rarity: 'Epik',
    white: { color: '#1f9e6a', roughness: 0.22, metalness: 0.35, emissive: '#0a3a24', emissiveIntensity: 0.4 },
    black: { color: '#8e0f24', roughness: 0.22, metalness: 0.35, emissive: '#3a0008', emissiveIntensity: 0.4 },
    trim: { color: '#ececec', roughness: 0.2, metalness: 0.95 }
  },
  {
    id: 'gumus-kan',
    name: 'Gümüş ve Kan',
    price: 900,
    rarity: 'Epik',
    white: { color: '#c9cfd6', roughness: 0.16, metalness: 0.92 },
    black: { color: '#5a0a10', roughness: 0.3, metalness: 0.5 },
    trim: { color: '#2b2b2b', roughness: 0.3, metalness: 0.8 }
  },
  {
    id: 'ruh-isigi',
    name: 'Ruh Işığı',
    price: 1400,
    rarity: 'Efsanevi',
    white: { color: '#bff7ff', roughness: 0.3, metalness: 0.0, emissive: '#34d8ff', emissiveIntensity: 0.6 },
    black: { color: '#1a0b2e', roughness: 0.3, metalness: 0.2, emissive: '#9b4dff', emissiveIntensity: 0.55 },
    trim: { color: '#a8fff0', roughness: 0.2, metalness: 0.6, emissive: '#2fffd0', emissiveIntensity: 0.25 }
  },
  {
    id: 'kraliyet',
    name: 'Kraliyet Hazinesi',
    price: 2200,
    rarity: 'Efsanevi',
    white: { color: '#ffd700', roughness: 0.16, metalness: 1.0 },
    black: { color: '#3b0a57', roughness: 0.2, metalness: 0.65 },
    trim: { color: '#fff3c4', roughness: 0.15, metalness: 0.9 }
  },
  // ---------------- Tematik setler ----------------
  {
    id: 'firavun',
    name: 'Firavun',
    price: 1800,
    rarity: 'Tematik',
    theme: 'egypt',
    swatch: [
      'repeating-linear-gradient(180deg,#efe2c4 0 5px,#f0bf3c 5px 6px,#1d3d9a 6px 11px,#f0bf3c 11px 12px)',
      'repeating-linear-gradient(180deg,#2fb3a6 0 2px,#e0b13a 2px 7px,#2fb3a6 7px 9px,#1b1b22 9px 14px)'
    ],
    white: {
      color: '#efe2c4',
      roughness: 0.4,
      metalness: 0.1,
      pattern: { type: 'egypt', a: '#efe2c4', b: '#1d3d9a', c: '#f0bf3c', metal: [0.05, 0.3, 0.75], rough: [0.45, 0.25, 0.28], scale: 9 }
    },
    black: {
      color: '#1b1b22',
      roughness: 0.35,
      metalness: 0.2,
      pattern: { type: 'egypt', a: '#1b1b22', b: '#d9a92e', c: '#2fb3a6', metal: [0.15, 1, 0.1], rough: [0.38, 0.2, 0.3], scale: 9 }
    },
    trim: { color: '#e8b931', roughness: 0.2, metalness: 1.0 }
  },
  {
    id: 'run-tasi',
    name: 'Rün Taşı',
    price: 1500,
    rarity: 'Tematik',
    theme: 'viking',
    swatch: [
      'radial-gradient(circle at 50% 45%,#7fdcff 0 12%,#c9c5bb 13% 100%)',
      'radial-gradient(circle at 50% 45%,#ffa14a 0 12%,#3a3f46 13% 100%)'
    ],
    white: {
      color: '#c9c5bb',
      roughness: 0.85,
      metalness: 0,
      pattern: { type: 'viking', a: '#cfcbc1', b: '#9a958b', c: '#9be6ff', glow: '#2aa8ff', metal: [0, 0, 0], rough: [0.88, 0.8, 0.4] }
    },
    black: {
      color: '#3a3f46',
      roughness: 0.7,
      metalness: 0.1,
      pattern: { type: 'viking', a: '#40464e', b: '#24282d', c: '#ffb066', glow: '#ff6a00', metal: [0.05, 0.05, 0], rough: [0.75, 0.7, 0.4] }
    },
    trim: { color: '#8c6b3e', roughness: 0.45, metalness: 0.85 }
  },
  {
    id: 'sogun',
    name: 'Şogun',
    price: 1600,
    rarity: 'Tematik',
    theme: 'japan',
    swatch: [
      'linear-gradient(180deg,#b3261e 0 55%,#e2b85a 55% 60%,#b3261e 60% 100%)',
      'linear-gradient(180deg,#120c0d 0 55%,#e2b85a 55% 60%,#120c0d 60% 100%)'
    ],
    white: {
      color: '#b3261e',
      roughness: 0.15,
      metalness: 0.1,
      pattern: { type: 'japan', a: '#b3261e', b: '#1a0d0d', c: '#f2c25a', metal: [0.1, 0.2, 0.4], rough: [0.12, 0.2, 0.3] }
    },
    black: {
      color: '#120c0d',
      roughness: 0.12,
      metalness: 0.15,
      pattern: { type: 'japan', a: '#140d0e', b: '#9e1b1b', c: '#f2c25a', metal: [0.15, 0.2, 0.4], rough: [0.1, 0.2, 0.3] }
    },
    trim: { color: '#e2b85a', roughness: 0.2, metalness: 1.0 }
  },
  {
    id: 'yesim',
    name: 'Yeşim Tapınağı',
    price: 1700,
    rarity: 'Tematik',
    theme: 'maya',
    swatch: [
      'linear-gradient(135deg,#e4d9bb 0 40%,#b5a988 45%,#e4d9bb 50% 100%)',
      'linear-gradient(135deg,#1c5a40 0 40%,#6cc49a 45%,#1c5a40 50% 100%)'
    ],
    white: {
      color: '#e4d9bb',
      roughness: 0.6,
      metalness: 0.05,
      pattern: { type: 'maya', a: '#e6dcc0', b: '#a89c7a', c: '#e0b84f', metal: [0.02, 0.02, 1], rough: [0.6, 0.6, 0.25] }
    },
    black: {
      color: '#1c5a40',
      roughness: 0.25,
      metalness: 0.1,
      pattern: { type: 'maya', a: '#1c5a40', b: '#7fd3a8', c: '#e0b84f', metal: [0.05, 0.05, 1], rough: [0.22, 0.3, 0.25] }
    },
    trim: { color: '#e0b84f', roughness: 0.25, metalness: 1.0 }
  }
];

export const BOARD_SKINS: BoardSkin[] = [
  {
    id: 'klasik',
    name: 'Katedral Taşı',
    price: 0,
    rarity: 'Sıradan',
    light: { color: '#dcd3c2', roughness: 0.38, metalness: 0.06 },
    dark: { color: '#14171f', roughness: 0.28, metalness: 0.18 }
  },
  {
    id: 'ceviz',
    name: 'Ceviz Ağacı',
    price: 150,
    rarity: 'Sıradan',
    light: { color: '#e8d0aa', roughness: 0.55, metalness: 0.02 },
    dark: { color: '#8b5a2b', roughness: 0.5, metalness: 0.04 }
  },
  {
    id: 'turnuva',
    name: 'Turnuva Yeşili',
    price: 150,
    rarity: 'Sıradan',
    light: { color: '#eeeed2', roughness: 0.45, metalness: 0.02 },
    dark: { color: '#769656', roughness: 0.45, metalness: 0.02 }
  },
  {
    id: 'okyanus',
    name: 'Okyanus',
    price: 300,
    rarity: 'Nadir',
    light: { color: '#dee3e6', roughness: 0.3, metalness: 0.1 },
    dark: { color: '#4b7399', roughness: 0.3, metalness: 0.15 }
  },
  {
    id: 'lav',
    name: 'Mermer ve Lav',
    price: 550,
    rarity: 'Epik',
    light: { color: '#f0e6e6', roughness: 0.2, metalness: 0.1 },
    dark: { color: '#6b1010', roughness: 0.3, metalness: 0.2, emissive: '#3a0500', emissiveIntensity: 0.6 }
  },
  {
    id: 'yildiz',
    name: 'Yıldız Gecesi',
    price: 900,
    rarity: 'Efsanevi',
    light: { color: '#c9d3ff', roughness: 0.25, metalness: 0.2, emissive: '#1a2466', emissiveIntensity: 0.35 },
    dark: { color: '#1b1640', roughness: 0.2, metalness: 0.4, emissive: '#120a40', emissiveIntensity: 0.6 }
  },
  // ---------------- Tematik tahtalar (her kare elle çizilmiş doku) ----------------
  {
    id: 'karnak',
    name: 'Karnak Tapınağı',
    price: 1200,
    rarity: 'Tematik',
    theme: 'egypt',
    light: { color: '#d8b882' },
    dark: { color: '#1d3a8c' }
  },
  {
    id: 'run-salonu',
    name: 'Rün Salonu',
    price: 1000,
    rarity: 'Tematik',
    theme: 'viking',
    light: { color: '#b9b6ae' },
    dark: { color: '#30363d' }
  },
  {
    id: 'kyoto',
    name: 'Kyoto Sarayı',
    price: 1100,
    rarity: 'Tematik',
    theme: 'japan',
    light: { color: '#e2c596' },
    dark: { color: '#120b0c' }
  },
  {
    id: 'kukulkan',
    name: 'Kukulkan Piramidi',
    price: 1100,
    rarity: 'Tematik',
    theme: 'maya',
    light: { color: '#d2c8a6' },
    dark: { color: '#2a7a55' }
  }
];

/** Tema paketleri: taş seti + tahta birlikte, eksik parçaların toplamına %25 indirim */
export const THEME_BUNDLE_DISCOUNT = 0.25;
export const THEMES = [
  {
    id: 'egypt',
    name: 'Mısır',
    title: 'Firavunların Laneti',
    icon: '☥',
    pieces: 'firavun',
    board: 'karnak',
    accent: '#e0b13a',
    description:
      'Altın ve lacivert taşı şeritli firavun başlıkları, boncuklu yakalar. Kumtaşına oyulmuş hiyeroglifler ve mezar tavanı yıldızlarıyla lacivert kareler.'
  },
  {
    id: 'viking',
    name: 'Viking',
    title: 'Kuzeyin Rünleri',
    icon: 'ᚱ',
    pieces: 'run-tasi',
    board: 'run-salonu',
    accent: '#6fd8ff',
    description:
      'Aşınmış granitten heykeller, gövdelerinde buz mavisi ve kor turuncusu parlayan rün kuşakları. Kayağan taşı karelerde ışıldayan oyma rünler, bronz örgülü çerçeve.'
  },
  {
    id: 'japan',
    name: 'Japon',
    title: 'Şogunun Sarayı',
    icon: '⛩',
    pieces: 'sogun',
    board: 'kyoto',
    accent: '#d8b25a',
    description:
      'Kırmızı ve siyah parlak lake, altın seigaiha dalgaları ve altın varak pulları. Hinoki ağacı ile maki-e sakura işlemeli siyah lake kareler.'
  },
  {
    id: 'maya',
    name: 'Maya',
    title: 'Yeşim Tapınağı',
    icon: '◈',
    pieces: 'yesim',
    board: 'kukulkan',
    accent: '#5ab489',
    description:
      'Damarlı yeşim ve kemik rengi kireçtaşı, altın basamaklı meander kuşakları. Kabartmalı kireçtaşı ve altın kakmalı yeşim kareler.'
  }
];

export const DRAW_REWARD_RATIO = 0.4;
export const LOSS_REWARD = 5;
export const FIRST_WIN_MULTIPLIER = 2;
export const ASSIST_PENALTY = 0.5;

export const PIECE_GLYPH: Record<string, string> = {
  pawn: '♟',
  knight: '♞',
  bishop: '♝',
  rook: '♜',
  queen: '♛',
  king: '♚'
};

export const PIECE_VALUE: Record<string, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0
};

export const REASON_TEXT: Record<string, string> = {
  checkmate: 'Şah mat',
  stalemate: 'Pat',
  repetition: 'Üç kez tekrar',
  fifty: '50 hamle kuralı',
  material: 'Yetersiz taş',
  resign: 'Teslim oldu',
  abandon: 'Rakip maçtan ayrıldı',
  timeout: 'Süre doldu',
  agreement: 'Anlaşmalı beraberlik',
  explosion: 'Şah patladı',
  hill: 'Şah sunağa çıktı'
};

/** Büyücü rütbeleri: puana göre unvan */
export const RANKS: { min: number; name: string; icon: string }[] = [
  { min: 0, name: 'Çırak', icon: '🕯️' },
  { min: 800, name: 'Kâhin', icon: '🔮' },
  { min: 1200, name: 'Şövalye', icon: '🛡️' },
  { min: 1600, name: 'Katedral Muhafızı', icon: '🏰' },
  { min: 2000, name: 'Başbüyücü', icon: '🧙' }
];
export function rankFor(rating: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) r = x;
  const i = RANKS.indexOf(r);
  const next = RANKS[i + 1] || null;
  return { ...r, index: i, next };
}

/** Oyun modları (bot ve aynı ekranda 2 kişi maçları için) */
export type GameMode = 'classic' | 'duel' | 'chess960' | 'koth' | 'atomic' | 'fog';
export const GAME_MODES: { id: GameMode; label: string; note: string }[] = [
  { id: 'classic', label: 'Klasik', note: '' },
  {
    id: 'duel',
    label: 'Büyücü Düellosu',
    note: 'Her hamle mana verir, taş almak bir mana daha. Hamlenden önce bir büyü yapabilirsin: Kalkan, Buz Mührü, Diriliş. Satranç puanını etkilemez.'
  },
  {
    id: 'chess960',
    label: 'Chess960',
    note: 'Arka sıradaki taşlar 960 dizilimden birine rastgele yerleşir, ezber açılış yok. Rok için şahı seçip kendi kalesine tıkla. Satranç puanını etkilemez.'
  },
  {
    id: 'koth',
    label: 'Sunak Hâkimiyeti',
    note: 'Şahını tahtanın ortasındaki dört altın kareden birine çıkaran anında kazanır. Mat da geçerli. Satranç puanını etkilemez.'
  },
  {
    id: 'atomic',
    label: 'Atomik',
    note: 'Taş alınca o kare patlar: alan taş, alınan taş ve çevredeki piyon dışı bütün taşlar yok olur. Rakip şahı patlatan kazanır, şah taş alamaz. Satranç puanını etkilemez.'
  },
  {
    id: 'fog',
    label: 'Savaş Sisi',
    note: 'Yalnızca kendi taşlarının görebildiği kareler aydınlık; rakip taşlar sisin içinde gizli. Satranç puanını etkilemez.'
  }
];

/** Süre kontrolleri: base dakika, inc saniye */
export const CLOCKS: { id: string; label: string; base: number; inc: number }[] = [
  { id: 'none', label: 'Süresiz', base: 0, inc: 0 },
  { id: '1+0', label: '1 dk', base: 1, inc: 0 },
  { id: '3+2', label: '3+2', base: 3, inc: 2 },
  { id: '10+0', label: '10 dk', base: 10, inc: 0 }
];

/** Aynı ekranda iki kişi: bot yok, altın/puan yok */
export const HOTSEAT_BOT: Bot = {
  id: 'hotseat',
  level: 0,
  name: 'Siyah oyuncu',
  title: 'Aynı ekranda arkadaşın',
  elo: 0,
  avatar: '👥',
  color: '#c9a45c',
  reward: 0,
  quote: 'Sıra sende, büyücü.',
  description: 'İki kişi aynı bilgisayarda sırayla oynar. Altın ve puan kazanılmaz.'
};

// ---------------------------------------------------------------------------
// Hikâye modu: Dört Diyarın Ustası
// ---------------------------------------------------------------------------
export type StoryRealm = {
  themeId: string;
  name: string;
  subtitle: string;
  intro: string;
  outro: string;
  reward: number;
  opponents: Bot[];
};

const sb = (o: Omit<Bot, 'description'> & { description?: string }): Bot => ({ description: '', ...o });

export const STORY: StoryRealm[] = [
  {
    themeId: 'egypt',
    name: 'Kumların Diyarı',
    subtitle: 'Mısır',
    intro:
      'Katedralin büyük aynası çatladı ve dört diyarın kapısı açıldı. İlk kapının ardında Nil kıyısında uyuyan bir piramit var. Firavunun rahipleri yabancı bir büyücüye tahtlarını kolay kolay bırakmaz.',
    outro: 'Firavun Ahmose diz çöktü. Karnak tapınağının taşları artık senin tahtanda parlıyor.',
    reward: 150,
    opponents: [
      sb({ id: 'story-egypt-1', level: 1, name: 'Kâtip Nefer', title: 'Papirüs Muhafızı', elo: 450, avatar: '📜', color: '#e0b13a', reward: 20, quote: 'Hamlelerini papirüse yazacağım, tabii unutmazsam.' }),
      sb({ id: 'story-egypt-2', level: 2, name: 'Rahibe Meritaten', title: 'Güneş Tapınağı Rahibesi', elo: 750, avatar: '☀️', color: '#e0b13a', reward: 35, quote: 'Ra her şeyi görür. Ben de senin hatalarını.' }),
      sb({ id: 'story-egypt-3', level: 3, name: 'Firavun Ahmose', title: 'Diyarın Efendisi', elo: 1100, avatar: '☥', color: '#e0b13a', reward: 60, quote: 'Piramidim binlerce yıl dayandı. Şahım da dayanacak.' })
    ]
  },
  {
    themeId: 'viking',
    name: 'Buz ve Rün Diyarı',
    subtitle: 'Viking',
    intro:
      'İkinci kapı dondurucu bir fiyorda açılıyor. Uzun gemilerin başında rün taşları parlıyor. Kuzeyliler satrancı balta kadar ciddiye alır ve kaybetmeyi hiç sevmez.',
    outro: 'Jarl Ragnhild kılıcını sana uzattı. Rün taşları artık senin emrinde.',
    reward: 200,
    opponents: [
      sb({ id: 'story-viking-1', level: 2, name: 'Kürekçi Bjorn', title: 'Uzun Gemi Tayfası', elo: 800, avatar: '🛶', color: '#7aa6c2', reward: 35, quote: 'Fırtınada kürek çektim, sen beni mi korkutacaksın?' }),
      sb({ id: 'story-viking-2', level: 3, name: 'Kâhin Sigrun', title: 'Rünleri Okuyan', elo: 1150, avatar: 'ᚱ', color: '#7aa6c2', reward: 50, quote: 'Rünler senin üçüncü hamleni çoktan söyledi.' }),
      sb({ id: 'story-viking-3', level: 4, name: 'Jarl Ragnhild', title: 'Fiyordun Hükümdarı', elo: 1500, avatar: '🪓', color: '#7aa6c2', reward: 80, quote: 'Valhalla cesur oynayanları bekler. Korkakları değil.' })
    ]
  },
  {
    themeId: 'japan',
    name: 'Kiraz Çiçeği Diyarı',
    subtitle: 'Japon',
    intro:
      'Üçüncü kapının ardında sisli dağlar ve kırmızı bir tapınak kapısı var. Buranın ustaları sabırla bekler, tek bir hatanı görür ve affetmez.',
    outro: 'Şogun Takeda kılıcını kınına soktu ve eğildi. Kyoto bahçesi artık seni bekliyor.',
    reward: 250,
    opponents: [
      sb({ id: 'story-japan-1', level: 3, name: 'Ninja Kaede', title: 'Gölgelerin Kızı', elo: 1200, avatar: '🥷', color: '#d9534f', reward: 50, quote: 'Atımı nereden geldiğini görmeden kaybedeceksin.' }),
      sb({ id: 'story-japan-2', level: 4, name: 'Samuray Hideo', title: 'Kılıç Ustası', elo: 1550, avatar: '⚔️', color: '#d9534f', reward: 70, quote: 'Tek bir kesik yeter. Tek bir hata da öyle.' }),
      sb({ id: 'story-japan-3', level: 5, name: 'Şogun Takeda', title: 'Adaların Efendisi', elo: 1900, avatar: '🏯', color: '#d9534f', reward: 110, quote: 'Bin yıllık strateji kitapları benim cebimde.' })
    ]
  },
  {
    themeId: 'maya',
    name: 'Yeşim Ormanı Diyarı',
    subtitle: 'Maya',
    intro:
      'Son kapı yeşim taşından bir piramidin tepesinde açılıyor. Tüylü Yılan Kukulkan dört diyarın en eski büyücüsü. Aynayı tamir etmenin tek yolu onu yenmek.',
    outro: 'Kukulkan kanatlarını açtı ve ayna yeniden bütünleşti. Artık Dört Diyarın Ustası sensin.',
    reward: 400,
    opponents: [
      sb({ id: 'story-maya-1', level: 4, name: 'Avcı Ix Chel', title: 'Jaguar Savaşçısı', elo: 1550, avatar: '🐆', color: '#3fae7a', reward: 70, quote: 'Ormanda iz bırakmadan avlanırım.' }),
      sb({ id: 'story-maya-2', level: 5, name: 'Yıldızbilimci Pakal', title: 'Takvimin Bekçisi', elo: 1950, avatar: '🌌', color: '#3fae7a', reward: 100, quote: 'Takvim senin yenilgini bugüne yazmış.' }),
      sb({ id: 'story-maya-3', level: 6, name: 'Kukulkan', title: 'Tüylü Yılan', elo: 2400, avatar: '🐍', color: '#3fae7a', reward: 160, quote: 'Ben bu tahtayı daha yıldızlar doğmadan biliyordum.' })
    ]
  }
];
