import { MIRROR_MIN, mergeArchives, mirrorBot, mirrorGames, type ArchivedGame } from './game/mirror';
import { loadOpenings, openingAt, type OpeningName } from './game/openings';
import { setLanguage, getLanguage } from './game/i18n';
import { START_FEN, importPosition, type ImportedPosition } from './game/pgn';
import { toFEN } from './game/chessAI.js';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { initCathedralMate } from './cathedralMateEngine.js';
import {
  BOTS,
  BOARD_SKINS,
  PIECE_SKINS,
  PIECE_GLYPH,
  PIECE_VALUE,
  REASON_TEXT,
  DRAW_REWARD_RATIO,
  LOSS_REWARD,
  FIRST_WIN_MULTIPLIER,
  ASSIST_PENALTY,
  THEMES,
  THEME_BUNDLE_DISCOUNT,
  CLOCKS,
  HOTSEAT_BOT,
  STORY,
  type Bot,
  GAME_MODES,
  rankFor,
  type GameMode
} from './game/data';
import { analyzeGame, createRunner, CLASS_INFO, fmtEval, winPercent, clampEval, isSacrifice, isBrilliant, type Analysis } from './game/analysis';
import { boardThumbnail } from './game/themes.js';
import { loadProfile, saveProfile, eloDelta, defaultProfile, profileKey, hasLocalProfile, isCloudUnread, setCloudUnread, getCloudSeen, setCloudSeen, resolveProfiles, type Profile } from './game/profile';
import type { Account } from './game/account';
import { AuthScreen, AccountScreen, type SyncState } from './AuthScreens';
import { BerkSeal, AUTHOR } from './Seal';
import { ACHIEVEMENTS, TIER_INFO, SHOWCASE_MAX, cleanShowcase, gameAchievements, moveAchievements, puzzleAchievements, newOnes, grant, type Achievement } from './game/achievements';
import { AchievementBadge } from './Badge';
import { VitrayGallery } from './VitrayGallery';
import { TreasuryRoom } from './TreasuryRoom';
import { CrackGlass } from './CrackList';
import { warmRecorder } from './game/film';
import { FilmPlayer, type Film, type FilmApi } from './FilmPlayer';
import { addCracks, crackPuzzle, findCracks, type Crack } from './game/cracks';
import { MasterPanel } from './MasterPanel';
import { MASTER_LIVES, MASTER_REWARD, masterMoves, MASTERS, type Master } from './game/masters';
import { addVitray, historyToUci, moveVitray, replayGame, isPending, PENDING_KEY, VITRAY_SLOTS, type VitrayEntry } from './game/vitray';
import { drawVictoryCard, saveCard, copyCard } from './game/victoryCard';

const APP_VERSION = '2.11.0';
const RELEASES_API = 'https://api.github.com/repos/berkelmali/3D-Chess/releases/latest';

/** "v1.7.0" > "1.6.0" ? */
function isNewerVersion(tag: string, cur: string) {
  const a = tag.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const b = cur.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

function fmtClock(ms: number) {
  const t = Math.max(0, ms);
  if (t < 10000) return (t / 1000).toFixed(1);
  const sec = Math.ceil(t / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function buildPgn(
  sans: string[],
  o: { white: string; black: string; winner: 'w' | 'b' | 'draw' | null; event: string; fen?: string | null; variant?: string | null }
) {
  const res = o.winner === 'w' ? '1-0' : o.winner === 'b' ? '0-1' : o.winner === 'draw' ? '1/2-1/2' : '*';
  const d = new Date();
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const esc = (v: string) => v.replace(/["\\]/g, '');
  const head = [
    `[Event "${esc(o.event)}"]`,
    `[Site "3D Chess: Cathedral Mate"]`,
    `[Date "${date}"]`,
    `[White "${esc(o.white)}"]`,
    `[Black "${esc(o.black)}"]`,
    `[Result "${res}"]`,
    ...(o.variant ? [`[Variant "${o.variant}"]`] : []),
    ...(o.fen ? ['[SetUp "1"]', `[FEN "${o.fen}"]`] : [])
  ].join('\n');
  const body: string[] = [];
  // başlangıç FEN'i siyahın sırasıyla başlıyorsa numaralandırma "N... hamle" ile başlar
  const fp = o.fen ? o.fen.split(' ') : null;
  const blackFirst = fp ? fp[1] === 'b' : false;
  const firstNo = fp ? Math.max(1, parseInt(fp[5], 10) || 1) : 1;
  sans.forEach((san, i) => {
    const k = i + (blackFirst ? 1 : 0);
    const no = firstNo + Math.floor(k / 2);
    if (k % 2 === 0) body.push(`${no}. ${san}`);
    else body.push(i === 0 ? `${no}... ${san}` : san);
  });
  body.push(res);
  const lines: string[] = [];
  let line = '';
  for (const t of body) {
    if ((line + ' ' + t).trim().length > 80) {
      lines.push(line.trim());
      line = t;
    } else line += ' ' + t;
  }
  if (line.trim()) lines.push(line.trim());
  return `${head}\n\n${lines.join('\n')}\n`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

const PROMO_OPTIONS: { type: string; label: string }[] = [
  { type: 'queen', label: 'Vezir' },
  { type: 'rook', label: 'Kale' },
  { type: 'bishop', label: 'Fil' },
  { type: 'knight', label: 'At' }
];
import {
  RUNES,
  SEAL_ROUNDS,
  SEAL_FINAL_BONUS,
  DAILY_ROUNDS,
  DAILY_BONUS,
  dailyRun,
  runRounds,
  runBonus,
  loadRun,
  saveRun,
  newRun,
  offerRunes,
  runeById,
  sealPosition,
  sealBotIndex,
  sealThinkLevel,
  sealHints,
  sealGold,
  type SealRun,
  type RuneId
} from './game/seal';
import { panFor, play, setSoundEnabled, setVolume, setSpatialSound, startCrackle, stopCrackle } from './game/sound';
import {
  dailyPuzzle,
  practicePuzzle,
  parseFen,
  dayKey,
  dayDiff,
  themeLabels,
  puzzleUrl,
  WEEKDAY_NAMES,
  WEEKDAY_LEVEL,
  DAILY_REWARD,
  DAILY_STREAK_BONUS,
  PRACTICE_REWARD,
  rushPuzzle,
  RUSH_SECONDS,
  RUSH_LIVES,
  RUSH_START_RATING,
  RUSH_STEP,
  RUSH_GOLD_PER,
  type Puzzle
} from './game/puzzles';
import { setMusicEnabled, setMusicVolume, setMusicTheme, setMusicMood, musicThemeForBoard, kickMusic, musicState } from './game/music';

type Screen = 'loading' | 'auth' | 'account' | 'about' | 'menu' | 'bots' | 'shop' | 'profile' | 'settings' | 'multiplayer' | 'story' | 'game' | 'puzzle' | 'seal' | 'vitray' | 'film' | 'masters' | 'treasury';

type SpellId = 'freeze' | 'shield' | 'revive';
type DuelState = {
  active: boolean;
  mana: { w: number; b: number };
  max: number;
  cast: boolean;
  turn: 'w' | 'b';
  targeting: SpellId | null;
  frozen: { r: number; c: number; by: 'w' | 'b' } | null;
  shield: { r: number; c: number; by: 'w' | 'b' } | null;
  canRevive: { w: boolean; b: boolean };
};
const SPELLS: { id: SpellId; name: string; icon: string; cost: number; key: string; desc: string }[] = [
  { id: 'shield', name: 'Kraliyet Kalkanı', icon: '🛡', cost: 2, key: '1', desc: 'Kendi taşın (şah hariç) rakibin sıradaki turunda alınamaz.' },
  { id: 'freeze', name: 'Buz Mührü', icon: '❄', cost: 3, key: '2', desc: 'Rakibin bir taşı (şah hariç) onun sıradaki turunda oynayamaz.' },
  { id: 'revive', name: 'Diriliş', icon: '✚', cost: 4, key: '3', desc: 'Kaybettiğin bir piyon kendi 2. sırandaki boş bir kareye geri döner.' }
];
const SQ = (r: number, c: number) => 'abcdefgh'[c] + (8 - r);

type PuzzleCtx = {
  puzzle: Puzzle;
  kind: 'daily' | 'practice' | 'rush' | 'crack' | 'master';
  /** Ölümsüz Maçlar: oynanan maç */
  master?: Master;
  /** Kırık Cam: onarılacak cam */
  crack?: Crack;
  day: string;
  weekday: number;
  /** Günlük bulmaca bugün zaten çözülmüşse tekrar oynanır, ödül yok */
  replay: boolean;
  mistakes: number;
  hint: number;
  revealed: boolean;
  status: 'play' | 'wrong' | 'correct' | 'solved' | 'revealed' | 'failed' | 'error';
  idx: number;
  reward?: number;
  note?: string;
};
type MoveEntry = { san: string; color: 'w' | 'b'; capturedType: string | null };
type GameResult = {
  outcome: 'win' | 'loss' | 'draw';
  reason: string;
  gold: number;
  ratingDelta: number;
  newRating: number;
  winner: 'w' | 'b' | 'draw';
  storyNote?: string;
  firstWin: boolean;
  assisted: boolean;
  /** Bu maçta açılan başarımlar */
  achievements?: Achievement[];
  /** Bu zaferin vitrayının takıldığı pencere */
  vitray?: string;
};

type OnlineModule = typeof import('./game/online');
import type { Room } from './game/online';
type AccountModule = typeof import('./game/account');
type OnlineSession = {
  code: string;
  uid: string;
  color: 'w' | 'b';
  unsubs: (() => void)[];
  /** odayı kuran mı (rövanş odasını o kurar) */
  host: boolean;
  clock: { base: number; inc: number } | null;
  /** hamle sırasına göre sunucu zamanları (ms) */
  ts: number[];
  /** rövanş için yeni oda kuruluyor/katılınıyor */
  rematchBusy?: boolean;
  /** Büyücü Düellosu odası */
  mode: 'standard' | 'duel';
  /** yalnızca izleyen (hamle yapamaz, sonuç profili etkilemez) */
  spectator?: boolean;
  /** izleyici için oyuncu adları */
  names?: { w: string; b: string };
  /** odaya girildiği sunucu zamanı: daha eski sohbet mesajları baloncuk olarak gösterilmez */
  joinedAt: number;
};
const ONLINE_WIN_REWARD = 60;
const ONLINE_DRAW_REWARD = 25;

type CathedralMateApi = {
  applyRemoteMove?: (fr: number, fc: number, tr: number, tc: number, promo?: string, spell?: { s: string; r: number; c: number } | null) => boolean;
  undoPlies?: (k: number) => boolean;
  trimRemoteQueue?: (target: number) => number;
  resolvePromotion?: (type: string | null) => boolean;
  endGameRemote?: (o: { result: 'w' | 'b' | 'draw'; reason: string }) => boolean;
  toggleUI?: (force?: boolean) => void;
  enterMenu?: (kind?: string) => void;
  startGame?: (o: {
    color: 'w' | 'b';
    level: number;
    cinematic: boolean;
    online?: boolean;
    hotseat?: boolean;
    spectator?: boolean;
    duel?: boolean;
    variant?: string;
    variant960?: number | null;
    style?: Bot['style'] | null;
  }) => void;
  duelSelectSpell?: (spell: SpellId | null) => boolean;
  getDuelState?: () => DuelState;
  runeBurst?: (r: number, c: number) => void;
  startPosition?: (o: {
    cells: unknown;
    turn: 'w' | 'b';
    ep: { r: number; c: number } | null;
    color: 'w' | 'b';
    level: number;
    cinematic: boolean;
    hotseat: boolean;
    halfmove: number;
    style?: Bot['style'] | null;
  }) => boolean;
  getVariantState?: () => { variant: string; variant960: number | null; castle: { k: number; kr: number; qr: number } | null };
  startPuzzle?: (o: { cells: unknown; turn: 'w' | 'b'; castling: string; ep: { r: number; c: number } | null; moves: string[]; alts?: string[]; ask?: number[]; color?: 'w' | 'b' }) => boolean;
  puzzleStop?: () => void;
  puzzleHint?: (showTarget?: boolean) => string | null;
  puzzleReveal?: () => boolean;
  getPuzzleState?: () => { idx: number; total: number; done: boolean; next: string | null } | null;
  setCoordinates?: (v: boolean) => void;
  getHistory?: () => Parameters<typeof analyzeGame>[0];
  getGameState?: () => {
    gameActive: boolean;
    gameOver: boolean;
    currentTurn: 'w' | 'b';
    ply: number;
    animating: boolean;
    enPassantTarget?: { r: number; c: number } | null;
    halfmove?: number;
    cells: ({ type: string; color: 'w' | 'b' } | null)[][];
  };
  resign?: () => boolean;
  takeback?: () => boolean;
  requestHint?: () => Promise<unknown>;
  applySkin?: (o: { pieces?: unknown; board?: unknown }) => void;
  setCinematicCaptures?: (v: boolean) => void;
  setAnimSpeed?: (mode: string) => void;
  setGraphicsQuality?: (q: string) => void;
  setSmoothMode?: (v: boolean) => void;
  setAtmosphere?: (v: boolean) => void;
  setVenue?: (id: string) => string;
  setVitrays?: (map: Profile['vitray']) => void;
  setRelics?: (won: Profile['masters']) => void;
  focusRelic?: (id: string) => boolean;
  openTreasury?: (list: { id: string; name: string; tier: string }[], won: Record<string, number>, labels: Record<string, string>, onReady: () => void) => string[];
  closeTreasury?: () => void;
  focusTrophy?: (id: string | null, right?: number) => void;
  pickTrophy?: (x: number, y: number) => string | null;
  revealVitray?: (key: string, seconds?: number) => boolean;
  finishVitray?: () => void;
  focusVitray?: (key: string, seconds?: number, right?: number, bottom?: number) => boolean;
  getVitrayState?: () => { revealing: string | null } | null;
  focusBoard?: () => void;
};

/** Şah matta sonuç penceresi, şahın devrilme sahnesi bitince açılır; hızlı modlarda daha erken */
function mateDelay(mode: string) {
  return mode === 'instant' ? 1200 : mode === 'fast' ? 2600 : 5200;
}

/** Zafer töreni (ms): son cam yandıktan sonraki bakma süresi ve en uzun toplam süre */
const CEREMONY_HOLD_MS = 2000;
const CEREMONY_MAX_MS = 14000;

function api(): CathedralMateApi {
  return ((window as unknown as { cathedralMate?: CathedralMateApi }).cathedralMate || {}) as CathedralMateApi;
}

const SAN_FIGURINE: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
function figurine(san: string) {
  return san.replace(/^[KQRBN]/, (m) => SAN_FIGURINE[m] || m).replace(/=([QRBN])/, (_m, p) => '=' + SAN_FIGURINE[p]);
}

export default function App() {
  const initializedRef = useRef(false);
  const [screen, setScreen] = useState<Screen>('loading');
  const [profile, setProfile] = useState<Profile>(() => loadProfile());
  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Hesap (Firebase e-posta/şifre). null = misafir
  const acctModRef = useRef<AccountModule | null>(null);
  const [acctMod, setAcctMod] = useState<AccountModule | null>(null);
  const [acctModError, setAcctModError] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const accountRef = useRef<Account | null>(null);
  const profileKeyRef = useRef(profileKey(null));
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());
  const syncTimerRef = useRef<number | null>(null);
  const registeringRef = useRef(false);
  const [sync, setSync] = useState<SyncState>('idle');
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [authKnown, setAuthKnown] = useState(false);
  const [authBack, setAuthBack] = useState(false);

  // Oyun durumu
  const [bot, setBot] = useState<Bot>(BOTS[2]);
  const [colorChoice, setColorChoice] = useState<'w' | 'random' | 'b'>('w');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [moves, setMoves] = useState<MoveEntry[]>([]);
  // FEN/PGN'den başlama
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const customRef = useRef<ImportedPosition | null>(null);
  const startFenRef = useRef<string | null>(null);
  // Oynanan açılışın adı (kitaptan çıkınca son bulunan ad kalır)
  const [opening, setOpening] = useState<OpeningName | null>(null);
  const [thinking, setThinking] = useState(false);
  const [check, setCheck] = useState<{ color: 'w' | 'b'; escapeMoves: number } | null>(null);
  const [checkFlash, setCheckFlash] = useState(0);
  const [result, setResult] = useState<GameResult | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [goldAnim, setGoldAnim] = useState(0);
  const [promo, setPromo] = useState<{ color: 'w' | 'b' } | null>(null);
  // Bulmacalar
  const [pz, setPz] = useState<PuzzleCtx | null>(null);
  const pzRef = useRef<PuzzleCtx | null>(null);
  pzRef.current = pz;
  // Satranç saati (bot ve aynı ekran maçları)
  const [clockOn, setClockOn] = useState<{ base: number; inc: number } | null>(null);
  const clockOnRef = useRef(clockOn);
  clockOnRef.current = clockOn;
  const clockRef = useRef<{ w: number; b: number }>({ w: 0, b: 0 });
  const [clockView, setClockView] = useState({ w: 0, b: 0 });
  // Maç sonu analizi
  const [analysis, setAnalysis] = useState<{ status: 'running' | 'done' | 'error'; done: number; total: number; data?: Analysis } | null>(null);
  const analysisSeqRef = useRef(0);
  const [film, setFilm] = useState<Film | null>(null);
  /** Analizden sonra aranan kırık camlar: null aranmıyor, 'search' aranıyor, sayı bulunan */
  const [crackHunt, setCrackHunt] = useState<null | 'search' | number>(null);
  const [vitrayTab, setVitrayTab] = useState<'wins' | 'cracks'>('wins');
  const [update, setUpdate] = useState<{ tag: string; url: string } | null>(null);
  // Hikâye modu
  const [storyCtx, setStoryCtx] = useState<{ realm: number; idx: number } | null>(null);
  // Büyücü Düellosu: bot seçiminde mod, maç içinde mana/büyü durumu
  // Oyun modu seçimi (Klasik, Büyücü Düellosu, Chess960, Sunak Hâkimiyeti, Atomik, Savaş Sisi)
  const [modeChoice, setModeChoice] = useState<GameMode>(() => {
    const saved = localStorage.getItem('cm_game_mode') as GameMode | null;
    if (saved && GAME_MODES.some((m) => m.id === saved)) return saved;
    return localStorage.getItem('cm_duel_mode') === '1' ? 'duel' : 'classic';
  });
  const modeChoiceRef = useRef(modeChoice);
  modeChoiceRef.current = modeChoice;
  const [modeOn, setModeOn] = useState<GameMode>('classic');
  const modeOnRef = useRef<GameMode>('classic');
  const duelOn = modeOn === 'duel';
  // Klasik dışındaki modlar Elo'yu etkilemez; analiz, değerlendirme çubuğu ve PGN kapalı
  const specialMode = modeOn !== 'classic';
  const [duel, setDuel] = useState<DuelState | null>(null);
  const storyRef = useRef(storyCtx);
  storyRef.current = storyCtx;
  const [storyRealm, setStoryRealm] = useState(0);
  // Canlı değerlendirme çubuğu
  const [evalNow, setEvalNow] = useState<{ score: number; mate: number | null } | null>(null);
  const evalRunnerRef = useRef<ReturnType<typeof createRunner> | null>(null);
  const evalSeqRef = useRef(0);
  const assistRef = useRef(false);
  // Başarımlar için: oyuncu bu maçta vezirini kaybetti mi
  const lostQueenRef = useRef(false);
  // Zafer kartı
  const [cardOpen, setCardOpen] = useState(false);
  const cardCanvasRef = useRef<HTMLCanvasElement>(null);
  // Zafer töreni: yeni vitray pencereye takılırken; bitince (ya da geçilince) sonuç penceresi açılır
  const [ceremony, setCeremony] = useState<{ opp: string; finish: () => void } | null>(null);
  const gameIdRef = useRef(0);
  const resultHandledRef = useRef(-1);
  const botRef = useRef(bot);
  botRef.current = bot;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Online çok oyunculu
  const onlineRef = useRef<OnlineSession | null>(null);
  const onlineModRef = useRef<OnlineModule | null>(null);
  const [mpView, setMpView] = useState<'home' | 'waiting' | 'searching'>('home');
  // Katedral Mührü (roguelike sefer)
  const [sealRun, setSealRun] = useState<SealRun | null>(() => loadRun());
  // Günün Seferi ayrı kaydedilir, uzun seferle aynı anda sürebilir
  const [dailySealRun, setDailySealRun] = useState<SealRun | null>(() => loadRun(true));
  const [sealDaily, setSealDaily] = useState(false);
  const putRun = (r: SealRun | null, daily: boolean) => {
    saveRun(r, daily);
    (daily ? setDailySealRun : setSealRun)(r);
  };
  const sealPendingRef = useRef<SealRun | null>(null);
  const sealMatchRef = useRef<SealRun | null>(null);
  const [sealHintsLeft, setSealHintsLeft] = useState(0);
  const [sealOn, setSealOn] = useState(false);
  const [mpDuel, setMpDuel] = useState(false);
  // v2.3: hazır mesajlar, ping, geri alma isteği, izleyiciler, eşleşme, arkadaşlar
  const [chatOpen, setChatOpen] = useState(false);
  const [chatBubbles, setChatBubbles] = useState<{ id: string; who: string; text: string; mine: boolean }[]>([]);
  const lastChatRef = useRef(0);
  const [ping, setPing] = useState<number | null>(null);
  const [netDown, setNetDown] = useState(false);
  const [takebackReq, setTakebackReq] = useState<{ mine: boolean; ply: number } | null>(null);
  const takebackReqRef = useRef(takebackReq);
  takebackReqRef.current = takebackReq;
  const lastTakebackPlyRef = useRef(-10);
  const [specCount, setSpecCount] = useState(0);
  const matchRef = useRef<{ cancel: () => Promise<void> } | null>(null);
  const [friends, setFriends] = useState<{ uid: string; name: string; on: boolean }[]>([]);
  const [friendInput, setFriendInput] = useState('');
  const [friendBusy, setFriendBusy] = useState(false);
  const [invites, setInvites] = useState<{ from: string; name: string; code: string; ts: number }[]>([]);
  const pendingInviteRef = useRef<{ to: string } | null>(null);
  const [mpCode, setMpCode] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [mpBusy, setMpBusy] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpColor, setMpColor] = useState<'w' | 'random' | 'b'>('random');
  const [mpClock, setMpClock] = useState('none');
  // Online: beraberlik teklifi ve rövanş
  const [drawOffer, setDrawOffer] = useState<{ mine: boolean; ply: number } | null>(null);
  const lastOfferPlyRef = useRef(-10);
  const drawOfferRef = useRef(drawOffer);
  drawOfferRef.current = drawOffer;
  const [rematch, setRematch] = useState<{ me: boolean; opp: boolean }>({ me: false, opp: false });
  const [oppOffline, setOppOffline] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const isOnline = bot.id === 'online';
  const isSpectator = isOnline && Boolean(onlineRef.current?.spectator);

  // Mağaza
  const [shopTab, setShopTab] = useState<'themes' | 'pieces' | 'boards'>('themes');
  const [confirmReset, setConfirmReset] = useState(false);
  const moveListRef = useRef<HTMLDivElement>(null);

  // ---------------------------------------------------------------------------
  // Bulut eşitleme
  // ---------------------------------------------------------------------------
  /** Profili bulutla eşitler. Bulut okunamadan üzerine yazılmaz; araya başka cihaz girdiyse kayıtlar birleşir. */
  const syncCloud = useCallback(async () => {
    const acc = accountRef.current;
    const mod = acctModRef.current;
    if (!acc || !mod) return;
    const sent = profileRef.current;
    setSync('saving');
    try {
      const { profile: merged, cloudWon } = await mod.syncCloudProfile(acc.uid, sent, { fresh: isCloudUnread(acc.uid), seen: getCloudSeen(acc.uid) });
      if (accountRef.current?.uid !== acc.uid) return;
      if (merged !== sent) {
        // Eşitleme sürerken yapılan değişiklik kaybolmasın
        const cur = profileRef.current;
        const next = { ...(cur === sent ? merged : resolveProfiles(cur, merged, { fresh: cloudWon }).profile), name: accountRef.current.username };
        saveProfile(next, profileKey(acc.uid));
        setProfile(next);
        profileRef.current = next;
        window.dispatchEvent(new CustomEvent('cm:profile-swapped'));
      }
      setCloudSeen(acc.uid, merged.updatedAt);
      setCloudUnread(acc.uid, false);
      setSync('saved');
      setLastSync(Date.now());
    } catch (e) {
      if (accountRef.current?.uid !== acc.uid) return;
      setSync('error');
      // bağlantı gelince tekrar dene
      if (!syncTimerRef.current) syncTimerRef.current = window.setTimeout(() => cloudSaveNow(), 30000);
    }
  }, []);

  /** Eşitlemeler sırayla yürür */
  const cloudSaveNow = useCallback(() => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    return (syncChainRef.current = syncChainRef.current.then(syncCloud));
  }, [syncCloud]);

  const scheduleCloudSave = useCallback(() => {
    if (!accountRef.current) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => cloudSaveNow(), 1500);
  }, [cloudSaveNow]);

  const updateProfile = useCallback(
    (fn: (p: Profile) => Profile) => {
      setProfile((prev) => {
        const next = { ...fn(prev), updatedAt: Date.now() };
        saveProfile(next, profileKeyRef.current);
        profileRef.current = next;
        return next;
      });
      scheduleCloudSave();
    },
    [scheduleCloudSave]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  }, []);

  // Skinleri motora uygula
  const applyEquipped = useCallback((p: Profile, previewPieces?: string, previewBoard?: string) => {
    const pieces = PIECE_SKINS.find((s) => s.id === (previewPieces || p.equippedPieces)) || PIECE_SKINS[0];
    const board = BOARD_SKINS.find((s) => s.id === (previewBoard || p.equippedBoards)) || BOARD_SKINS[0];
    api().applySkin?.({ pieces, board });
    setMusicTheme(musicThemeForBoard(board.id));
  }, []);

  /** Hesapla giriş yapıldığında (ya da kayıtlı oturum açılışta geri yüklendiğinde) profili hesaba geçirir */
  const activateAccount = useCallback(
    (acc: Account, importGuest = false) => {
      accountRef.current = acc;
      setAccount(acc);
      const key = profileKey(acc.uid);
      profileKeyRef.current = key;
      const local = hasLocalProfile(key) ? loadProfile(key) : null;
      let base: Profile;
      if (importGuest) {
        base = { ...loadProfile(), updatedAt: Date.now() };
        // misafir ilerlemesi hesaba taşındı, bu bilgisayardaki misafir profili sıfırdan başlar
        saveProfile(defaultProfile());
      } else {
        base = local || defaultProfile();
      }
      base = { ...base, name: acc.username };
      saveProfile(base, key);
      setProfile(base);
      profileRef.current = base;
      applyEquipped(base);
      if (!local && !importGuest) setCloudUnread(acc.uid, true);
      cloudSaveNow();
    },
    [applyEquipped, cloudSaveNow]
  );

  /** Çıkış yapıldığında misafir profiline döner */
  const activateGuest = useCallback(() => {
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = null;
    accountRef.current = null;
    setAccount(null);
    profileKeyRef.current = profileKey(null);
    const g = loadProfile();
    setProfile(g);
    profileRef.current = g;
    applyEquipped(g);
    setSync('idle');
    setLastSync(null);
  }, [applyEquipped]);

  // Hesap sistemini yükle ve oturumu dinle
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let cancelled = false;
    const fallback = window.setTimeout(() => setAuthKnown(true), 6000);
    import('./game/account')
      .then((mod) => {
        if (cancelled) return;
        acctModRef.current = mod;
        setAcctMod(mod);
        let first = true;
        unsub = mod.watchAccount((acc) => {
          if (registeringRef.current) return;
          const cur = accountRef.current;
          if (acc && (!cur || cur.uid !== acc.uid)) activateAccount(acc);
          else if (!acc && cur) activateGuest();
          if (first) {
            first = false;
            window.clearTimeout(fallback);
            setAuthKnown(true);
          }
        });
      })
      .catch((e) => {
        window.clearTimeout(fallback);
        setAcctModError('Hesap sistemi yüklenemedi: ' + String(e?.message || e));
        setAuthKnown(true);
      });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [activateAccount, activateGuest]);

  // Bulut profili gelince skinleri uygula
  useEffect(() => {
    const on = () => applyEquipped(profileRef.current);
    window.addEventListener('cm:profile-swapped', on);
    return () => window.removeEventListener('cm:profile-swapped', on);
  }, [applyEquipped]);

  // Kapanırken bekleyen kaydı gönder
  useEffect(() => {
    const on = () => {
      if (syncTimerRef.current) cloudSaveNow();
    };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [cloudSaveNow]);

  // Motor ve oturum hazır olunca: hesap ya da hatırlanan misafir → menü, değilse giriş ekranı
  useEffect(() => {
    if (!engineReady || !authKnown || screenRef.current !== 'loading') return;
    if (accountRef.current || localStorage.getItem('cm_guest_mode') === '1') setScreen('menu');
    else {
      setAuthBack(false);
      setScreen('auth');
    }
  }, [engineReady, authKnown]);

  // Motoru başlat
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    initCathedralMate();
  }, []);

  // Ayarlar
  useEffect(() => {
    setSoundEnabled(profile.settings.sound);
    setVolume(profile.settings.volume);
    api().setAnimSpeed?.(profile.settings.animSpeed);
    api().setGraphicsQuality?.(profile.settings.gfx);
    api().setSmoothMode?.(profile.settings.smooth !== false);
    api().setAtmosphere?.(profile.settings.atmosphere !== false);
    api().setVenue?.(profile.settings.venue || 'cathedral');
    setSpatialSound(profile.settings.sound3d !== false);
    setLanguage(profile.settings.lang === 'en' ? 'en' : 'tr');
    setMusicVolume(profile.settings.musicVolume ?? 0.5);
    setMusicEnabled(profile.settings.music !== false);
  }, [profile.settings, engineReady]);

  // Müzik: tarayıcı ses bağlamı ilk tıklamada açılabilir, o an başlat
  useEffect(() => {
    (window as unknown as { __cmMusic?: () => unknown }).__cmMusic = musicState;
    const kick = () => kickMusic();
    window.addEventListener('pointerdown', kick);
    window.addEventListener('keydown', kick);
    return () => {
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('keydown', kick);
    };
  }, []);

  // Motor olayları
  useEffect(() => {
    const onReady = () => {
      applyEquipped(profileRef.current);
      setEngineReady(true);
    };
    const onMove = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (screenRef.current !== 'game') return;
      setMoves((prev) => {
        const next = prev.slice(0, Math.max(0, d.ply - 1));
        next.push({ san: d.san, color: d.color, capturedType: d.capturedType });
        return next;
      });
      const co = clockOnRef.current;
      if (co && co.inc > 0 && !onlineRef.current && (d.color === 'w' || d.color === 'b') && d.ply > 2) clockRef.current[d.color as 'w' | 'b'] += co.inc * 1000;
      if (botRef.current.id !== 'hotseat') {
        if (d.color !== playerColorRef.current && d.capturedType === 'queen') lostQueenRef.current = true;
        if (d.color === playerColorRef.current) {
          const fresh = newOnes(profileRef.current, moveAchievements(d));
          if (fresh.length) {
            updateProfile((prev) => grant(prev, fresh));
            showToast(`Başarım açıldı: ${fresh.map((a) => `${a.icon} ${a.name}`).join(', ')} (+${fresh.reduce((n, a) => n + a.reward, 0)} altın)`);
            play('coin');
          }
        }
      }
      const sess = onlineRef.current;
      if (sess && !sess.spectator && onlineModRef.current && d.color === sess.color && drawOfferRef.current && !drawOfferRef.current.mine) {
        // rakibin teklifine hamleyle cevap vermek teklifi reddetmektir
        onlineModRef.current.clearOffer(sess.code);
      }
      if (sess && !sess.spectator && takebackReqRef.current && onlineModRef.current) {
        // yeni bir hamle bekleyen geri alma isteğini geçersiz kılar
        onlineModRef.current.clearTakeback(sess.code);
      }
      if (sess && !sess.spectator && onlineModRef.current && d.color === sess.color) {
        onlineModRef.current
          .sendMove(sess.code, d.ply - 1, sess.uid, [d.from.r, d.from.c], [d.to.r, d.to.c], d.promotionType, d.spell || null)
          .catch(() => setMpError('Hamle gönderilemedi. İnternet bağlantını kontrol et.'));
      }
      if (d.san.includes('#') || d.san.includes('+')) return; // şah sesi ayrıca çalınır
      const pan = panFor(d.to.c, playerColorRef.current);
      if (d.promotion) play('promote', pan);
      else if (d.capture) play('capture', pan);
      else if (d.castle) play('castle', pan);
      else play('move', pan);
    };
    const onUndo = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setMoves((prev) => prev.slice(0, d.ply));
    };
    const onThinking = (e: Event) => setThinking(Boolean((e as CustomEvent).detail?.thinking));
    const onCheck = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (screenRef.current !== 'game') return;
      if (d.inCheck) {
        setCheck({ color: d.color, escapeMoves: d.escapeMoves });
        setCheckFlash((n) => n + 1);
        play('check');
      } else {
        setCheck(null);
      }
    };
    const onGameOver = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (screenRef.current !== 'game') return;
      if (resultHandledRef.current === gameIdRef.current) return;
      resultHandledRef.current = gameIdRef.current;
      setCheck(null);
      setThinking(false);
      setPromo(null);
      const pc = playerColorRef.current;
      const b = botRef.current;
      if (b.id === 'hotseat' || onlineRef.current?.spectator) {
        // Aynı ekranda iki kişi ya da izleyici: altın, puan ve istatistik yok
        setResult({
          outcome: d.result === 'draw' ? 'draw' : 'win',
          winner: d.result,
          reason: d.reason,
          gold: 0,
          ratingDelta: 0,
          newRating: profileRef.current.rating,
          firstWin: false,
          assisted: false
        });
        const hg = gameIdRef.current;
        window.setTimeout(
          () => {
            if (gameIdRef.current !== hg) return;
            setShowResult(true);
            play(d.result === 'draw' ? 'draw' : 'win');
          },
          d.reason === 'checkmate' ? mateDelay(profileRef.current.settings.animSpeed) : d.reason === 'resign' ? 200 : 900
        );
        return;
      }
      const outcome: GameResult['outcome'] = d.result === 'draw' ? 'draw' : d.result === pc ? 'win' : 'loss';
      const p = profileRef.current;
      const prevBot = p.bots[b.id] || { wins: 0, losses: 0, draws: 0 };
      const firstWin = outcome === 'win' && prevBot.wins === 0 && b.id !== 'online';
      const assisted = assistRef.current;
      let gold = 0;
      const online = b.id === 'online';
      if (online) {
        if (outcome === 'win') gold = d.ply >= 6 || d.reason === 'checkmate' ? ONLINE_WIN_REWARD : 10;
        else if (outcome === 'draw') gold = ONLINE_DRAW_REWARD;
        else if (d.reason !== 'resign' && d.ply >= 10) gold = LOSS_REWARD;
        const sess = onlineRef.current;
        if (sess && onlineModRef.current) onlineModRef.current.sendResult(sess.code, sess.uid, d.result, d.reason);
      } else if (outcome === 'win') gold = b.reward * (firstWin ? FIRST_WIN_MULTIPLIER : 1);
      else if (outcome === 'draw') gold = Math.round(b.reward * DRAW_REWARD_RATIO);
      else if (d.reason !== 'resign' && d.ply >= 10) gold = LOSS_REWARD;
      if (assisted && outcome !== 'loss') gold = Math.round(gold * ASSIST_PENALTY);
      const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
      // Büyücü Düellosu satranç puanını etkilemez
      const custom = Boolean(customRef.current);
      if (custom) gold = 0;
      // Katedral Mührü: zafer seferi ilerletir, yenilgi ya da beraberlik bitirir
      const seal = sealMatchRef.current;
      let sealNote: string | undefined;
      let sealDone = false;
      if (seal) {
        sealMatchRef.current = null;
        if (outcome === 'win') {
          gold = sealGold(seal, seal.round);
          const next: SealRun = { ...seal, round: seal.round + 1, gold: seal.gold + gold, offer: null };
          if (next.round >= runRounds(seal)) {
            sealDone = true;
            gold += runBonus(seal);
            putRun(null, Boolean(seal.day));
            sealNote = `Mühür kırıldı! ${runRounds(seal)} maçın hepsini kazandın. Sefer bonusu: ${runBonus(seal)} altın.`;
          } else {
            next.offer = offerRunes(next);
            putRun(next, Boolean(seal.day));
            sealNote = `${seal.round + 1}. maç kazanıldı. Sıradaki maçtan önce yeni bir rün seç.`;
          }
        } else {
          putRun(null, Boolean(seal.day));
          sealNote = `Sefer ${seal.round + 1}. maçta sona erdi. ${seal.round} zafer, toplam ${seal.gold} altın.`;
        }
        const wins = seal.round + (outcome === 'win' ? 1 : 0);
        if (seal.day) updateProfile((prev) => (prev.dailySeal?.day === seal.day ? { ...prev, dailySeal: { day: prev.dailySeal!.day, wins } } : prev));
        else updateProfile((prev) => ({
          ...prev,
          seal: {
            best: Math.max(prev.seal?.best || 0, wins),
            runs: (prev.seal?.runs || 0) + (outcome !== 'win' || sealDone ? 1 : 0),
            done: (prev.seal?.done || 0) + (sealDone ? 1 : 0)
          }
        }));
      }
      const delta = modeOnRef.current !== 'classic' || custom ? 0 : eloDelta(p.rating, b.elo, score, p.games);
      const newRating = Math.max(100, p.rating + delta);
      // Hikâye ilerlemesi
      const sc = storyRef.current;
      let storyNote: string | undefined;
      let storyBonus = 0;
      let storyUnlock: { pieces: string; board: string } | null = null;
      let storyProgress: [string, number] | null = null;
      if (sc) {
        const realm = STORY[sc.realm];
        const th = THEMES.find((t) => t.id === realm.themeId);
        const had = p.story?.[realm.themeId] || 0;
        const last = sc.idx === realm.opponents.length - 1;
        if (outcome === 'win') {
          storyProgress = [realm.themeId, Math.max(had, sc.idx + 1)];
          if (last && had < realm.opponents.length && th) {
            storyBonus = realm.reward;
            storyUnlock = { pieces: th.pieces, board: th.board };
            storyNote = `${realm.outro} ${th.name} teması ve ${realm.reward} bonus altın senin!`;
          } else if (!last) storyNote = `Sıradaki rakip açıldı: ${realm.opponents[sc.idx + 1].name}.`;
          else storyNote = realm.outro;
        } else storyNote = `${b.name} bu sefer kazandı. Tekrar dene, büyücü.`;
      }
      // Başarımlar: bu maçın sonucu işlenmiş profile göre
      const mateWin = outcome === 'win' && d.reason === 'checkmate';
      const projected = {
        ...p,
        rating: newRating,
        games: p.games + 1,
        story: storyProgress ? { ...(p.story || {}), [storyProgress[0]]: storyProgress[1] } : p.story || {},
        feats: { mates: (p.feats?.mates || 0) + (mateWin ? 1 : 0) },
        bots: { ...p.bots, [b.id]: { ...prevBot, wins: prevBot.wins + (outcome === 'win' ? 1 : 0) } }
      };
      // İpucu/geri al kullanılan maçta beceri başarımları verilmez; online'da erken teslim/terk edilen maç
      // (6 yarım hamleden kısa, mat değil) zafer başarımı saymaz (altın kuralıyla aynı)
      const shortOnline = online && outcome === 'win' && d.ply < 6 && d.reason !== 'checkmate';
      const skillIds = new Set(['quick-mate', 'queen-safe', 'clock-win']);
      const earned = newOnes(
        p,
        gameAchievements(projected, {
          outcome,
          reason: d.reason,
          botId: b.id,
          ply: d.ply,
          clock: Boolean(clockOnRef.current),
          lostQueen: lostQueenRef.current
        })
          .concat(modeOnRef.current === 'duel' && outcome === 'win' ? ['duel-win'] : [])
          .concat(['chess960', 'koth', 'atomic', 'fog'].includes(modeOnRef.current) && outcome === 'win' && b.id !== 'hotseat' ? ['variant-win'] : [])
          .filter((id) => !(assisted && skillIds.has(id)) && !(shortOnline && (id === 'first-win' || id === 'online-win')))
          .filter(() => !custom)
          .concat(sealDone && !seal?.day ? ['seal-run'] : [])
      );
      const achGold = earned.reduce((n, a) => n + a.reward, 0);
      const classic = modeOnRef.current === 'classic' && !custom && !seal;
      const uci = classic ? historyToUci(api().getHistory?.().positions || []) : '';
      const now = Date.now();
      // Maç arşivi: Ayna Rakip oyuncunun açılışlarını ve tarzını buradan öğrenir
      const archived: ArchivedGame[] = classic && d.ply >= 10 ? [{ m: uci, c: pc, t: now }] : [];
      // Zafer Vitrayı: standart satrançta kazanılan maç katedralin penceresine takılır
      let vitray: { map: Profile['vitray']; key: string } | null = null;
      if (outcome === 'win' && classic && (d.ply >= 6 || mateWin)) {
        const entry: VitrayEntry = { m: uci, c: pc, o: b.name, e: online ? 0 : b.elo, r: d.reason, t: now };
        if (replayGame(entry)) vitray = addVitray(p.vitray, entry);
      }
      updateProfile((prev) => grant({
        ...prev,
        vitray: vitray ? vitray.map : prev.vitray,
        archive: mergeArchives(archived, prev.archive),
        feats: { mates: (prev.feats?.mates || 0) + (mateWin ? 1 : 0) },
        gold: prev.gold + gold + storyBonus,
        story: storyProgress ? { ...(prev.story || {}), [storyProgress[0]]: storyProgress[1] } : prev.story || {},
        ownedPieces: storyUnlock && !prev.ownedPieces.includes(storyUnlock.pieces) ? [...prev.ownedPieces, storyUnlock.pieces] : prev.ownedPieces,
        ownedBoards: storyUnlock && !prev.ownedBoards.includes(storyUnlock.board) ? [...prev.ownedBoards, storyUnlock.board] : prev.ownedBoards,
        rating: newRating,
        peakRating: Math.max(prev.peakRating, newRating),
        games: prev.games + 1,
        wins: prev.wins + (outcome === 'win' ? 1 : 0),
        losses: prev.losses + (outcome === 'loss' ? 1 : 0),
        draws: prev.draws + (outcome === 'draw' ? 1 : 0),
        bots: {
          ...prev.bots,
          [b.id]: {
            wins: prevBot.wins + (outcome === 'win' ? 1 : 0),
            losses: prevBot.losses + (outcome === 'loss' ? 1 : 0),
            draws: prevBot.draws + (outcome === 'draw' ? 1 : 0)
          }
        }
      }, earned));
      setOppOffline(null);
      setResult({
        outcome,
        winner: d.result,
        reason: d.reason,
        gold: gold + storyBonus + achGold,
        storyNote: sealNote || storyNote,
        ratingDelta: newRating - p.rating,
        newRating,
        firstWin: firstWin && !online && !seal,
        assisted,
        achievements: earned,
        vitray: vitray?.key
      });
      const delay = d.reason === 'checkmate' ? mateDelay(profileRef.current.settings.animSpeed) : d.reason === 'resign' ? 200 : 900;
      const gid = gameIdRef.current;
      const openResult = () => {
        if (gameIdRef.current !== gid) return;
        setShowResult(true);
        play(outcome === 'win' ? 'win' : outcome === 'loss' ? 'lose' : 'draw');
        if (gold > 0) window.setTimeout(() => play('coin'), 700);
      };
      window.setTimeout(() => {
        if (gameIdRef.current !== gid) return;
        const st = profileRef.current.settings;
        const calm = st.animSpeed === 'instant' || st.vitrayScene === false || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!vitray || calm || !api().focusVitray?.(vitray.key, 1.8, 0, window.innerHeight * 0.2)) return openResult();
        api().revealVitray?.(vitray.key, 4);
        play('promote');
        let over = false;
        const finish = () => {
          if (over) return;
          over = true;
          window.clearInterval(watch);
          if (gameIdRef.current !== gid) return;
          api().finishVitray?.();
          api().focusBoard?.();
          setCeremony(null);
          openResult();
        };
        setCeremony({ opp: b.name, finish });
        // Süreyi saat değil motor belirler: yavaş cihazda kamera varmadan tören bitmesin
        const t0 = performance.now();
        let doneAt = 0;
        const watch = window.setInterval(() => {
          const now = performance.now();
          if (!doneAt && !api().getVitrayState?.()?.revealing) doneAt = now;
          if ((doneAt && now - doneAt > CEREMONY_HOLD_MS) || now - t0 > CEREMONY_MAX_MS) finish();
        }, 150);
      }, delay);
    };
    window.addEventListener('cm:ready', onReady);
    window.addEventListener('cm:move', onMove);
    window.addEventListener('cm:undo', onUndo);
    window.addEventListener('cm:thinking', onThinking);
    window.addEventListener('cm:check', onCheck);
    window.addEventListener('cm:gameover', onGameOver);
    const onPromo = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (screenRef.current !== 'game' && screenRef.current !== 'puzzle') return;
      setPromo({ color: d.color === 'b' ? 'b' : 'w' });
      play('click');
    };
    window.addEventListener('cm:promotion-request', onPromo);
    return () => {
      window.removeEventListener('cm:promotion-request', onPromo);
      window.removeEventListener('cm:ready', onReady);
      window.removeEventListener('cm:move', onMove);
      window.removeEventListener('cm:undo', onUndo);
      window.removeEventListener('cm:thinking', onThinking);
      window.removeEventListener('cm:check', onCheck);
      window.removeEventListener('cm:gameover', onGameOver);
    };
  }, [applyEquipped, updateProfile, showToast]);

  // Zafer töreni herhangi bir tuşla geçilir
  useEffect(() => {
    if (!ceremony) return;
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      ceremony.finish();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [ceremony]);

  // Vitrayları pencerelere tak
  useEffect(() => {
    if (engineReady) api().setVitrays?.(profile.vitray);
  }, [engineReady, profile.vitray]);
  // Kazanılan emanetleri katedrale koy
  useEffect(() => {
    if (engineReady) api().setRelics?.(profile.masters);
  }, [engineReady, profile.masters]);

  // Altın sayacı animasyonu
  useEffect(() => {
    if (!showResult || !result || result.gold <= 0) {
      setGoldAnim(0);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const u = Math.min(1, (t - start) / 1200);
      setGoldAnim(Math.round(result.gold * (1 - Math.pow(1 - u, 3))));
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showResult, result]);

  // Satranç saati: sıradaki tarafın süresi akar (iki taraf da ilk hamlesini yaptıktan sonra)
  useEffect(() => {
    if (!clockOn || screen !== 'game' || result) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      const sess = onlineRef.current;
      if (sess && sess.clock && onlineModRef.current) {
        // Online: süreler sunucu zamanlı hamle kayıtlarından hesaplanır, iki oyuncuda da aynı çıkar.
        // Her iki tarafın ilk hamlesi süreden yemez; artış 3. yarım hamleden itibaren eklenir.
        const ts = sess.ts;
        const base = sess.clock.base * 60000;
        const inc = sess.clock.inc * 1000;
        const left = { w: base, b: base };
        let n = 0;
        while (n < ts.length && typeof ts[n] === 'number') n++;
        for (let i = 2; i < n; i++) {
          const side = i % 2 === 0 ? 'w' : 'b';
          left[side] -= ts[i] - ts[i - 1];
          left[side] += inc;
        }
        const st = api().getGameState?.();
        if (!st || !st.gameActive || st.gameOver) return;
        const toMove: 'w' | 'b' = n % 2 === 0 ? 'w' : 'b';
        if (n >= 2) left[toMove] -= onlineModRef.current.serverNow() - ts[n - 1];
        clockRef.current = { w: Math.max(0, left.w), b: Math.max(0, left.b) };
        setClockView({ ...clockRef.current });
        // Süre bitti: süresi biten kendi saatini hemen, rakip ise 1,5 sn gecikme payıyla bildirir
        const grace = toMove === sess.color ? 0 : 1500;
        if (n >= 2 && left[toMove] <= -grace && st.currentTurn === toMove) {
          window.clearInterval(id);
          const opp = toMove === 'w' ? 'b' : 'w';
          const oppCanMate = st.cells.some((row) => row.some((p) => p && p.color === opp && p.type !== 'king'));
          api().endGameRemote?.({ result: oppCanMate ? opp : 'draw', reason: 'timeout' });
        }
        return;
      }
      const st = api().getGameState?.();
      if (!st || !st.gameActive || st.gameOver || st.ply < 2 || st.animating) return;
      const side = st.currentTurn;
      const c = clockRef.current;
      c[side] = Math.max(0, c[side] - dt);
      setClockView({ w: c.w, b: c.b });
      if (c[side] <= 0) {
        window.clearInterval(id);
        const opp = side === 'w' ? 'b' : 'w';
        // Süresi biten taraf kaybeder; rakibin mat edecek taşı yoksa berabere
        const oppCanMate = st.cells.some((row) => row.some((p) => p && p.color === opp && p.type !== 'king'));
        api().endGameRemote?.({ result: oppCanMate ? opp : 'draw', reason: 'timeout' });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [clockOn, screen, result]);

  // Tahta koordinatları
  useEffect(() => {
    if (engineReady) api().setCoordinates?.(profile.settings.coords !== false);
  }, [engineReady, profile.settings.coords]);

  // Parlak hamle (!!) canlı tespiti: oyuncunun hamlesi bir taş fedasıysa, önce ve sonra pozisyonu değerlendir
  const brilliantSeqRef = useRef(0);
  useEffect(() => {
    if (screen !== 'game' || modeOn !== 'classic' || isOnline || moves.length === 0 || customRef.current) return;
    const h = api().getHistory?.();
    if (!h || !h.positions.length) return;
    const last = h.positions[h.positions.length - 1];
    const mv = last.move as unknown as { fromR: number; fromC: number; toR: number; toC: number; color: 'w' | 'b' };
    const mine = botRef.current.id === 'hotseat' || mv.color === playerColorRef.current;
    if (!mine) return;
    const seq = ++brilliantSeqRef.current;
    let cancelled = false;
    (async () => {
      const { legalMoveList } = await import('./game/chessAI.js');
      const legalAfter = (cells: unknown, turn: 'w' | 'b') => legalMoveList(cells, turn, null);
      if (!isSacrifice(last, mv, legalAfter)) return;
      const runner = createRunner();
      try {
        const before = await runner.run({ cells: last.cells, turn: last.turn, ep: last.ep }, 500);
        const after = await runner.run(h.final, 500);
        if (cancelled || seq !== brilliantSeqRef.current || !before || !after) return;
        const sgn = mv.color === 'w' ? 1 : -1;
        const b = clampEval(before.score);
        const a = clampEval(after.score);
        const loss = Math.max(0, sgn * (b - a));
        if (!isBrilliant(loss, true, winPercent(sgn * b), winPercent(sgn * a))) return;
        api().runeBurst?.(mv.toR, mv.toC);
        play('promote');
        showToast('!! Parlak hamle: cesur bir feda!');
        const earned = newOnes(profileRef.current, ['brilliant']);
        if (earned.length) updateProfile((prev) => grant(prev, earned));
      } finally {
        runner.dispose();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [moves.length, screen, modeOn, isOnline]);

  // Açılış adı: her hamleden sonra pozisyonu açılış kitabında ara (Chess960 ve diğer varyantlarda yok)
  useEffect(() => {
    if (screen !== 'game' || (modeOn !== 'classic' && modeOn !== 'duel')) {
      setOpening(null);
      return;
    }
    if (moves.length === 0) {
      setOpening(null);
      return;
    }
    if (moves.length > 40) return;
    let alive = true;
    loadOpenings().then(() => {
      if (!alive) return;
      const g = api().getGameState?.();
      if (!g || !g.cells) return;
      const found = openingAt(g.cells, g.currentTurn === 'b' ? 'b' : 'w');
      // İngilizce arayüzde Lichess'in özgün (İngilizce) açılış adı gösterilir
      if (found) setOpening(getLanguage() === 'en' ? { ...found, name: found.original } : found);
      else if (moves.length <= 1) setOpening(null);
    });
    return () => {
      alive = false;
    };
  }, [moves.length, screen, modeOn]);

  // Canlı değerlendirme çubuğu: her hamleden sonra konumu arka planda değerlendirir
  const evalBarOn = Boolean(profile.settings.evalBar) && screen === 'game' && !isOnline && !specialMode;
  useEffect(() => {
    if (!evalBarOn) return;
    const seq = ++evalSeqRef.current;
    const t = window.setTimeout(() => {
      const h = api().getHistory?.();
      if (!h) return;
      if (!evalRunnerRef.current) evalRunnerRef.current = createRunner();
      evalRunnerRef.current.run(h.final, 450).then((r) => {
        if (r && evalSeqRef.current === seq) setEvalNow({ score: r.score, mate: r.mate });
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [evalBarOn, moves.length]);
  useEffect(() => {
    if (!evalBarOn && evalRunnerRef.current) {
      evalRunnerRef.current.dispose();
      evalRunnerRef.current = null;
    }
  }, [evalBarOn]);

  // Yeni sürüm bildirimi (GitHub Releases)
  useEffect(() => {
    let alive = true;
    fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j && typeof j.tag_name === 'string' && isNewerVersion(j.tag_name, APP_VERSION)) {
          setUpdate({ tag: j.tag_name, url: typeof j.html_url === 'string' ? j.html_url : 'https://github.com/berkelmali/3D-Chess/releases' });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Online: ping ve bağlantı durumu (oyuncular için; izleyici yalnızca bağlantı durumunu görür)
  const onlineActive = screen === 'game' && isOnline && !result;
  useEffect(() => {
    if (!onlineActive) return;
    const mod = onlineModRef.current;
    const sess = onlineRef.current;
    if (!mod || !sess) return;
    let alive = true;
    const unsubConn = mod.watchConnected((on) => alive && setNetDown(!on));
    const measure = () => {
      if (sess.spectator || onlineRef.current !== sess) return;
      mod.measurePing(sess.code, sess.uid).then(
        (ms) => alive && setPing(ms),
        () => alive && setPing(null)
      );
    };
    measure();
    const id = window.setInterval(measure, 8000);
    return () => {
      alive = false;
      window.clearInterval(id);
      unsubConn();
      setNetDown(false);
    };
  }, [onlineActive]);

  // Arkadaşlar: hesapla giriş yapılmışsa çevrimiçi durumu yayınlanır, arkadaşlar ve davetler dinlenir
  const accountUid = account?.uid || null;
  const accountName = account?.username || '';
  useEffect(() => {
    if (!accountUid) {
      setFriends([]);
      setInvites([]);
      return;
    }
    let alive = true;
    const unsubs: (() => void)[] = [];
    const statusUnsubs = new Map<string, () => void>();
    const online = new Map<string, boolean>();
    let list: { uid: string; name: string }[] = [];
    const publish = () => alive && setFriends(list.map((f) => ({ ...f, on: Boolean(online.get(f.uid)) })));
    loadOnline()
      .then(async (mod) => {
        if (!alive) return;
        unsubs.push(await mod.goOnline(accountName));
        unsubs.push(
          mod.watchFriends(accountUid, (l) => {
            list = l;
            for (const [k, u] of statusUnsubs) {
              if (!l.some((f) => f.uid === k)) {
                u();
                statusUnsubs.delete(k);
                online.delete(k);
              }
            }
            for (const f of l) {
              if (statusUnsubs.has(f.uid)) continue;
              statusUnsubs.set(
                f.uid,
                mod.watchStatus(f.uid, (st) => {
                  online.set(f.uid, Boolean(st && st.on));
                  publish();
                })
              );
            }
            publish();
          })
        );
        unsubs.push(
          mod.watchInvites(accountUid, (l) => {
            // 10 dakikadan eski davetler gösterilmez
            const now = mod.serverNow();
            alive && setInvites(l.filter((i) => typeof i.ts === 'number' && now - i.ts < 10 * 60000));
          })
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
      unsubs.forEach((u) => u());
      statusUnsubs.forEach((u) => u());
    };
  }, [accountUid]);

  // Davet bağlantısı (cathedralmate://join/KOD): uygulama açılışında adres çubuğunda ya da sonradan olay olarak gelir
  const pendingJoinRef = useRef<string | null>(null);
  useEffect(() => {
    const take = (raw: string) => {
      const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length === 5) {
        pendingJoinRef.current = code;
        setDeepTick((t) => t + 1);
      }
    };
    const m = /join=([A-Za-z0-9]{5})/.exec(window.location.hash || '');
    if (m) take(m[1]);
    const onLink = (e: Event) => take(String((e as CustomEvent).detail || ''));
    window.addEventListener('cm:deeplink', onLink);
    return () => window.removeEventListener('cm:deeplink', onLink);
  }, []);
  const [deepTick, setDeepTick] = useState(0);
  useEffect(() => {
    const code = pendingJoinRef.current;
    if (!code || screen === 'auth' || screen === 'loading') return;
    if (screen === 'game' && onlineRef.current && !result) {
      showToast(`Davet geldi (${code}). Önce mevcut maçını bitir.`);
      pendingJoinRef.current = null;
      return;
    }
    pendingJoinRef.current = null;
    setScreen('multiplayer');
    setMpView('home');
    setJoinInput(code);
    joinOnlineRoom(code);
  }, [deepTick, screen]);

  // Online: rakip bağlantısı koparsa 60 sn sonra maç bizim olur
  useEffect(() => {
    if (oppOffline === null) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowTick(t);
      const sess = onlineRef.current;
      if (t - oppOffline >= 60000 && sess && onlineModRef.current) {
        window.clearInterval(id);
        onlineModRef.current.sendResult(sess.code, sess.uid, sess.color, 'abandon');
        api().endGameRemote?.({ result: sess.color, reason: 'abandon' });
        setOppOffline(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [oppOffline]);

  // Hamle listesi otomatik kaydırma
  useEffect(() => {
    const el = moveListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves]);

  // ---------------------------------------------------------------------------
  // Eylemler
  // ---------------------------------------------------------------------------
  const cleanupOnline = () => {
    const sess = onlineRef.current;
    onlineRef.current = null;
    setOppOffline(null);
    if (!sess) return;
    sess.unsubs.forEach((u) => {
      try {
        u();
      } catch (e) {}
    });
    if (onlineModRef.current && sess.code) {
      if (sess.spectator) onlineModRef.current.leaveSpectate(sess.code, sess.uid);
      else onlineModRef.current.leaveRoom(sess.code, sess.uid);
    }
    setChatBubbles([]);
    setTakebackReq(null);
    setPing(null);
  };

  const goMenu = () => {
    play('click');
    if ((onlineRef.current || sealMatchRef.current) && screenRef.current === 'game' && !result) {
      // online maçtan ya da Katedral Mührü maçından çıkmak teslim olmak sayılır
      api().resign?.();
    }
    cleanupOnline();
    setMpView('home');
    setCeremony(null);
    setShowResult(false);
    setResult(null);
    setCheck(null);
    setConfirmResign(false);
    setThinking(false);
    setPromo(null);
    setAnalysis(null);
    setClockOn(null);
    setStoryCtx(null);
    storyRef.current = null;
    setPz(null);
    setEvalNow(null);
    evalSeqRef.current++;
    analysisSeqRef.current++;
    gameIdRef.current++;
    applyEquipped(profileRef.current);
    api().enterMenu?.('menu');
    api().toggleUI?.(false);
    setScreen('menu');
  };

  // Klavye: Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (promo) {
        api().resolvePromotion?.(null);
        setPromo(null);
      } else if (confirmResign) setConfirmResign(false);
      else if (screenRef.current === 'auth' && !authBack) return;
      else if (!['game', 'menu', 'loading'].includes(screenRef.current)) goMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const openScreen = (s: Screen) => {
    play('click');
    if (s === 'auth') setAuthBack(true);
    if (s === 'shop') api().enterMenu?.('shop');
    else if (screenRef.current === 'shop') api().enterMenu?.('menu');
    setScreen(s);
  };

  const startGame = (
    b: Bot = bot,
    choice: 'w' | 'b' | 'random' = colorChoice,
    online = false,
    story: { realm: number; idx: number } | null = null,
    custom: ImportedPosition | null = null
  ) => {
    if (!online) cleanupOnline();
    customRef.current = online || story ? null : custom;
    sealMatchRef.current = online || story ? null : sealPendingRef.current;
    sealPendingRef.current = null;
    setSealOn(Boolean(sealMatchRef.current));
    setSealHintsLeft(sealMatchRef.current ? sealHints(sealMatchRef.current) : 0);
    const hotseat = b.id === 'hotseat';
    const color: 'w' | 'b' = hotseat ? 'w' : choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    if (b.id === 'mirror') b = mirrorBot(profileRef.current, color === 'w' ? 'b' : 'w');
    const cfg = online ? onlineRef.current?.clock || null : CLOCKS.find((c) => c.id === profileRef.current.settings.clock);
    const clk = cfg && cfg.base > 0 ? { base: cfg.base, inc: cfg.inc } : null;
    setDrawOffer(null);
    lastOfferPlyRef.current = -10;
    setTakebackReq(null);
    lastTakebackPlyRef.current = -10;
    setChatOpen(false);
    setChatBubbles([]);
    setPing(null);
    setSpecCount(0);
    setRematch({ me: false, opp: false });
    clockRef.current = clk ? { w: clk.base * 60000, b: clk.base * 60000 } : { w: 0, b: 0 };
    setClockView({ ...clockRef.current });
    setClockOn(clk);
    setPromo(null);
    setAnalysis(null);
    analysisSeqRef.current++;
    gameIdRef.current++;
    // Canlı değerlendirme çubuğu açıkken bot maçları "yardımlı" sayılır
    assistRef.current = !online && !hotseat && Boolean(profileRef.current.settings.evalBar) && (Boolean(story) || modeChoiceRef.current === 'classic');
    const mode: GameMode = online ? (onlineRef.current?.mode === 'duel' ? 'duel' : 'classic') : story || custom ? 'classic' : modeChoiceRef.current;
    const duelGame = mode === 'duel';
    modeOnRef.current = mode;
    setModeOn(mode);
    setDuel(null);
    setStoryCtx(story);
    storyRef.current = story;
    setEvalNow(null);
    setBot(b);
    setPlayerColor(color);
    setMoves([]);
    lostQueenRef.current = false;
    setCardOpen(false);
    setCeremony(null);
    setCheck(null);
    setResult(null);
    setShowResult(false);
    setConfirmResign(false);
    setThinking(false);
    if (story) {
      const th = THEMES.find((t) => t.id === STORY[story.realm].themeId);
      applyEquipped(profileRef.current, th?.pieces, th?.board);
    } else applyEquipped(profileRef.current);
    setScreen('game');
    screenRef.current = 'game';
    botRef.current = b;
    playerColorRef.current = color;
    const variant = mode === 'duel' || mode === 'classic' ? 'standard' : mode;
    const cinematic = profileRef.current.settings.animSpeed === 'cinematic';
    startFenRef.current = null;
    if (customRef.current) {
      const cp = customRef.current;
      api().startPosition?.({ color, level: b.level, cinematic, hotseat, cells: cp.cells, turn: cp.turn, ep: cp.ep, halfmove: cp.halfmove, style: b.style || null });
      startFenRef.current = toFEN(cp.cells, cp.turn, cp.ep, undefined, cp.halfmove, cp.fullmove);
    } else {
      api().startGame?.({
        color,
        level: b.level,
        cinematic,
        online,
        hotseat,
        duel: duelGame,
        variant,
        style: b.style || null,
        spectator: Boolean(online && onlineRef.current?.spectator)
      });
      if (variant === 'chess960') {
        const g = api().getGameState?.();
        const vs = api().getVariantState?.();
        if (g && vs) startFenRef.current = toFEN(g.cells, 'w', null, { variant: 'chess960', castle: vs.castle || undefined }, 0, 1);
      }
    }
    play('start');
    if (sealMatchRef.current) {
      const sr = sealMatchRef.current;
      showToast(`${sr.day ? 'Günün Seferi' : 'Katedral Mührü'}: ${sr.round + 1}. maç / ${runRounds(sr)}${sr.runes.length ? ` • ${sr.runes.length} rün` : ''}`);
    } else if (customRef.current) showToast(customRef.current.source === 'pgn' ? `PGN yüklendi: ${customRef.current.plies} yarım hamleden sonra devam` : 'FEN pozisyonu yüklendi');
    if (mode !== 'classic' && mode !== 'duel') {
      const vs = api().getVariantState?.();
      const label = GAME_MODES.find((m) => m.id === mode)?.label || '';
      showToast(mode === 'chess960' && vs && typeof vs.variant960 === 'number' ? `${label}: dizilim #${vs.variant960}` : `Mod: ${label}`);
    }
  };

  // Büyücü Düellosu olayları
  useEffect(() => {
    const onDuel = (e: Event) => setDuel((e as CustomEvent).detail as DuelState);
    const onSpell = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (screenRef.current !== 'game') return;
      play(d.spell === 'freeze' ? 'freeze' : d.spell === 'shield' ? 'shield' : 'revive');
      const mine = botRef.current.id === 'hotseat' || d.color === playerColorRef.current;
      const who = botRef.current.id === 'hotseat' ? (d.color === 'w' ? 'Beyaz' : 'Siyah') : mine ? 'Sen' : botRef.current.name;
      const where = SQ(d.r, d.c);
      const suffix = who === 'Sen' ? 'n' : '';
      const what =
        d.spell === 'freeze'
          ? `${where} karesindeki taşı dondurdu${suffix}`
          : d.spell === 'shield'
          ? `${where} karesindeki taşa kalkan verdi${suffix}`
          : `${where} karesine bir piyon diriltti${suffix}`;
      showToast(`${d.name}: ${who} ${what}`);
    };
    const onBroken = () => {
      if (screenRef.current !== 'game') return;
      showToast('Büyü bozuldu: hiç hamle bırakmadığı için etkisini yitirdi');
    };
    const onBoom = () => {
      if (screenRef.current === 'game') play('boom');
    };
    window.addEventListener('cm:explosion', onBoom);
    const onPremove = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      if (screenRef.current !== 'game') return;
      if (d.failed) showToast('Sıraya aldığın hamle artık oynanamıyor, iptal edildi');
      else if (d.set) play('click');
    };
    window.addEventListener('cm:premove', onPremove);
    window.addEventListener('cm:duel', onDuel);
    window.addEventListener('cm:spell', onSpell);
    window.addEventListener('cm:spell-broken', onBroken);
    return () => {
      window.removeEventListener('cm:explosion', onBoom);
      window.removeEventListener('cm:premove', onPremove);
      window.removeEventListener('cm:duel', onDuel);
      window.removeEventListener('cm:spell', onSpell);
      window.removeEventListener('cm:spell-broken', onBroken);
    };
  }, [showToast]);

  const pickSpell = (id: SpellId) => {
    const ok = api().duelSelectSpell?.(id);
    play(ok ? 'click' : 'error');
  };

  // Büyü kısayolları: 1, 2, 3; Esc hedef seçimini iptal eder
  useEffect(() => {
    if (screen !== 'game' || !duelOn) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const sp = SPELLS.find((x) => x.key === e.key);
      if (sp) pickSpell(sp.id);
      else if (e.key === 'Escape' && duel?.targeting) api().duelSelectSpell?.(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------------------------------------------------------------------
  // Bulmacalar
  // ---------------------------------------------------------------------------
  const runPuzzle = (ctx: Omit<PuzzleCtx, 'mistakes' | 'hint' | 'revealed' | 'status' | 'idx' | 'reward' | 'note'>) => {
    cleanupOnline();
    const f = parseFen(ctx.puzzle.fen);
    setResult(null);
    setShowResult(false);
    setCheck(null);
    setPromo(null);
    setClockOn(null);
    setStoryCtx(null);
    storyRef.current = null;
    gameIdRef.current++;
    applyEquipped(profileRef.current);
    setPz({ ...ctx, mistakes: 0, hint: 0, revealed: false, status: 'play', idx: 0 });
    setScreen('puzzle');
    screenRef.current = 'puzzle';
    const ok = api().startPuzzle?.({ cells: f.cells, turn: f.turn, castling: f.castling, ep: f.ep, moves: ctx.puzzle.moves, alts: ctx.puzzle.alts, ask: ctx.master?.asks.map((a) => a.ply), color: ctx.master?.color });
    if (!ok) setPz((p) => (p ? { ...p, status: 'error' } : p));
    play('start');
  };

  const openDaily = () => {
    const key = dayKey();
    const { puzzle, weekday } = dailyPuzzle(key);
    const done = profileRef.current.puzzles?.days?.[key];
    runPuzzle({ puzzle, kind: 'daily', day: key, weekday, replay: Boolean(done) });
  };

  const startPractice = () => {
    const p = profileRef.current;
    const key = dayKey();
    const pick = practicePuzzle(p.rating, p.puzzles?.recent || [], dailyPuzzle(key).puzzle.id);
    runPuzzle({ puzzle: pick, kind: 'practice', day: key, weekday: 0, replay: false });
  };

  // ---- Kırık Cam ----
  const openCracks = () => {
    analysisSeqRef.current++;
    setAnalysis(null);
    setResult(null);
    setShowResult(false);
    setVitrayTab('cracks');
    api().enterMenu?.('menu');
    openScreen('vitray');
  };
  const solveCrack = (crack: Crack) => {
    const puzzle = crackPuzzle(crack);
    if (puzzle) runPuzzle({ puzzle, kind: 'crack', crack, day: dayKey(), weekday: 0, replay: crack.d > 0 });
  };

  // ---- Ölümsüz Maçlar ----
  const startMaster = (g: Master) =>
    runPuzzle({ puzzle: { id: g.id, fen: START_FEN, moves: g.m.split(' '), alts: g.alts, rating: 0, themes: [] }, kind: 'master', master: g, day: dayKey(), weekday: 0, replay: Boolean(profileRef.current.masters[g.id]) });
  const openMasterFilm = (g: Master) => {
    const positions = api().getHistory?.().positions as unknown as Film['positions'];
    const moves = masterMoves(g);
    if (positions?.length !== moves.length) return;
    play('click');
    setFilm({ positions, moves, scenes: g.scenes, white: g.white, black: g.black, ending: `${g.hero} kazandı`, playerColor: g.color });
    setScreen('film');
    screenRef.current = 'film';
  };

  // ---- Taktik Zindanı ----
  type RushState = { score: number; lives: number; endAt: number; rating: number; seen: string[]; over: boolean; reward?: number; best?: boolean };
  const [rush, setRush] = useState<RushState | null>(null);
  const rushRef = useRef<RushState | null>(null);
  rushRef.current = rush;
  const [rushNow, setRushNow] = useState(Date.now());
  const rushNextRef = useRef<number | null>(null);
  const nextRushPuzzle = (st: RushState) => {
    const pick = rushPuzzle(st.rating, st.seen);
    const upd = { ...st, seen: [...st.seen, pick.id] };
    setRush(upd);
    rushRef.current = upd;
    runPuzzle({ puzzle: pick, kind: 'rush', day: dayKey(), weekday: 0, replay: false });
  };
  const startRush = () => {
    if (rushNextRef.current) window.clearTimeout(rushNextRef.current);
    play('click');
    nextRushPuzzle({ score: 0, lives: RUSH_LIVES, endAt: Date.now() + RUSH_SECONDS * 1000, rating: RUSH_START_RATING, seen: [], over: false });
  };
  const endRush = (st: RushState) => {
    if (st.over) return;
    if (rushNextRef.current) window.clearTimeout(rushNextRef.current);
    const p = profileRef.current;
    const stats = p.puzzles;
    const best = st.score > (stats.rushBest || 0);
    const next = { ...stats, rushBest: Math.max(stats.rushBest || 0, st.score), rushRuns: (stats.rushRuns || 0) + 1, solved: stats.solved + st.score };
    const gold = st.score * RUSH_GOLD_PER;
    const earned = newOnes(p, [...(st.score >= 10 ? ['rush-10'] : []), ...puzzleAchievements({ ...p, puzzles: next })]);
    updateProfile((prev) => grant({ ...prev, gold: prev.gold + gold, puzzles: next }, earned));
    const achGold = earned.reduce((n, a) => n + a.reward, 0);
    if (earned.length) showToast(`Başarım açıldı: ${earned.map((a) => `${a.icon} ${a.name}`).join(', ')} (+${achGold} altın)`);
    const fin = { ...st, over: true, reward: gold + achGold, best };
    setRush(fin);
    rushRef.current = fin;
    play(st.score > 0 ? 'win' : 'lose');
  };
  // süre sayacı
  useEffect(() => {
    if (!rush || rush.over || screen !== 'puzzle') return;
    const t = window.setInterval(() => {
      setRushNow(Date.now());
      const cur = rushRef.current;
      if (cur && !cur.over && Date.now() >= cur.endAt) endRush(cur);
    }, 250);
    return () => window.clearInterval(t);
  });
  const rushSolved = () => {
    const st = rushRef.current;
    if (!st || st.over) return;
    const upd = { ...st, score: st.score + 1, rating: st.rating + RUSH_STEP };
    setRush(upd);
    rushRef.current = upd;
    play('coin');
    rushNextRef.current = window.setTimeout(() => {
      const cur = rushRef.current;
      if (cur && !cur.over && screenRef.current === 'puzzle') nextRushPuzzle(cur);
    }, 650);
  };
  const rushWrong = () => {
    const st = rushRef.current;
    if (!st || st.over) return;
    const upd = { ...st, lives: st.lives - 1, rating: Math.max(500, st.rating - 40) };
    setRush(upd);
    rushRef.current = upd;
    if (upd.lives <= 0) {
      endRush(upd);
      return;
    }
    rushNextRef.current = window.setTimeout(() => {
      const cur = rushRef.current;
      if (cur && !cur.over && screenRef.current === 'puzzle') nextRushPuzzle(cur);
    }, 800);
  };

  const onPuzzleHint = () => {
    const cur = pzRef.current;
    if (!cur || cur.status === 'solved' || cur.status === 'revealed') return;
    // ilk ipucu taşı, ikincisi hedef kareyi de gösterir
    const u = api().puzzleHint?.(cur.hint >= 1);
    if (!u) return play('error');
    play('click');
    setPz({ ...cur, hint: cur.hint + 1 });
    if (cur.master) return showToast('İpucu: oynaman gereken taş işaretlendi');
    showToast(cur.hint >= 1 ? 'İpucu: taş ve hedef kare işaretlendi' : 'İpucu: oynaman gereken taş işaretlendi. Tekrar basarsan hedef kare de görünür.');
  };

  const finishPuzzle = (cur: PuzzleCtx, revealed: boolean) => {
    const p = profileRef.current;
    const stats = p.puzzles || { streak: 0, best: 0, lastDaily: '', solved: 0, days: {}, recent: [] };
    const clean = !revealed && cur.mistakes === 0 && cur.hint === 0;
    let gold = 0;
    let note = '';
    let next = { ...stats, days: { ...stats.days }, recent: [...stats.recent] };
    if (cur.kind === 'daily' && !cur.replay) {
      if (revealed) {
        next.days[cur.day] = 'revealed';
        note = '';
      } else {
        const gap = next.lastDaily ? dayDiff(next.lastDaily, cur.day) : 99;
        const streak = gap === 0 ? next.streak : gap === 1 ? next.streak + 1 : 1;
        next = {
          ...next,
          streak,
          best: Math.max(next.best, streak),
          lastDaily: cur.day,
          solved: next.solved + 1
        };
        next.days[cur.day] = clean ? 'clean' : 'solved';
        gold = (clean ? DAILY_REWARD : Math.round(DAILY_REWARD / 2)) + Math.min(streak, 10) * DAILY_STREAK_BONUS;
        note = clean
          ? `Kusursuz çözüm! Serin ${streak} gün oldu.`
          : `Çözdün! Serin ${streak} gün oldu. Hatasız çözersen ödül iki katı.`;
      }
    } else if (cur.master) {
      gold = cur.replay ? 0 : MASTER_REWARD;
      note = cur.replay ? 'Yine başardın! Emanet zaten senindi.' : `${cur.master.hero} gibi oynadın. Emanet senin: ${cur.master.relic}.`;
    } else if (cur.kind === 'crack') {
      if (!revealed && !cur.replay) {
        next.solved += 1;
        gold = clean ? PRACTICE_REWARD : 0;
      }
      note = cur.replay ? 'Yine buldun! Bu cam zaten onarılmıştı.' : 'Doğru hamleyi buldun, cam onarıldı.';
    } else if (!revealed) {
      if (cur.kind === 'practice') {
        next.solved += 1;
        next.recent = [...next.recent, cur.puzzle.id].slice(-40);
        gold = clean ? PRACTICE_REWARD : 0;
      }
      note = cur.replay ? 'Çözdün! Bugünün ödülünü zaten almıştın.' : clean ? 'Kusursuz çözüm!' : 'Çözdün!';
    }
    const earned = newOnes(p, puzzleAchievements({ ...p, puzzles: next }));
    const fixed = cur.kind === 'crack' && !revealed ? cur.crack!.m : null;
    updateProfile((prev) =>
      grant({ ...prev, gold: prev.gold + gold, puzzles: next, cracks: fixed ? prev.cracks.map((k) => (k.m === fixed && !k.d ? { ...k, d: Date.now() } : k)) : prev.cracks, masters: cur.master && !cur.replay ? { ...prev.masters, [cur.master.id]: Date.now() } : prev.masters }, earned)
    );
    const achGold = earned.reduce((n, a) => n + a.reward, 0);
    if (earned.length) showToast(`Başarım açıldı: ${earned.map((a) => `${a.icon} ${a.name}`).join(', ')} (+${achGold} altın)`);
    setPz({ ...cur, status: revealed ? 'revealed' : 'solved', revealed, reward: gold + achGold, note });
    if (!revealed) {
      play('win');
      if (gold > 0) window.setTimeout(() => play('coin'), 700);
    }
  };

  const onPuzzleReveal = () => {
    const cur = pzRef.current;
    if (!cur || cur.status === 'solved' || cur.status === 'revealed') return;
    play('click');
    if (api().puzzleReveal?.()) {
      const upd = { ...cur, revealed: true };
      setPz(upd);
      finishPuzzle(upd, true);
    }
  };

  // Bulmaca olayları
  useEffect(() => {
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent).detail;
      const cur = pzRef.current;
      if (screenRef.current !== 'puzzle' || !cur) return;
      if (cur.revealed) {
        setPz({ ...cur, idx: d.idx });
        return;
      }
      if (d.solved) {
        if (cur.kind === 'rush') {
          setPz({ ...cur, idx: d.idx, status: 'solved', note: 'Doğru!' });
          rushSolved();
          return;
        }
        finishPuzzle({ ...cur, idx: d.idx }, false);
        return;
      }
      // oyuncunun doğru hamlesinden sonra (sıra rakipte) "Doğru!" yazar
      const right = cur.master ? cur.master.asks.some((a) => a.ply === d.idx - 1) : d.idx % 2 === 0;
      setPz({ ...cur, idx: d.idx, status: right ? 'correct' : 'play' });
    };
    const onWrong = () => {
      const cur = pzRef.current;
      if (screenRef.current !== 'puzzle' || !cur) return;
      play('error');
      const out = Boolean(cur.master) && cur.mistakes + 1 >= MASTER_LIVES;
      if (out) api().puzzleStop?.();
      setPz({ ...cur, mistakes: cur.mistakes + 1, status: out ? 'failed' : 'wrong' });
      if (cur.kind === 'rush') rushWrong();
    };
    const onPzError = () => {
      const cur = pzRef.current;
      if (cur) setPz({ ...cur, status: 'error' });
    };
    const onMoveSound = (e: Event) => {
      if (screenRef.current !== 'puzzle') return;
      const d = (e as CustomEvent).detail;
      const pan = panFor(d.to.c, playerColorRef.current);
      if (d.san.includes('+') || d.san.includes('#')) play('check', pan);
      else if (d.promotion) play('promote', pan);
      else if (d.capture) play('capture', pan);
      else if (d.castle) play('castle', pan);
      else play('move', pan);
    };
    window.addEventListener('cm:puzzle-progress', onProgress);
    window.addEventListener('cm:puzzle-wrong', onWrong);
    window.addEventListener('cm:puzzle-error', onPzError);
    window.addEventListener('cm:move', onMoveSound);
    return () => {
      window.removeEventListener('cm:puzzle-progress', onProgress);
      window.removeEventListener('cm:puzzle-wrong', onWrong);
      window.removeEventListener('cm:puzzle-error', onPzError);
      window.removeEventListener('cm:move', onMoveSound);
    };
  });

  const onHint = () => {
    if (result) return;
    if (sealOn) setSealHintsLeft((n) => Math.max(0, n - 1));
    assistRef.current = true;
    play('click');
    showToast('İpucu: önerilen taş ve hedef kare tahtada işaretlendi');
  };

  const onTakeback = () => {
    if (result) return;
    const ok = api().takeback?.();
    if (ok) {
      assistRef.current = true;
      setCheck(null);
      play('click');
    } else {
      play('error');
    }
  };

  const onResign = () => {
    setConfirmResign(false);
    api().resign?.();
  };

  const runAnalysis = async () => {
    const h = api().getHistory?.();
    if (!h || h.positions.length < 2) {
      showToast('Analiz için en az iki hamle gerekli');
      return;
    }
    play('click');
    const seq = ++analysisSeqRef.current;
    // Kırık Cam: yalnızca oyuncunun kendi, baştan başlayan klasik maçları
    const canCrack = modeOnRef.current === 'classic' && !startFenRef.current && !sealMatchRef.current && !isHotseat && !isSpectator;
    setCrackHunt(null);
    setShowResult(false);
    setAnalysis({ status: 'running', done: 0, total: h.positions.length + 1 });
    const pc = playerColorRef.current;
    const w = result?.winner ?? 'draw';
    try {
      const data = await analyzeGame(
        h,
        moves.map((m) => m.san),
        { playerColor: pc, oppName: botRef.current.name, result: w === 'draw' ? 'draw' : w === pc ? 'win' : 'loss' },
        (done, total) => {
          if (analysisSeqRef.current !== seq) throw new Error('cancelled');
          setAnalysis((a) => (a && a.status === 'running' ? { ...a, done, total } : a));
        }
      );
      if (analysisSeqRef.current !== seq) return;
      setAnalysis({ status: 'done', done: 1, total: 1, data });
      warmRecorder();
      if (canCrack) {
        setCrackHunt('search');
        const { run, dispose } = createRunner();
        try {
          const fresh = await findCracks(run, h.positions, data.moves, { color: pc, opp: botRef.current.name });
          // pencere kapatılsa da bulunan camlar kaydedilir
          if (fresh.length) updateProfile((prev) => ({ ...prev, cracks: addCracks(prev.cracks, fresh) }));
          if (analysisSeqRef.current === seq) setCrackHunt(fresh.length);
        } finally {
          dispose();
        }
      }
    } catch {
      if (analysisSeqRef.current === seq) setAnalysis({ status: 'error', done: 0, total: 0 });
    }
  };

  const onCopyPgn = async () => {
    const sn = onlineRef.current?.spectator ? onlineRef.current.names : undefined;
    const wName = sn ? sn.w : isHotseat ? 'Beyaz oyuncu' : playerColor === 'w' ? profile.name : bot.name;
    const bName = sn ? sn.b : isHotseat ? 'Siyah oyuncu' : playerColor === 'b' ? profile.name : bot.name;
    const pgn = buildPgn(
      moves.map((m) => m.san),
      {
        white: wName,
        black: bName,
        winner: result ? result.winner : null,
        event: storyCtx ? 'Hikâye Modu' : isOnline ? 'Online maç' : 'Bot maçı',
        fen: startFenRef.current,
        variant: modeOn === 'chess960' ? 'Chess960' : null
      }
    );
    (window as unknown as { __lastPgn?: string }).__lastPgn = pgn;
    const ok = await copyText(pgn);
    showToast(ok ? 'PGN panoya kopyalandı. Lichess veya chess.com analizine yapıştırabilirsin.' : 'PGN kopyalanamadı');
  };

  const onCopyFen = async () => {
    const g = api().getGameState?.();
    if (!g) return;
    const sf = startFenRef.current ? startFenRef.current.split(' ') : null;
    const base = sf ? Math.max(1, parseInt(sf[5], 10) || 1) : 1;
    const fullmove = base + Math.floor((moves.length + (sf && sf[1] === 'b' ? 1 : 0)) / 2);
    const fen = toFEN(g.cells, g.currentTurn === 'b' ? 'b' : 'w', g.enPassantTarget || null, undefined, g.halfmove || 0, fullmove);
    (window as unknown as { __lastFen?: string }).__lastFen = fen;
    const ok = await copyText(fen);
    showToast(ok ? 'FEN panoya kopyalandı' : 'FEN kopyalanamadı');
  };

  const startImported = () => {
    const res = importPosition(importText);
    if (typeof res === 'string') {
      setImportError(res);
      play('error');
      return;
    }
    setImportError(null);
    setImportOpen(false);
    play('click');
    startGame(bot, colorChoice, false, null, res);
  };

  // ---- Katedral Sineması ----
  const openFilm = (moves: Film['moves']) => {
    const positions = api().getHistory?.().positions as unknown as Film['positions'];
    if (!positions?.length || positions.length !== moves.length) return;
    play('click');
    const w = result?.winner;
    setFilm({
      positions,
      moves,
      white: nameOf('w'),
      black: nameOf('b'),
      ending: w === 'w' || w === 'b' ? `${nameOf(w)} kazandı` : 'Berabere',
      playerColor
    });
    setScreen('film');
    screenRef.current = 'film';
  };
  const closeFilm = () => {
    const back = pzRef.current?.kind === 'master' && !result ? 'puzzle' : 'game';
    setScreen(back);
    screenRef.current = back;
  };

  const closeAnalysis = () => {
    analysisSeqRef.current++;
    setAnalysis(null);
    if (result) setShowResult(true);
  };

  const loadOnline = async () => {
    if (!onlineModRef.current) onlineModRef.current = await import('./game/online');
    return onlineModRef.current;
  };

  type OnlineStartOpts = { host?: boolean; clock?: { base: number; inc: number } | null; mode?: 'standard' | 'duel'; spectator?: boolean; room?: Room };
  const startOnlineGame = (mod: OnlineModule, code: string, uid: string, color: 'w' | 'b', oppName: string, oppRating: number, o: OnlineStartOpts = {}) => {
    const host = Boolean(o.host);
    const clock = o.clock || null;
    // önceki oturumun (ör. rövanştan önceki odanın) dinleyicilerini kapat
    const prevSess = onlineRef.current;
    if (prevSess && prevSess.code !== code) {
      prevSess.unsubs.forEach((u) => {
        try {
          u();
        } catch (e) {}
      });
      if (prevSess.spectator) mod.leaveSpectate(prevSess.code, prevSess.uid);
      else mod.leaveRoom(prevSess.code, prevSess.uid);
    }
    mod.watchServerOffset();
    const spectator = Boolean(o.spectator);
    const names = o.room ? { w: (o.room.hostColor === 'w' ? o.room.hostName : o.room.guestName) || 'Beyaz', b: (o.room.hostColor === 'b' ? o.room.hostName : o.room.guestName) || 'Siyah' } : undefined;
    const opp: Bot = {
      id: 'online',
      level: 0,
      name: spectator && names ? `${names.w} – ${names.b}` : oppName || 'Rakip',
      title: spectator ? 'İzleyici' : 'Online rakip',
      elo: oppRating || 800,
      avatar: spectator ? '👁' : '🌐',
      color: '#4ea8de',
      reward: ONLINE_WIN_REWARD,
      quote: '',
      description: ''
    };
    const sess: OnlineSession = {
      code,
      uid,
      color,
      unsubs: [],
      host,
      clock: clock && clock.base > 0 ? clock : null,
      ts: [],
      mode: o.mode === 'duel' ? 'duel' : 'standard',
      spectator,
      names,
      joinedAt: mod.serverNow()
    };
    onlineRef.current = sess;
    setMpError(null);
    startGame(opp, color, true);
    if (spectator) showToast(o.room?.status === 'ended' ? `Maç tekrarı: ${opp.name}` : `İzleyici olarak bağlandın: ${opp.name}`);
    // geri alma: silinen hamleler bir sonraki görev döngüsünde toplu geri alınır
    let removedMin: number | null = null;
    let lastMoveIdx = -1;
    sess.unsubs.push(
      mod.watchMoves(code, (i, mv) => {
        if (typeof mv.ts === 'number') sess.ts[i] = mv.ts;
        lastMoveIdx = Math.max(lastMoveIdx, i);
        if (mv.by === uid) return;
        api().applyRemoteMove?.(mv.f[0], mv.f[1], mv.t[0], mv.t[1], mv.p, mv.sp || null);
      })
    );
    sess.unsubs.push(
      mod.watchMovesRemoved(code, (i) => {
        removedMin = removedMin === null ? i : Math.min(removedMin, i);
        window.setTimeout(() => {
          if (removedMin === null || onlineRef.current !== sess) return;
          const target = removedMin;
          removedMin = null;
          sess.ts.length = Math.min(sess.ts.length, target);
          lastMoveIdx = target - 1;
          // henüz oynatılmamış (kuyrukta bekleyen) silinmiş hamleler atılır, oynatılmış olanlar geri alınır
          api().trimRemoteQueue?.(target);
          const ply = api().getGameState?.()?.ply ?? 0;
          if (ply > target) api().undoPlies?.(ply - target);
          setTakebackReq(null);
          showToast('Hamle geri alındı');
        }, 0);
      })
    );
    sess.unsubs.push(
      mod.watchChat(code, (msg, key) => {
        if (onlineRef.current !== sess || typeof msg.ts !== 'number' || msg.ts < sess.joinedAt - 3000) return;
        const text = mod.QUICK_CHAT[msg.m];
        if (!text) return;
        const mine = msg.by === uid;
        const n = sess.names;
        const who = mine ? 'Sen' : spectator && n && o.room ? (msg.by === o.room.hostUid ? (o.room.hostColor === 'w' ? n.w : n.b) : o.room.hostColor === 'w' ? n.b : n.w) : oppName || 'Rakip';
        setChatBubbles((prev) => prev.concat({ id: key, who, text, mine }).slice(-3));
        if (!mine) play('click');
        window.setTimeout(() => setChatBubbles((prev) => prev.filter((b) => b.id !== key)), 6000);
      })
    );
    // Sonuç son hamleden önce ulaşabilir: tüm hamleler tahtada oynanınca gösterilir
    let resultTimer = 0;
    sess.unsubs.push(() => window.clearInterval(resultTimer));
    sess.unsubs.push(
      mod.watchRoom(code, (room) => {
        if (!room || onlineRef.current !== sess) return;
        setSpecCount(Object.values(room.spectators || {}).filter(Boolean).length);
        if (room.result && (spectator || room.result.by !== uid) && !resultTimer) {
          const total = Object.keys(room.moves || {}).length;
          const res = room.result;
          let lastPly = -1;
          let idle = 0;
          let drawn = false;
          const check = () => {
            const g = api().getGameState?.();
            if (!g || onlineRef.current !== sess) return window.clearInterval(resultTimer);
            // Oyuncuda hamle uygulanamıyorsa sonuç yaklaşık 3 sn sonra yine gösterilir. Tahta çizilmiyorken
            // (pencere gizli ya da bilgisayar takılmış) hamle henüz oynanamadığı için süre işlemez.
            idle = g.animating || !drawn || g.ply !== lastPly ? 0 : idle + 1;
            lastPly = g.ply;
            drawn = false;
            requestAnimationFrame(() => (drawn = true));
            if (g.gameOver || (g.ply >= total && !g.animating) || (!spectator && idle >= 10)) {
              window.clearInterval(resultTimer);
              if (!g.gameOver) api().endGameRemote?.({ result: res.result, reason: res.reason });
            }
          };
          resultTimer = window.setInterval(check, 300);
          check();
        }
        if (spectator) return;
        const oppUid = room.hostUid === uid ? room.guestUid : room.hostUid;
        // beraberlik teklifi
        setDrawOffer(room.offer && !room.result ? { mine: room.offer.by === uid, ply: room.offer.ply } : null);
        // geri alma isteği
        setTakebackReq(room.takeback && !room.result ? { mine: room.takeback.by === uid, ply: room.takeback.ply } : null);
        // rövanş
        const rm = room.rematch || {};
        setRematch({ me: Boolean(rm[uid]), opp: Boolean(oppUid && rm[oppUid]) });
        if (room.result && oppUid && rm[uid] && rm[oppUid] && !sess.rematchBusy) {
          if (sess.host && !room.next) {
            sess.rematchBusy = true;
            startRematchAsHost(mod, sess, room);
          } else if (!sess.host && room.next) {
            sess.rematchBusy = true;
            const p = profileRef.current;
            mod
              .joinRoom(room.next, p.name, p.rating)
              .then((j) => {
                play('start');
                startOnlineGame(mod, j.code, j.uid, j.color, j.room.hostName || 'Rakip', j.room.hostRating || 800, {
                  clock: j.room.clock || null,
                  mode: j.room.mode || 'standard'
                });
              })
              .catch((e) => {
                sess.rematchBusy = false;
                setMpError(mod.friendlyError(e));
              });
          }
        }
        const present = oppUid ? room.presence?.[oppUid] : undefined;
        if (present === false) setOppOffline((prev) => prev ?? Date.now());
        else setOppOffline(null);
      })
    );
  };

  // Rövanş: iki taraf da isteyince oda sahibi renkleri değişmiş yeni bir oda kurar, eski odaya kodunu yazar
  const startRematchAsHost = async (
    mod: OnlineModule,
    sess: OnlineSession,
    room: { hostColor: 'w' | 'b'; clock?: { base: number; inc: number }; mode?: 'standard' | 'duel' }
  ) => {
    try {
      const p = profileRef.current;
      const newColor: 'w' | 'b' = sess.color === 'w' ? 'b' : 'w';
      const clock = room.clock || null;
      const { code, uid, color } = await mod.createRoom(p.name, p.rating, newColor, clock, room.mode || 'standard');
      await mod.setNextRoom(sess.code, code);
      let started = false;
      const unsub = mod.watchRoom(code, (r) => {
        if (started || !r) return;
        if (r.guestUid && r.status === 'playing') {
          started = true;
          unsub();
          play('start');
          startOnlineGame(mod, code, uid, color, r.guestName || 'Rakip', r.guestRating || 800, { host: true, clock, mode: room.mode || 'standard' });
        }
      });
      sess.unsubs.push(unsub);
    } catch (e) {
      sess.rematchBusy = false;
      setMpError(mod.friendlyError(e));
    }
  };

  const onOfferDraw = () => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    if (!sess || !mod || result) return;
    const ply = moves.length;
    if (drawOffer?.mine || ply - lastOfferPlyRef.current < 2) {
      showToast('Yeni bir teklif için birkaç hamle beklemelisin');
      return play('error');
    }
    lastOfferPlyRef.current = ply;
    play('click');
    mod.offerDraw(sess.code, sess.uid, ply).then(
      () => showToast('Beraberlik teklif edildi'),
      () => showToast('Teklif gönderilemedi')
    );
  };
  const onAnswerDraw = (accept: boolean) => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    if (!sess || !mod) return;
    play('click');
    mod.clearOffer(sess.code);
    setDrawOffer(null);
    if (accept) api().endGameRemote?.({ result: 'draw', reason: 'agreement' });
  };
  const onRematch = () => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    if (!sess || !mod) return;
    play('click');
    setRematch((r) => ({ ...r, me: true }));
    mod.requestRematch(sess.code, sess.uid).catch(() => {
      setRematch((r) => ({ ...r, me: false }));
      setMpError('Rövanş isteği gönderilemedi. Veritabanı kurallarının güncel olduğundan emin ol.');
    });
  };

  const createOnlineRoom = async () => {
    setMpError(null);
    setMpBusy('Oda kuruluyor…');
    try {
      const mod = await loadOnline();
      const p = profileRef.current;
      const cfg = CLOCKS.find((c) => c.id === mpClock);
      const clock = cfg && cfg.base > 0 ? { base: cfg.base, inc: cfg.inc } : null;
      const mode = mpDuel ? 'duel' : 'standard';
      const { code, uid, color } = await mod.createRoom(p.name, p.rating, mpColor, clock, mode);
      setMpCode(code);
      setMpView('waiting');
      const sess: OnlineSession = { code, uid, color, unsubs: [], host: true, clock, ts: [], mode, joinedAt: 0 };
      // arkadaşa davetle kurulduysa davet yazılır
      const inv = pendingInviteRef.current;
      pendingInviteRef.current = null;
      if (inv) mod.sendInvite(uid, inv.to, p.name, code).catch(() => setMpError('Davet gönderilemedi.'));
      onlineRef.current = sess;
      let started = false;
      const unsub = mod.watchRoom(code, (room) => {
        if (started || onlineRef.current !== sess || !room) return;
        if (room.guestUid && room.status === 'playing') {
          started = true;
          unsub();
          sess.unsubs = [];
          play('start');
          startOnlineGame(mod, code, uid, color, room.guestName || 'Rakip', room.guestRating || 800, { host: true, clock, mode });
        }
      });
      sess.unsubs.push(unsub);
    } catch (e) {
      console.warn('Online hata:', e);
      const mod = onlineModRef.current;
      setMpError(mod ? mod.friendlyError(e) : String(e));
    } finally {
      setMpBusy(null);
    }
  };

  const joinOnlineRoom = async (codeArg?: string) => {
    setMpError(null);
    setMpBusy('Odaya bağlanılıyor…');
    try {
      const mod = await loadOnline();
      const p = profileRef.current;
      const { code, uid, color, room } = await mod.joinRoom(codeArg || joinInput, p.name, p.rating);
      startOnlineGame(mod, code, uid, color, room.hostName || 'Rakip', room.hostRating || 800, { clock: room.clock || null, mode: room.mode || 'standard' });
    } catch (e) {
      console.warn('Online hata:', e);
      const mod = onlineModRef.current;
      setMpError(mod ? mod.friendlyError(e) : String(e));
    } finally {
      setMpBusy(null);
    }
  };

  const cancelWaiting = () => {
    play('click');
    cleanupOnline();
    if (matchRef.current) {
      matchRef.current.cancel();
      matchRef.current = null;
    }
    setMpView('home');
  };

  // İzleyici / maç tekrarı: aynı kodla odayı yalnızca okuyarak açar
  const spectateOnlineRoom = async (codeArg?: string) => {
    setMpError(null);
    setMpBusy('Maç açılıyor…');
    try {
      const mod = await loadOnline();
      const { code, uid, room } = await mod.spectateRoom(codeArg || joinInput);
      startOnlineGame(mod, code, uid, 'w', '', 0, { spectator: true, room, clock: room.clock || null, mode: room.mode || 'standard' });
    } catch (e) {
      const mod = onlineModRef.current;
      setMpError(mod ? mod.friendlyError(e) : String(e));
    } finally {
      setMpBusy(null);
    }
  };

  // Rastgele eşleşme (seçili süre ayarıyla, klasik)
  const findRandomMatch = async () => {
    setMpError(null);
    setMpBusy('Sıraya giriliyor…');
    try {
      const mod = await loadOnline();
      const p = profileRef.current;
      const cfg = CLOCKS.find((c) => c.id === mpClock);
      const clock = cfg && cfg.base > 0 ? { base: cfg.base, inc: cfg.inc } : null;
      const duelMode: 'duel' | 'standard' = mpDuel ? 'duel' : 'standard';
      setMpView('searching');
      matchRef.current = await mod.findMatch(
        p.name,
        p.rating,
        mpClock,
        clock,
        duelMode,
        (m) => {
          matchRef.current = null;
          if (m.host) {
            // ev sahibi: rakip odaya katılınca maç başlar
            const sess: OnlineSession = { code: m.code, uid: m.uid, color: m.color, unsubs: [], host: true, clock, ts: [], mode: duelMode, joinedAt: 0 };
            onlineRef.current = sess;
            let started = false;
            const unsub = mod.watchRoom(m.code, (room) => {
              if (started || onlineRef.current !== sess || !room) return;
              if (room.guestUid && room.status === 'playing') {
                started = true;
                unsub();
                sess.unsubs = [];
                play('start');
                startOnlineGame(mod, m.code, m.uid, m.color, room.guestName || m.oppName, room.guestRating || m.oppRating, { host: true, clock, mode: duelMode });
              }
            });
            sess.unsubs.push(unsub);
          } else {
            play('start');
            startOnlineGame(mod, m.code, m.uid, m.color, m.oppName, m.oppRating, { clock: m.room?.clock || null, mode: m.room?.mode || 'standard' });
          }
        },
        (e) => {
          matchRef.current = null;
          setMpView('home');
          setMpError(mod.friendlyError(e));
        }
      );
    } catch (e) {
      setMpView('home');
      const mod = onlineModRef.current;
      setMpError(mod ? mod.friendlyError(e) : String(e));
    } finally {
      setMpBusy(null);
    }
  };

  // Hazır mesaj gönder (2 saniyede bir)
  const sendQuickChat = (m: number) => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    if (!sess || !mod || sess.spectator) return;
    const now = Date.now();
    if (now - lastChatRef.current < 2000) {
      showToast('Biraz bekle');
      return play('error');
    }
    lastChatRef.current = now;
    setChatOpen(false);
    mod.sendChat(sess.code, sess.uid, m).catch(() => showToast('Mesaj gönderilemedi'));
  };

  // Geri alma isteği: rakip onaylarsa son hamlen (sıra sendeyse rakibinkiyle birlikte) geri alınır
  const onRequestTakeback = () => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    if (!sess || !mod || result || sess.spectator) return;
    // motorun hamle sayısı (animasyon bitmeden de güncel); hamle listesi animasyon sonunda güncellenir
    const ply = api().getGameState?.()?.ply ?? moves.length;
    const myPlies = Math.floor((ply + (sess.color === 'w' ? 1 : 0)) / 2);
    if (myPlies < 1 || takebackReq || ply - lastTakebackPlyRef.current < 2) {
      showToast(myPlies < 1 ? 'Geri alınacak hamlen yok' : 'Yeni bir istek için birkaç hamle beklemelisin');
      return play('error');
    }
    lastTakebackPlyRef.current = ply;
    play('click');
    mod.requestTakeback(sess.code, sess.uid, ply).then(
      () => showToast('Geri alma isteği gönderildi'),
      () => showToast('İstek gönderilemedi. Veritabanı kurallarının güncel olduğundan emin ol.')
    );
  };
  const onAnswerTakeback = (accept: boolean, tries = 0) => {
    const sess = onlineRef.current;
    const mod = onlineModRef.current;
    const req = takebackReqRef.current;
    if (!sess || !mod || !req) return;
    if (tries === 0) play('click');
    const ply = api().getGameState?.()?.ply ?? moves.length;
    // istekteki son hamle bu tarafa henüz ulaşmadıysa kısa bir süre bekle
    if (accept && req.ply > ply && tries < 20) {
      window.setTimeout(() => onAnswerTakeback(true, tries + 1), 250);
      return;
    }
    if (!accept || req.ply !== ply) {
      mod.clearTakeback(sess.code);
      setTakebackReq(null);
      if (accept) showToast('İstekten sonra hamle oynandı, geri alma iptal');
      return;
    }
    // isteyenin (rakibin) son hamlesine kadar sil: rakip rengi oppColor; ply i'yi oynayan renk i çiftse beyaz
    const oppColor = sess.color === 'w' ? 'b' : 'w';
    let from = ply - 1;
    while (from >= 0 && (from % 2 === 0 ? 'w' : 'b') !== oppColor) from--;
    if (from < 0) {
      mod.clearTakeback(sess.code);
      return;
    }
    setTakebackReq(null);
    mod.acceptTakeback(sess.code, from, ply).catch(() => showToast('Geri alma uygulanamadı'));
  };

  // Katedral Mührü eylemleri. Günün Seferi yalnızca bugünün ve bu profilin kaydıysa sürer
  const sealDay = dayKey();
  const dailyPlayed = profile.dailySeal?.day === sealDay ? profile.dailySeal : null;
  const curRun = !sealDaily ? sealRun : dailyPlayed && dailySealRun?.day === sealDay ? dailySealRun : null;
  const sealNew = () => {
    play('click');
    putRun(newRun(), false);
  };
  const dailyNew = () => {
    if (dailyPlayed) return;
    play('click');
    putRun(dailyRun(sealDay), true);
    updateProfile((prev) => ({ ...prev, dailySeal: { day: sealDay, wins: 0 } }));
  };
  const shareDaily = async () => {
    const w = dailyPlayed?.wins || 0;
    const line = '🟩'.repeat(w) + '⬛'.repeat(DAILY_ROUNDS - w);
    showToast((await copyText(`Cathedral Mate • ${profile.settings.lang === 'en' ? 'Daily Run' : 'Günün Seferi'} ${sealDay}\n${line} ${w}/${DAILY_ROUNDS}`)) ? 'Sonuç kopyalandı' : 'Kopyalanamadı');
  };
  const sealPick = (id: RuneId) => {
    const r = curRun;
    if (!r || !r.offer || !r.offer.includes(id)) return;
    play('coin');
    const next: SealRun = { ...r, runes: [...r.runes, id], offer: null };
    putRun(next, Boolean(r.day));
  };
  const sealStart = () => {
    const r = curRun;
    if (!r || r.offer) return;
    const b0 = BOTS[sealBotIndex(r.round, r)];
    const b: Bot = { ...b0, level: sealThinkLevel(r, b0.level) };
    // maç başlarken sefer "maçta" olarak kaydedilir: oyun kapanırsa ya da maçtan çıkılırsa sefer biter
    const inMatch = { ...r, inMatch: true };
    saveRun(inMatch, Boolean(r.day));
    sealPendingRef.current = r;
    startGame(b, 'w', false, null, sealPosition(r));
  };
  const sealAbandon = () => {
    play('click');
    if (sealRun) {
      const r = sealRun;
      updateProfile((prev) => ({ ...prev, seal: { best: Math.max(prev.seal?.best || 0, r.round), runs: (prev.seal?.runs || 0) + 1, done: prev.seal?.done || 0 } }));
    }
    saveRun(null);
    setSealRun(null);
  };

  // Arkadaşlar
  const onAddFriend = async () => {
    const acc = accountRef.current;
    if (!acc || !friendInput.trim()) return;
    setFriendBusy(true);
    try {
      const mod = await loadOnline();
      await mod.addFriend(acc.uid, friendInput);
      setFriendInput('');
      showToast('Arkadaş eklendi');
      play('coin');
    } catch (e) {
      const mod = onlineModRef.current;
      setMpError(mod ? mod.friendlyError(e) : String(e));
      play('error');
    } finally {
      setFriendBusy(false);
    }
  };
  const onRemoveFriend = async (fuid: string) => {
    const acc = accountRef.current;
    if (!acc) return;
    const mod = await loadOnline();
    mod.removeFriend(acc.uid, fuid).catch(() => {});
  };
  const onInviteFriend = (fuid: string) => {
    play('click');
    pendingInviteRef.current = { to: fuid };
    createOnlineRoom();
  };
  const onAcceptInvite = (inv: { from: string; code: string }) => {
    const acc = accountRef.current;
    play('click');
    if (acc && onlineModRef.current) onlineModRef.current.clearInvite(acc.uid, inv.from);
    setInvites((l) => l.filter((x) => x.from !== inv.from));
    if (screenRef.current === 'game' && onlineRef.current && !result) {
      showToast('Önce mevcut maçını bitir');
      return;
    }
    setScreen('multiplayer');
    setMpView('home');
    setJoinInput(inv.code);
    joinOnlineRoom(inv.code);
  };
  const onDismissInvite = (from: string) => {
    const acc = accountRef.current;
    if (acc && onlineModRef.current) onlineModRef.current.clearInvite(acc.uid, from);
    setInvites((l) => l.filter((x) => x.from !== from));
  };

  const playAsGuest = () => {
    play('click');
    localStorage.setItem('cm_guest_mode', '1');
    if (accountRef.current) activateGuest();
    setScreen('menu');
  };

  const onAccountChanged = (acc: Account) => {
    accountRef.current = acc;
    setAccount(acc);
    if (profileRef.current.name !== acc.username) updateProfile((p) => ({ ...p, name: acc.username }));
  };

  const doLogout = async () => {
    const mod = acctModRef.current;
    if (!mod) return;
    if (syncTimerRef.current || sync === 'error') await cloudSaveNow();
    cleanupOnline();
    await mod.logout();
    activateGuest();
    localStorage.removeItem('cm_guest_mode');
    setAuthBack(false);
    setScreen('auth');
    showToast('Çıkış yapıldı');
  };

  const buy = (kind: 'pieces' | 'boards', id: string, price: number) => {
    const p = profileRef.current;
    if (p.gold < price) {
      play('error');
      showToast(`Yetersiz altın: ${price - p.gold} altın daha gerekiyor`);
      return;
    }
    play('coin');
    updateProfile((prev) => {
      const next = { ...prev, gold: prev.gold - price };
      if (kind === 'pieces') {
        next.ownedPieces = [...prev.ownedPieces, id];
        next.equippedPieces = id;
      } else {
        next.ownedBoards = [...prev.ownedBoards, id];
        next.equippedBoards = id;
      }
      applyEquipped(next);
      return next;
    });
    showToast('Satın alındı ve kuşanıldı!');
  };

  const bundleInfo = (t: (typeof THEMES)[number], p: Profile = profile) => {
    const piece = PIECE_SKINS.find((s) => s.id === t.pieces)!;
    const board = BOARD_SKINS.find((s) => s.id === t.board)!;
    const needPiece = !p.ownedPieces.includes(piece.id);
    const needBoard = !p.ownedBoards.includes(board.id);
    const full = (needPiece ? piece.price : 0) + (needBoard ? board.price : 0);
    const both = needPiece && needBoard;
    const price = both ? Math.round((full * (1 - THEME_BUNDLE_DISCOUNT)) / 10) * 10 : full;
    return { piece, board, needPiece, needBoard, full, price, both, owned: !needPiece && !needBoard };
  };

  const buyTheme = (t: (typeof THEMES)[number]) => {
    const info = bundleInfo(t, profileRef.current);
    const p = profileRef.current;
    if (p.gold < info.price) {
      play('error');
      showToast(`Yetersiz altın: ${info.price - p.gold} altın daha gerekiyor`);
      return;
    }
    play('coin');
    updateProfile((prev) => {
      const next = {
        ...prev,
        gold: prev.gold - info.price,
        ownedPieces: prev.ownedPieces.includes(t.pieces) ? prev.ownedPieces : [...prev.ownedPieces, t.pieces],
        ownedBoards: prev.ownedBoards.includes(t.board) ? prev.ownedBoards : [...prev.ownedBoards, t.board],
        equippedPieces: t.pieces,
        equippedBoards: t.board
      };
      applyEquipped(next);
      return next;
    });
    showToast(`${t.name} teması açıldı ve kuşanıldı!`);
  };

  const equipTheme = (t: (typeof THEMES)[number]) => {
    play('click');
    updateProfile((prev) => {
      const next = { ...prev, equippedPieces: t.pieces, equippedBoards: t.board };
      applyEquipped(next);
      return next;
    });
  };

  const equip = (kind: 'pieces' | 'boards', id: string) => {
    play('click');
    updateProfile((prev) => {
      const next = kind === 'pieces' ? { ...prev, equippedPieces: id } : { ...prev, equippedBoards: id };
      applyEquipped(next);
      return next;
    });
  };

  // Rozet vitrini
  const showcase = cleanShowcase(profile);
  const toggleShowcase = (id: string) => {
    updateProfile((prev) => {
      const cur = cleanShowcase(prev);
      if (cur.includes(id)) return { ...prev, showcase: cur.filter((x) => x !== id) };
      if (cur.length >= SHOWCASE_MAX || !prev.achievements?.[id]) return prev;
      return { ...prev, showcase: [...cur, id] };
    });
    play('click');
  };

  const setSetting = <K extends keyof Profile['settings']>(k: K, v: Profile['settings'][K]) => {
    updateProfile((prev) => ({ ...prev, settings: { ...prev.settings, [k]: v } }));
  };

  // ---------------------------------------------------------------------------
  // Türetilmiş değerler
  // ---------------------------------------------------------------------------
  const capturedBy = useMemo(() => {
    const res: Record<'w' | 'b', string[]> = { w: [], b: [] };
    for (const m of moves) if (m.capturedType) res[m.color].push(m.capturedType);
    const order = ['queen', 'rook', 'bishop', 'knight', 'pawn'];
    res.w.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    res.b.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return res;
  }, [moves]);
  const material = (c: 'w' | 'b') => capturedBy[c].reduce((s, t) => s + (PIECE_VALUE[t] || 0), 0);
  const oppColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
  const diffPlayer = material(playerColor) - material(oppColor);
  const moveRows = useMemo(() => {
    const rows: { n: number; w?: string; b?: string }[] = [];
    moves.forEach((m, i) => {
      const n = Math.floor(i / 2);
      if (!rows[n]) rows[n] = { n: n + 1 };
      if (i % 2 === 0) rows[n].w = m.san;
      else rows[n].b = m.san;
    });
    return rows;
  }, [moves]);

  const crackedCount = profile.cracks.filter((k) => !k.d).length;
  const isHotseat = bot.id === 'hotseat';
  // izleyici de iki tarafı tarafsız görür (kazandın/kaybettin yerine beyaz/siyah kazandı)
  const twoSided = isHotseat || isSpectator;
  const specNames = isSpectator ? onlineRef.current?.names : undefined;
  const playerInCheck = check && (isHotseat || check.color === playerColor);
  // Bulmaca serisi: son çözülen gün bugün ya da dünse seri sürüyor
  const today = dayKey();
  const pzStats = profile.puzzles;
  const shownStreak = pzStats && pzStats.lastDaily && dayDiff(pzStats.lastDaily, today) <= 1 ? pzStats.streak : 0;
  const dailyDone = Boolean(pzStats?.days?.[today] && pzStats.days[today] !== 'revealed');
  const lastWeek = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = dayKey(d);
    return { key, state: pzStats?.days?.[key], label: ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'][(d.getDay() + 6) % 7] };
  });

  // 3D ses: maç sürerken mangallardan meşale çıtırtısı gelir
  useEffect(() => {
    if ((screen === 'game' || screen === 'puzzle') && !result && profile.settings.sound && profile.settings.sound3d !== false) startCrackle();
    else stopCrackle();
    return () => stopCrackle();
  }, [screen, result, profile.settings.sound, profile.settings.sound3d]);

  // Müzik ruh hâli: menüde yumuşak, maçta tam, şahta kalp atışı, maç sonunda kısık
  useEffect(() => {
    setMusicMood(screen === 'puzzle' || screen === 'film' ? 'game' : screen !== 'game' ? 'menu' : result ? 'end' : check ? 'check' : 'game');
  }, [screen, result, check]);
  const sideToMove: 'w' | 'b' = moves.length % 2 === 0 ? 'w' : 'b';
  const nameOf = (c: 'w' | 'b') =>
    specNames ? specNames[c] : isHotseat ? (c === 'w' ? 'Beyaz oyuncu' : 'Siyah oyuncu') : c === playerColor ? profile.name : bot.name;
  const clockEl = (c: 'w' | 'b') =>
    clockOn ? (
      <div
        className={`pc-clock ${moves.length >= 2 && sideToMove === c && !result ? 'run' : ''} ${clockView[c] < 20000 ? 'low' : ''}`}
        id={`clock-${c}`}
      >
        {fmtClock(clockView[c])}
      </div>
    ) : null;
  const guestHasProgress = useMemo(() => {
    if (screen !== 'auth') return false;
    const g = loadProfile();
    return g.games > 0 || g.ownedPieces.length > 1 || g.ownedBoards.length > 1 || g.gold !== defaultProfile().gold;
  }, [screen, account]);
  const winRate = profile.games ? Math.round((profile.wins / profile.games) * 100) : 0;
  const botRecord = profile.bots[bot.id];
  const mirror = useMemo(() => mirrorBot(profile), [profile.archive, profile.vitray, profile.rating]);
  const mirrorCount = useMemo(() => mirrorGames(profile).length, [profile.archive, profile.vitray]);
  const mirrorReady = mirrorCount >= MIRROR_MIN;
  // Seçili ayna yeni maçlarla ve hesap değişince güncellenir
  useEffect(() => {
    if (screen === 'bots' && bot.id === 'mirror') setBot(mirrorReady ? mirror : BOTS[2]);
  }, [screen, mirror, mirrorReady]);

  // ---------------------------------------------------------------------------
  // Görünüm
  // ---------------------------------------------------------------------------
  return (
    <div className={`app-root screen-${screen}`}>
      <div id="loading-overlay">
        <div className="loader-title">Cathedral Mate</div>
        <div className="loader-sub">3D Satranç: Katedralde Mat</div>
        <div className="loader-seal">
          <BerkSeal size={84} spin />
          <span>
            {AUTHOR} <em>imzalı sürüm</em>
          </span>
        </div>
        <div className="loader-bar-wrap">
          <div className="loader-bar" id="loader-bar"></div>
        </div>
        <div id="loader-text">Katedral ve heykeller yükleniyor...</div>
      </div>

      <div id="canvas-container"></div>

      {/* Üst bilgi çubuğu (menü ekranları) */}
      {screen !== 'game' && screen !== 'puzzle' && screen !== 'loading' && screen !== 'auth' && (
        <div className="topbar">
          <div
            className={`topbar-chip account-chip ${account ? 'signed' : ''}`}
            id="topbar-account"
            title={account ? 'Hesap' : 'Giriş yap / Kayıt ol'}
            onClick={() => openScreen(account ? 'account' : 'auth')}
          >
            {account ? (
              <>
                <span className={`sync-dot ${sync}`} /> {account.username}
              </>
            ) : (
              <>👤 Misafir • Giriş Yap</>
            )}
          </div>
          <div className="topbar-chip" title="Altın">
            <span className="coin">●</span> {profile.gold.toLocaleString('tr-TR')}
          </div>
          <div className="topbar-chip" id="topbar-rating" title={`Puan (Elo) · Rütbe: ${rankFor(profile.rating).name}`}>
            <span className="rating-icon">♞</span> {profile.rating}
            <span className="rank-chip">{rankFor(profile.rating).icon} {rankFor(profile.rating).name}</span>
          </div>
        </div>
      )}

      {/* GİRİŞ / KAYIT */}
      {screen === 'auth' && (
        <AuthScreen
          mod={acctMod}
          modError={acctModError}
          canGoBack={authBack}
          onBack={goMenu}
          onGuest={playAsGuest}
          guestHasProgress={guestHasProgress}
          beforeRegister={() => {
            registeringRef.current = true;
          }}
          afterRegisterFailed={() => {
            registeringRef.current = false;
          }}
          onRegistered={(acc, importGuest) => {
            registeringRef.current = false;
            activateAccount(acc, importGuest);
            setScreen('menu');
            showToast(`Hoş geldin ${acc.username}! Doğrulama e-postası gönderildi.`);
          }}
          onLoggedIn={(acc) => {
            if (accountRef.current?.uid !== acc.uid) activateAccount(acc);
            setScreen('menu');
            showToast(`Tekrar hoş geldin ${acc.username}!`);
          }}
        />
      )}

      {/* HESAP */}
      {screen === 'account' && acctMod && account && (
        <AccountScreen
          mod={acctMod}
          account={account}
          sync={sync}
          lastSync={lastSync}
          onBack={goMenu}
          onSyncNow={() => cloudSaveNow()}
          onAccountChanged={onAccountChanged}
          onLogout={doLogout}
          toast={showToast}
        />
      )}

      {/* ANA MENÜ */}
      {screen === 'menu' && (
        <div className="menu-wrap">
          <div className="menu-panel">
            <div className="menu-logo">
              <div className="menu-logo-crown">♔</div>
              <div className="menu-logo-title">Cathedral Mate</div>
              <div className="menu-logo-sub">3D Satranç · Katedralde Mat</div>
              <div className="signature">— {AUTHOR} —</div>
            </div>
            {update && (
              <a className="update-pill" id="update-pill" href={update.url} target="_blank" rel="noreferrer">
                ✦ Yeni sürüm {update.tag} hazır, indirmek için tıkla
              </a>
            )}
            <div className="menu-profile" onClick={() => openScreen('profile')}>
              <div className="avatar-circle">{profile.name.slice(0, 1).toUpperCase()}</div>
              <div>
                <div className="menu-profile-name">
                  {profile.name}{' '}
                  {account ? <span className="badge ok">Hesap</span> : <span className="badge">Misafir</span>}
                </div>
                <div className="menu-profile-meta">
                  {rankFor(profile.rating).name} • {profile.rating} puan • {profile.wins}G {profile.draws}B {profile.losses}M
                </div>
                {showcase.length > 0 && (
                  <div className="menu-badges" id="menu-badges">
                    {showcase.map((id) => {
                      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
                      return (
                        <span key={id} title={a.name}>
                          <AchievementBadge a={a} size={26} />
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <button className="menu-btn primary" id="btn-menu-play" onClick={() => openScreen('bots')}>
              <span className="menu-btn-icon">⚔</span> Oyna
              <span className="menu-btn-sub">Bot ya da arkadaşına karşı</span>
            </button>
            <button className="menu-btn puzzle" id="btn-menu-puzzle" onClick={() => { play('click'); openDaily(); }}>
              <span className="menu-btn-icon">🧩</span> Günün Bulmacası
              <span className="menu-btn-sub">
                {dailyDone ? '✓ Bugün çözüldü' : `${WEEKDAY_LEVEL[(new Date().getDay() + 6) % 7]} • yeni bulmaca`}
                {shownStreak > 0 ? ` • 🔥 ${shownStreak} gün` : ''}
              </span>
            </button>
            <button className="menu-btn puzzle" id="btn-menu-rush" onClick={startRush}>
              <span className="menu-btn-icon">⛓️</span> Taktik Zindanı
              <span className="menu-btn-sub">
                3 dakika, 3 can, giderek zorlaşan bulmacalar{profile.puzzles?.rushBest ? ` • En iyi: ${profile.puzzles.rushBest}` : ''}
              </span>
            </button>
            <button className="menu-btn puzzle" id="btn-menu-daily-seal" onClick={() => { setSealDaily(true); openScreen('seal'); }}>
              <span className="menu-btn-icon">🗝</span> Günün Seferi
              <span className="menu-btn-sub">{dailyPlayed ? `Bugün: ${dailyPlayed.wins}/${DAILY_ROUNDS} zafer` : 'Herkese aynı 3 maç, günde bir kez'}</span>
            </button>
            <button className="menu-btn story" id="btn-menu-seal" onClick={() => { setSealDaily(false); openScreen('seal'); }}>
              <span className="menu-btn-icon">🔏</span> Katedral Mührü
              <span className="menu-btn-sub">
                {sealRun ? `Süren sefer: ${sealRun.round + 1}. maç • ${sealRun.runes.length} rün` : '6 maçlık sefer, her zaferde bir rün'}
                {profile.seal?.best ? ` • En iyi: ${profile.seal.best}/${SEAL_ROUNDS}` : ''}
              </span>
            </button>
            <button className="menu-btn story" id="btn-menu-story" onClick={() => openScreen('story')}>
              <span className="menu-btn-icon">📖</span> Hikâye Modu
              <span className="menu-btn-sub">Dört Diyarın Ustası</span>
            </button>
            <button className="menu-btn story" id="btn-menu-master" onClick={() => openScreen('masters')}>
              <span className="menu-btn-icon">🎭</span> Ölümsüz Maçlar
              <span className="menu-btn-sub">{`Ustanın hamlesini bul • ${Object.keys(profile.masters).length}/${MASTERS.length} emanet`}</span>
            </button>
            <button className="menu-btn story" id="btn-menu-vitray" onClick={() => { setVitrayTab('wins'); openScreen('vitray'); }}>
              <span className="menu-btn-icon">❖</span> Vitray Galerisi
              <span className="menu-btn-sub">
                {`${Object.keys(profile.vitray).filter((k) => !isPending(k)).length}/${VITRAY_SLOTS} pencere${profile.vitray[PENDING_KEY] ? ' • yeni vitray yer bekliyor' : ''}`}
                {crackedCount > 0 && <span>{` • ${crackedCount} kırık cam`}</span>}
              </span>
            </button>
            <button className="menu-btn story" id="btn-menu-treasury" onClick={() => openScreen('treasury')}>
              <span className="menu-btn-icon">🏆</span> Hazine Odası
              <span className="menu-btn-sub">{`${ACHIEVEMENTS.filter((a) => profile.achievements?.[a.id]).length}/${ACHIEVEMENTS.length} kupa`}</span>
            </button>
            <button className="menu-btn" id="btn-menu-shop" onClick={() => openScreen('shop')}>
              <span className="menu-btn-icon">◆</span> Mağaza
              <span className="menu-btn-sub">Taş ve tahta skinleri</span>
            </button>
            <button className="menu-btn" id="btn-menu-profile" onClick={() => openScreen('profile')}>
              <span className="menu-btn-icon">♛</span> Profil
              <span className="menu-btn-sub">İstatistikler ve başarımlar</span>
            </button>
            <button className="menu-btn" id="btn-menu-multiplayer" onClick={() => openScreen('multiplayer')}>
              <span className="menu-btn-icon">⚇</span> Çok Oyunculu
              <span className="menu-btn-sub">Oda kodu ile online</span>
            </button>
            <button
              className="menu-btn"
              id="btn-menu-account"
              onClick={() => openScreen(account ? 'account' : 'auth')}
            >
              <span className="menu-btn-icon">👤</span> {account ? 'Hesabım' : 'Giriş Yap / Kayıt Ol'}
              <span className="menu-btn-sub">
                {account ? 'Bulutta kayıtlı' : 'Bulutta kayıt'}
              </span>
            </button>
            <button className="menu-btn" id="btn-menu-settings" onClick={() => openScreen('settings')}>
              <span className="menu-btn-icon">⚙</span> Ayarlar
            </button>
            <button className="menu-btn" id="btn-menu-about" onClick={() => openScreen('about')}>
              <span className="menu-btn-icon">✦</span> Hakkında
              <span className="menu-btn-sub">Yapımcı ve sürüm</span>
            </button>
            <button className="menu-btn ghost" id="btn-menu-quit" onClick={() => window.close()}>
              Çıkış
            </button>
          </div>
        </div>
      )}

      {(screen === 'menu' || screen === 'auth') && (
        <button className="corner-seal" title={`${AUTHOR} — Hakkında`} onClick={() => openScreen('about')}>
          <BerkSeal size={74} />
          <span>
            v{APP_VERSION} • {AUTHOR}
          </span>
        </button>
      )}

      {/* HAKKINDA */}
      {screen === 'about' && (
        <div className="page narrow about-page">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Hakkında</h1>
          </div>
          <div className="card about-card">
            <BerkSeal size={150} spin />
            <h2>3D Chess: Cathedral Mate</h2>
            <div className="about-sub">3D Satranç: Katedralde Mat • v{APP_VERSION}</div>
            <div className="about-author">
              Tasarım, geliştirme ve yapımcı
              <b>{AUTHOR}</b>
            </div>
            <p>
              {AUTHOR}'nın tasarlayıp geliştirdiği, gotik bir katedralde geçen 3D satranç oyunu. Taşlar düelloya girer,
              meşaleler hamlelere tepki verir. Altı kademeli kendi satranç motoru, hikâye modu, maç analizi, mağaza ve
              tematik skinler, mana ve büyülerle oynanan Büyücü Düellosu, Chess960, Sunak Hâkimiyeti, Atomik ve Savaş Sisi modları, başarımlar, günün bulmacası, Taktik Zindanı, Katedral Mührü seferi, üç mekân, 3D ses, temaya özel müzik, İngilizce arayüz, hesap sistemi ve online çok oyunculu mod (rastgele eşleşme, arkadaşlar, davet bağlantısı, izleyici ve maç tekrarı, hazır mesajlar, online Büyücü Düellosu) içerir. İnternetsiz ve API anahtarı
              olmadan çalışır.
            </p>
            <div className="about-grid">
              <div>
                <b>Satranç motoru</b>
                <span>Kendi alfa-beta motoru, 400–2400 Elo arası 6 bot</span>
              </div>
              <div>
                <b>Online</b>
                <span>Oda kodu ile arkadaşınla oyna, hesapla her bilgisayarda devam et</span>
              </div>
              <div>
                <b>Temalar</b>
                <span>Mısır, Viking, Japon ve Maya setleri, her birinin kendi müziği</span>
              </div>
              <div>
                <b>Bulmacalar</b>
                <span>Lichess bulmaca veritabanından (CC0) seçilmiş 1.326 bulmaca</span>
              </div>
              <div>
                <b>Açılışlar</b>
                <span>Lichess açılış veri setinden (CC0) 3.864 açılış adı</span>
              </div>
              <div>
                <b>Kullanılan açık kaynaklar</b>
                <span>Three.js, React, Electron, Firebase</span>
              </div>
            </div>
            <div className="about-foot">© {new Date().getFullYear()} {AUTHOR}. Tüm hakları saklıdır.</div>
          </div>
        </div>
      )}

      {/* BOT SEÇİMİ */}
      {screen === 'bots' && (
        <div className="page">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Rakibini Seç</h1>
          </div>
          <div className="bots-layout">
            <div className="bot-grid">
              {BOTS.map((b) => {
                const rec = profile.bots[b.id];
                return (
                  <button
                    key={b.id}
                    className={`bot-card ${bot.id === b.id ? 'selected' : ''}`}
                    style={{ ['--bot-color' as string]: b.color }}
                    onClick={() => {
                      play('click');
                      setBot(b);
                    }}
                    onDoubleClick={() => startGame(b)}
                  >
                    <div className="bot-avatar">{b.avatar}</div>
                    <div className="bot-name">{b.name}</div>
                    <div className="bot-elo">{b.elo}</div>
                    {rec && rec.wins > 0 && <div className="bot-beaten">✓ Yenildi</div>}
                  </button>
                );
              })}
              <button
                className={`bot-card ${bot.id === 'mirror' ? 'selected' : ''}`}
                id="btn-mirror"
                style={{ ['--bot-color' as string]: mirror.color }}
                onClick={() => {
                  play('click');
                  if (mirrorReady) setBot(mirror);
                  else showToast(`Yansıman seni tanımak için ${MIRROR_MIN} klasik maç ister. Şimdilik ${mirrorCount} maçın var.`);
                }}
                onDoubleClick={() => mirrorReady && startGame(mirror)}
              >
                <div className="bot-avatar">{mirrorReady ? mirror.avatar : '🔒'}</div>
                <div className="bot-name">{mirror.name}</div>
                <div className="bot-elo">{mirrorReady ? mirror.elo : `${mirrorCount}/${MIRROR_MIN} maç`}</div>
                {(profile.bots.mirror?.wins || 0) > 0 && <div className="bot-beaten">✓ Yenildi</div>}
              </button>
              <button
                className={`bot-card hotseat ${bot.id === 'hotseat' ? 'selected' : ''}`}
                id="btn-hotseat"
                style={{ ['--bot-color' as string]: HOTSEAT_BOT.color }}
                onClick={() => {
                  play('click');
                  setBot(HOTSEAT_BOT);
                }}
                onDoubleClick={() => startGame(HOTSEAT_BOT)}
              >
                <div className="bot-avatar">{HOTSEAT_BOT.avatar}</div>
                <div className="bot-name">2 Kişi</div>
                <div className="bot-elo">Aynı ekran</div>
              </button>
            </div>
            <div className="bot-detail" style={{ ['--bot-color' as string]: bot.color }}>
              <div className="bot-detail-avatar">{bot.avatar}</div>
              <div className="bot-detail-name">{bot.name}</div>
              <div className="bot-detail-title">
                {bot.id === 'hotseat' ? bot.title : `${bot.title} • ${bot.elo} Elo`}
              </div>
              <div className="bot-quote">“{bot.quote}”</div>
              <div className="bot-desc">{bot.description}</div>
              {bot.style && (
                <div className="bot-style" id="bot-style">
                  ⚔ {bot.style.label}
                </div>
              )}
              {bot.id !== 'hotseat' && (
              <div className="bot-reward">
                Galibiyet ödülü: <b>{bot.reward}</b> altın
                {!(botRecord && botRecord.wins > 0) && <span className="first-win"> • İlk galibiyet ×2</span>}
              </div>
              )}
              {botRecord && (
                <div className="bot-record">
                  Aranızdaki skor: {botRecord.wins}G {botRecord.draws}B {botRecord.losses}M
                </div>
              )}
              {bot.id !== 'hotseat' && (
              <div className="color-pick" id="btn-side-toggle">
                {(['w', 'random', 'b'] as const).map((c) => (
                  <button
                    key={c}
                    className={`color-opt ${colorChoice === c ? 'active' : ''}`}
                    onClick={() => {
                      play('click');
                      setColorChoice(c);
                    }}
                  >
                    <span className={`color-swatch ${c}`}>{c === 'random' ? '?' : c === 'w' ? '♔' : '♚'}</span>
                    {c === 'w' ? 'Beyaz' : c === 'b' ? 'Siyah' : 'Rastgele'}
                  </button>
                ))}
              </div>
              )}
              <div className="clock-pick mode-pick" id="mode-pick">
                <span className="clock-pick-label">✦ Mod</span>
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    id={`mode-${m.id}`}
                    className={`clock-opt ${modeChoice === m.id ? 'active' : ''}`}
                    onClick={() => {
                      play('click');
                      setModeChoice(m.id);
                      localStorage.setItem('cm_game_mode', m.id);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {modeChoice !== 'classic' && <div className="mode-note">{GAME_MODES.find((m) => m.id === modeChoice)?.note}</div>}
              <div className="clock-pick" id="clock-pick">
                <span className="clock-pick-label">⏱ Süre</span>
                {CLOCKS.map((c) => (
                  <button
                    key={c.id}
                    className={`clock-opt ${(profile.settings.clock || 'none') === c.id ? 'active' : ''}`}
                    onClick={() => {
                      play('click');
                      setSetting('clock', c.id);
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <button className="play-btn" id="btn-start-game" onClick={() => startGame()}>
                Oyna
              </button>
              <button
                className="link-btn import-btn"
                id="btn-import-open"
                onClick={() => {
                  play('click');
                  setImportError(null);
                  setImportOpen(true);
                }}
              >
                ♟ FEN veya PGN'den başla
              </button>
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-backdrop" id="import-modal" onClick={() => setImportOpen(false)}>
          <div className="modal import-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Pozisyondan başla</h2>
            <p className="muted">
              Bir FEN ya da PGN yapıştır. PGN'de son pozisyondan devam edilir. Seçili rakip ve renkle oynanır; bu maçlar puanı, altını ve başarımları
              etkilemez.
            </p>
            <textarea
              id="import-text"
              rows={6}
              spellCheck={false}
              value={importText}
              placeholder={'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3\nveya\n1. e4 e5 2. Nf3 Nc6 3. Bb5'}
              onChange={(e) => setImportText(e.target.value)}
            />
            {importError && (
              <div className="import-error" id="import-error">
                {importError}
              </div>
            )}
            <div className="modal-actions">
              <button className="modal-btn primary" id="btn-import-start" onClick={startImported}>
                Başla
              </button>
              <button className="modal-btn ghost" onClick={() => setImportOpen(false)}>
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAĞAZA */}
      {screen === 'shop' && (
        <div className="page shop-page">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Mağaza</h1>
            <div className="tabs">
              <button id="shop-tab-themes" className={shopTab === 'themes' ? 'active' : ''} onClick={() => setShopTab('themes')}>
                Temalar
              </button>
              <button className={shopTab === 'pieces' ? 'active' : ''} onClick={() => setShopTab('pieces')}>
                Taş Setleri
              </button>
              <button className={shopTab === 'boards' ? 'active' : ''} onClick={() => setShopTab('boards')}>
                Tahtalar
              </button>
            </div>
          </div>
          <div className="shop-hint">
            Bir skinin üzerine gelince arkadaki tahtada önizlemesini görürsün. Altın, botlara karşı maç kazanarak toplanır.
          </div>
          {shopTab === 'themes' && (
            <div className="theme-grid">
              {THEMES.map((t) => {
                const info = bundleInfo(t);
                const equippedBoth = profile.equippedPieces === t.pieces && profile.equippedBoards === t.board;
                return (
                  <div
                    key={t.id}
                    className={`theme-card ${equippedBoth ? 'equipped' : ''}`}
                    style={{ ['--accent' as string]: t.accent }}
                    onMouseEnter={() => applyEquipped(profile, t.pieces, t.board)}
                    onMouseLeave={() => applyEquipped(profileRef.current)}
                  >
                    <div className="theme-art">
                      <img src={boardThumbnail(t.id) || ''} alt="" />
                      <span className="sw-piece themed" style={{ backgroundImage: info.piece.swatch?.[0] }}>
                        ♚
                      </span>
                      <span className="sw-piece themed" style={{ backgroundImage: info.piece.swatch?.[1] }}>
                        ♛
                      </span>
                      <div className="theme-icon">{t.icon}</div>
                    </div>
                    <div className="theme-body">
                      <div className="theme-name">
                        {t.name} <small>{t.title}</small>
                      </div>
                      <p>{t.description}</p>
                      <div className="theme-parts">
                        <span className={info.needPiece ? '' : 'have'}>♟ {info.piece.name}</span>
                        <span className={info.needBoard ? '' : 'have'}>▦ {info.board.name}</span>
                      </div>
                      {equippedBoth ? (
                        <button className="shop-btn equipped" disabled>
                          Kuşanıldı
                        </button>
                      ) : info.owned ? (
                        <button className="shop-btn" onClick={() => equipTheme(t)}>
                          Temayı Kuşan
                        </button>
                      ) : (
                        <button
                          id={`buy-theme-${t.id}`}
                          className={`shop-btn buy ${profile.gold < info.price ? 'cant' : ''}`}
                          onClick={() => buyTheme(t)}
                        >
                          {info.both && <s className="old-price">{info.full}</s>}
                          <span className="coin">●</span> {info.price}
                          {info.both && <em className="discount">-%{Math.round(THEME_BUNDLE_DISCOUNT * 100)}</em>}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {shopTab !== 'themes' && (
          <div className="shop-grid">
            {(shopTab === 'pieces' ? PIECE_SKINS : BOARD_SKINS).map((s) => {
              const owned = shopTab === 'pieces' ? profile.ownedPieces.includes(s.id) : profile.ownedBoards.includes(s.id);
              const equipped = shopTab === 'pieces' ? profile.equippedPieces === s.id : profile.equippedBoards === s.id;
              const a = 'white' in s ? s.white.color : s.light.color;
              const b = 'black' in s ? s.black.color : s.dark.color;
              const c = 'trim' in s ? s.trim.color : a;
              return (
                <div
                  key={s.id}
                  className={`shop-card rarity-${s.rarity} ${equipped ? 'equipped' : ''}`}
                  onMouseEnter={() =>
                    shopTab === 'pieces' ? applyEquipped(profile, s.id) : applyEquipped(profile, undefined, s.id)
                  }
                  onMouseLeave={() => applyEquipped(profileRef.current)}
                >
                  <div className="shop-swatch">
                    {'swatch' in s && s.swatch ? (
                      <>
                        <span className="sw-piece themed" style={{ backgroundImage: s.swatch[0] }}>
                          ♛
                        </span>
                        <span className="sw-piece themed" style={{ backgroundImage: s.swatch[1] }}>
                          ♛
                        </span>
                      </>
                    ) : 'theme' in s && s.theme && shopTab === 'boards' ? (
                      <img className="sw-board-img" src={boardThumbnail(s.theme) || ''} alt="" />
                    ) : shopTab === 'pieces' ? (
                      <>
                        <span className="sw-piece" style={{ color: a, textShadow: `0 0 12px ${c}` }}>
                          ♛
                        </span>
                        <span className="sw-piece" style={{ color: b, textShadow: `0 0 12px ${c}` }}>
                          ♛
                        </span>
                      </>
                    ) : (
                      <div className="sw-board">
                        {Array.from({ length: 16 }).map((_, i) => (
                          <span key={i} style={{ background: (Math.floor(i / 4) + i) % 2 === 0 ? a : b }} />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="shop-name">{s.name}</div>
                  <div className="shop-rarity">{s.rarity}</div>
                  {equipped ? (
                    <button className="shop-btn equipped" disabled>
                      Kuşanıldı
                    </button>
                  ) : owned ? (
                    <button className="shop-btn" onClick={() => equip(shopTab as 'pieces' | 'boards', s.id)}>
                      Kuşan
                    </button>
                  ) : (
                    <button
                      className={`shop-btn buy ${profile.gold < s.price ? 'cant' : ''}`}
                      onClick={() => buy(shopTab as 'pieces' | 'boards', s.id, s.price)}
                    >
                      <span className="coin">●</span> {s.price}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* PROFİL */}
      {screen === 'profile' && (
        <div className="page narrow">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Profil</h1>
          </div>
          <div className="card">
            {account ? (
              <div className="field">
                <span>Kullanıcı adı</span>
                <div className="readonly-row">
                  <b>{account.username}</b>
                  <button className="small-btn" onClick={() => openScreen('account')}>
                    Hesaptan değiştir
                  </button>
                </div>
              </div>
            ) : (
            <label className="field">
              <span>Oyuncu adı (misafir)</span>
              <input
                value={profile.name}
                maxLength={18}
                onChange={(e) => {
                  const v = e.target.value;
                  updateProfile((p) => ({ ...p, name: v }));
                }}
                onBlur={() => updateProfile((p) => ({ ...p, name: p.name.trim() || 'Oyuncu' }))}
              />
            </label>
            )}
            <div className="showcase" id="showcase">
              <div className="showcase-head">
                <b>Rozet vitrini</b>
                <small>
                  {showcase.length}/{SHOWCASE_MAX} · Aşağıdaki başarımlardan "Sergile" ile seç
                </small>
              </div>
              <div className="showcase-slots">
                {Array.from({ length: SHOWCASE_MAX }, (_, k) => {
                  const a = ACHIEVEMENTS.find((x) => x.id === showcase[k]);
                  return a ? (
                    <button key={k} className="showcase-slot filled" title={`${a.name} (vitrinden kaldırmak için tıkla)`} onClick={() => toggleShowcase(a.id)}>
                      <AchievementBadge a={a} size={72} />
                      <span>{a.name}</span>
                      <small className={`ach-tier tier-${a.tier}`}>{TIER_INFO[a.tier].label}</small>
                    </button>
                  ) : (
                    <div key={k} className="showcase-slot empty">
                      <span className="slot-ring" />
                      <small>Boş</small>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="rank-card" id="rank-card">
              <span className="rank-icon">{rankFor(profile.rating).icon}</span>
              <div>
                <b>{rankFor(profile.rating).name}</b>
                <small>
                  {rankFor(profile.rating).next
                    ? `Sonraki rütbe ${rankFor(profile.rating).next!.name}: ${rankFor(profile.rating).next!.min - profile.rating} puan kaldı`
                    : 'En yüksek rütbedesin'}
                </small>
              </div>
            </div>
            <div className="stat-grid">
              <div className="stat">
                <b>{profile.rating}</b>
                <span>Puan</span>
              </div>
              <div className="stat">
                <b>{profile.peakRating}</b>
                <span>En yüksek</span>
              </div>
              <div className="stat">
                <b>{profile.games}</b>
                <span>Maç</span>
              </div>
              <div className="stat">
                <b>%{winRate}</b>
                <span>Kazanma</span>
              </div>
              <div className="stat">
                <b>{profile.wins}</b>
                <span>Galibiyet</span>
              </div>
              <div className="stat">
                <b>{profile.draws}</b>
                <span>Beraberlik</span>
              </div>
              <div className="stat">
                <b>{profile.losses}</b>
                <span>Mağlubiyet</span>
              </div>
              <div className="stat">
                <b>{profile.gold}</b>
                <span>Altın</span>
              </div>
            </div>
            <h3>Botlara karşı</h3>
            <table className="bot-table">
              <tbody>
                {BOTS.map((b) => {
                  const r = profile.bots[b.id] || { wins: 0, draws: 0, losses: 0 };
                  return (
                    <tr key={b.id}>
                      <td>
                        {b.avatar} {b.name}
                      </td>
                      <td>{b.elo}</td>
                      <td className="w">{r.wins}G</td>
                      <td>{r.draws}B</td>
                      <td className="l">{r.losses}M</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <h3>
              Başarımlar{' '}
              <small className="ach-count">
                {ACHIEVEMENTS.filter((a) => profile.achievements?.[a.id]).length}/{ACHIEVEMENTS.length}
              </small>
            </h3>
            <div className="ach-grid" id="ach-grid">
              {ACHIEVEMENTS.map((a) => {
                const at = profile.achievements?.[a.id];
                const shown = showcase.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`ach-card ${at ? 'done' : 'locked'} ${shown ? 'shown' : ''}`}
                    data-ach={a.id}
                    title={at ? `Açıldı: ${new Date(at).toLocaleDateString('tr-TR')}` : 'Henüz açılmadı'}
                  >
                    <AchievementBadge a={a} size={52} locked={!at} />
                    <span className="ach-text">
                      <b>{a.name}</b>
                      <small>{a.desc}</small>
                      <em className={`ach-tier tier-${a.tier}`}>
                        {TIER_INFO[a.tier].label} rozet · +{a.reward} altın
                      </em>
                    </span>
                    {at && (
                      <button
                        className={`small-btn ach-show ${shown ? 'on' : ''}`}
                        disabled={!shown && showcase.length >= SHOWCASE_MAX}
                        title={!shown && showcase.length >= SHOWCASE_MAX ? `En fazla ${SHOWCASE_MAX} rozet sergilenebilir` : ''}
                        onClick={() => toggleShowcase(a.id)}
                      >
                        {shown ? 'Kaldır' : 'Sergile'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AYARLAR */}
      {screen === 'settings' && (
        <div className="page narrow">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Ayarlar</h1>
          </div>
          <div className="card">
            <label className="toggle-row">
              <span>Ses efektleri</span>
              <input type="checkbox" checked={profile.settings.sound} onChange={(e) => setSetting('sound', e.target.checked)} />
            </label>
            <label className="toggle-row">
              <span>Ses düzeyi</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.settings.volume}
                onChange={(e) => setSetting('volume', Number(e.target.value))}
                onMouseUp={() => play('move')}
              />
            </label>
            <label className="toggle-row">
              <span>
                Müzik ve ambiyans
                <small>Her temanın kendi müziği ve ortam sesi var: katedral orgu, Mısır udu, Viking boruları, Japon kotosu, Maya marimbası</small>
              </span>
              <input type="checkbox" id="set-music" checked={profile.settings.music !== false} onChange={(e) => setSetting('music', e.target.checked)} />
            </label>
            <label className="toggle-row">
              <span>Müzik düzeyi</span>
              <input
                type="range"
                id="set-music-volume"
                min={0}
                max={1}
                step={0.05}
                value={profile.settings.musicVolume ?? 0.5}
                disabled={profile.settings.music === false}
                onChange={(e) => setSetting('musicVolume', Number(e.target.value))}
              />
            </label>
            <div className="toggle-row">
              <span>
                Animasyon hızı
                <small>Sinematik: taş almalar düello sahnesiyle. Hızlı: sahnesiz, iki kat hızlı. Anlık: taşlar hemen yerine geçer.</small>
              </span>
              <div className="seg" id="set-anim">
                {(
                  [
                    ['cinematic', 'Sinematik'],
                    ['fast', 'Hızlı'],
                    ['instant', 'Anlık']
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    id={`set-anim-${id}`}
                    className={profile.settings.animSpeed === id ? 'active' : ''}
                    onClick={() =>
                      updateProfile((prev) => ({ ...prev, settings: { ...prev.settings, animSpeed: id, cinematic: id === 'cinematic' } }))
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="toggle-row">
              <span>
                Grafik kalitesi
                <small>Oyun yavaşsa Orta ya da Düşük seç. Düşük gölgeleri kapatır ve çözünürlüğü azaltır.</small>
              </span>
              <div className="seg" id="set-gfx">
                {(
                  [
                    ['high', 'Yüksek'],
                    ['medium', 'Orta'],
                    ['low', 'Düşük']
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} id={`set-gfx-${id}`} className={profile.settings.gfx === id ? 'active' : ''} onClick={() => setSetting('gfx', id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="toggle-row">
              <span>
                Akıcı görüntü
                <small>Oyun yavaşlarsa 3D görüntünün çözünürlüğü kendiliğinden azalır, hızlanınca geri yükselir</small>
              </span>
              <input type="checkbox" id="set-smooth" checked={profile.settings.smooth !== false} onChange={(e) => setSetting('smooth', e.target.checked)} />
            </label>
            <div className="toggle-row">
              <span>
                Dil / Language
                <small>Arayüz dili. Interface language.</small>
              </span>
              <div className="seg" id="set-lang" data-no-i18n>
                {(
                  [
                    ['tr', 'Türkçe'],
                    ['en', 'English']
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} id={`set-lang-${id}`} className={(profile.settings.lang || 'tr') === id ? 'active' : ''} onClick={() => setSetting('lang', id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="toggle-row">
              <span>
                3D ses
                <small>Taş sesleri tahtadaki yerinden gelir; mermer sürtünmesi, kılıç çarpışması, gotik çan ve meşale çıtırtısı eklenir</small>
              </span>
              <input type="checkbox" id="set-sound3d" checked={profile.settings.sound3d !== false} onChange={(e) => setSetting('sound3d', e.target.checked)} />
            </label>
            <div className="toggle-row">
              <span>
                Mekân
                <small>Maçın oynandığı yer: ışıklar, sis, meşale alevi ve havada süzülen kar ya da kor değişir</small>
              </span>
              <div className="seg" id="set-venue">
                {(
                  [
                    ['cathedral', 'Katedral'],
                    ['ice', 'Buz Mabedi'],
                    ['obsidian', 'Obsidyen Mahzen']
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} id={`set-venue-${id}`} className={(profile.settings.venue || 'cathedral') === id ? 'active' : ''} onClick={() => setSetting('venue', id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="toggle-row">
              <span>
                Tepkisel katedral
                <small>Şah çekilince meşaleler kızıla döner, maç bitince ışık kısılır ve sis koyulaşır</small>
              </span>
              <input
                type="checkbox"
                id="set-atmosphere"
                checked={profile.settings.atmosphere !== false}
                onChange={(e) => setSetting('atmosphere', e.target.checked)}
              />
            </label>
            <label className="toggle-row">
              <span>
                Zafer töreni
                <small>Maç kazanınca kamera katedraldeki yeni vitrayına uçar</small>
              </span>
              <input
                type="checkbox"
                id="set-vitray-scene"
                checked={profile.settings.vitrayScene !== false}
                onChange={(e) => setSetting('vitrayScene', e.target.checked)}
              />
            </label>
            <label className="toggle-row">
              <span>
                Tahta koordinatları
                <small>Kenarlarda a–h ve 1–8 harf/rakamları</small>
              </span>
              <input
                type="checkbox"
                id="set-coords"
                checked={profile.settings.coords !== false}
                onChange={(e) => setSetting('coords', e.target.checked)}
              />
            </label>
            <label className="toggle-row">
              <span>
                Canlı değerlendirme çubuğu
                <small>Maç sırasında kimin önde olduğunu gösterir. Bot maçlarında ipucu sayılır, ödül yarıya iner.</small>
              </span>
              <input
                type="checkbox"
                id="set-evalbar"
                checked={Boolean(profile.settings.evalBar)}
                onChange={(e) => setSetting('evalBar', e.target.checked)}
              />
            </label>
            <div className="toggle-row">
              <span>Tam ekran (F11)</span>
              <button
                className="small-btn"
                onClick={() => {
                  if (document.fullscreenElement) document.exitFullscreen();
                  else document.documentElement.requestFullscreen().catch(() => {});
                }}
              >
                Değiştir
              </button>
            </div>
            <div className="toggle-row danger">
              <span>
                İlerlemeyi sıfırla
                <small>Altın, puan, skinler ve istatistikler silinir</small>
              </span>
              {confirmReset ? (
                <span className="confirm-inline">
                  <button
                    className="small-btn danger"
                    onClick={() => {
                      const fresh = { ...defaultProfile(), name: account ? account.username : 'Oyuncu' };
                      updateProfile(() => fresh);
                      applyEquipped(fresh);
                      setConfirmReset(false);
                      showToast('İlerleme sıfırlandı');
                    }}
                  >
                    Evet, sıfırla
                  </button>
                  <button className="small-btn" onClick={() => setConfirmReset(false)}>
                    Vazgeç
                  </button>
                </span>
              ) : (
                <button className="small-btn" onClick={() => setConfirmReset(true)}>
                  Sıfırla
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HİKÂYE MODU */}
      {screen === 'story' &&
        (() => {
          const realm = STORY[storyRealm];
          const th = THEMES.find((t) => t.id === realm.themeId);
          const won = profile.story?.[realm.themeId] || 0;
          const realmOpen = (i: number) => i === 0 || (profile.story?.[STORY[i - 1].themeId] || 0) >= STORY[i - 1].opponents.length;
          const totalDone = STORY.filter((r) => (profile.story?.[r.themeId] || 0) >= r.opponents.length).length;
          return (
            <div className="page">
              <div className="page-header">
                <button className="back-btn" onClick={goMenu}>
                  ← Geri
                </button>
                <h1>Dört Diyarın Ustası</h1>
                <span className="story-progress">{totalDone}/4 diyar</span>
              </div>
              <div className="story-realms">
                {STORY.map((r, i) => {
                  const t = THEMES.find((x) => x.id === r.themeId);
                  const open = realmOpen(i);
                  const done = (profile.story?.[r.themeId] || 0) >= r.opponents.length;
                  return (
                    <button
                      key={r.themeId}
                      id={`realm-${r.themeId}`}
                      className={`realm-card ${storyRealm === i ? 'selected' : ''} ${open ? '' : 'locked'} ${done ? 'done' : ''}`}
                      style={{ ['--realm' as string]: t?.accent || '#d4af37' }}
                      onClick={() => {
                        if (!open) {
                          play('error');
                          showToast('Bu diyar, önceki diyarın efendisi yenilince açılır');
                          return;
                        }
                        play('click');
                        setStoryRealm(i);
                      }}
                    >
                      <div className="realm-icon">{open ? t?.icon : '🔒'}</div>
                      <div className="realm-name">{r.name}</div>
                      <div className="realm-sub">
                        {r.subtitle} • {done ? '✓ Tamamlandı' : `${profile.story?.[r.themeId] || 0}/${r.opponents.length}`}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="story-detail" style={{ ['--realm' as string]: th?.accent || '#d4af37' }}>
                <p className="story-intro">{realm.intro}</p>
                <div className="story-path">
                  {realm.opponents.map((o, idx) => {
                    const state = idx < won ? 'done' : idx === won ? 'next' : 'locked';
                    const boss = idx === realm.opponents.length - 1;
                    return (
                      <div key={o.id} className={`story-node ${state} ${boss ? 'boss' : ''}`}>
                        <div className="sn-avatar">{state === 'locked' ? '🔒' : o.avatar}</div>
                        <div className="sn-info">
                          <div className="sn-name">
                            {o.name} {boss && <span className="badge boss">Diyar efendisi</span>}
                          </div>
                          <div className="sn-title">
                            {o.title} • {o.elo} Elo • {o.reward} altın
                          </div>
                          {state !== 'locked' && <div className="sn-quote">“{o.quote}”</div>}
                        </div>
                        {state !== 'locked' && (
                          <button
                            className={`small-btn ${state === 'next' ? 'primary' : ''}`}
                            id={`story-play-${idx}`}
                            onClick={() => startGame(o, 'w', false, { realm: storyRealm, idx })}
                          >
                            {state === 'done' ? 'Tekrar oyna' : 'Düelloya başla'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="story-reward">
                  Diyar ödülü: <b>{th?.name} teması</b> (taş + tahta) ve <b>{realm.reward}</b> bonus altın
                </div>
              </div>
            </div>
          );
        })()}

      {/* KATEDRAL MÜHRÜ (roguelike sefer) */}
      {screen === 'seal' && (
        <div className="page narrow" id="seal-screen">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>{sealDaily ? 'Günün Seferi' : 'Katedral Mührü'}</h1>
          </div>
          {sealDaily ? (
            <div className="card seal-intro">
              <p>
                Bugün bütün oyuncular aynı üç rakiple, aynı hediye rünle ve aynı rün teklifleriyle oynar. Günde bir hakkın var: yenilgi, beraberlik ya
                da maçtan çıkmak seferi bitirir. Yarın yeni bir sefer gelir.
              </p>
              <div className="seal-stats">{`Üç maçı da kazanan ${DAILY_BONUS} altın bonus alır.`}</div>
            </div>
          ) : (
          <div className="card seal-intro">
            <p>
              Beyaz taşlarla {SEAL_ROUNDS} botu sırayla yenmeye çalış. Her maçtan önce üç ründen birini seçersin; rünler sefer boyunca birikir. Bir
              yenilgi ya da beraberlik seferi bitirir, maçtan çıkmak teslim olmak sayılır. Satranç puanını etkilemez; her zafer altın kazandırır,
              mührü kıran {SEAL_FINAL_BONUS} altın bonus alır.
            </p>
            <div className="seal-stats" id="seal-stats">
              En iyi sefer: <b>{profile.seal?.best || 0}</b>/{SEAL_ROUNDS} • Kırılan mühür: <b>{profile.seal?.done || 0}</b>
            </div>
          </div>
          )}
          {!curRun && sealDaily ? (
            <div className="card center">
              {dailyPlayed ? (
                <>
                  <div className="mp-label" id="daily-seal-result">{`Bugünkü sonucun: ${dailyPlayed.wins}/${DAILY_ROUNDS} zafer`}</div>
                  <p className="muted">Yarın yeni bir sefer seni bekliyor.</p>
                  <button className="small-btn" id="btn-daily-share" onClick={shareDaily}>
                    Sonucu Kopyala
                  </button>
                </>
              ) : (
                <button className="play-btn" id="btn-daily-new" onClick={dailyNew}>
                  Günün Seferine Başla
                </button>
              )}
            </div>
          ) : !curRun ? (
            <div className="card center">
              <button className="play-btn" id="btn-seal-new" onClick={sealNew}>
                Yeni Sefer Başlat
              </button>
            </div>
          ) : (
            <>
              <div className="seal-path" id="seal-path">
                {Array.from({ length: runRounds(curRun) }, (_, i) => {
                  const b = BOTS[sealBotIndex(i, curRun)];
                  return (
                    <div key={i} className={`seal-node ${i < curRun.round ? 'won' : i === curRun.round ? 'current' : ''}`}>
                      <span className="seal-ava" style={{ borderColor: b.color }}>
                        {i < curRun.round ? '✓' : b.avatar}
                      </span>
                      <small>{b.name}</small>
                    </div>
                  );
                })}
              </div>
              {curRun.runes.length > 0 && (
                <div className="seal-owned" id="seal-owned">
                  {curRun.runes.map((id, i) => {
                    const r = runeById(id)!;
                    return (
                      <span key={i} className="seal-chip" title={r.desc}>
                        {r.icon} {r.name}
                      </span>
                    );
                  })}
                </div>
              )}
              {curRun.offer ? (
                <div className="card">
                  <h2>Bir rün seç</h2>
                  <div className="seal-offer">
                    {curRun.offer.map((id, i) => {
                      const r = runeById(id)!;
                      return (
                        <button key={id} className="seal-rune" id={`seal-rune-${i}`} onClick={() => sealPick(id)}>
                          <span className="seal-rune-icon">{r.icon}</span>
                          <b>{r.name}</b>
                          <small>{r.desc}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="card center">
                  {(() => {
                    const b = BOTS[sealBotIndex(curRun.round, curRun)];
                    return (
                      <>
                        <div className="mp-label">
                          {curRun.round + 1}. maç: {b.avatar} {b.name} ({b.elo})
                        </div>
                        <p className="muted">Zafer ödülü: {sealGold(curRun, curRun.round)} altın</p>
                        <button className="play-btn" id="btn-seal-start" onClick={sealStart}>
                          Maça Başla
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}
              {!sealDaily && (
                <div className="center">
                  <button className="small-btn ghost" id="btn-seal-abandon" onClick={sealAbandon}>
                    Seferi bırak
                  </button>
                </div>
              )}
            </>
          )}
          <div className="card seal-runes-all">
            <h2>Rünler</h2>
            <ul>
              {RUNES.map((r) => (
                <li key={r.id}>
                  <b>
                    {r.icon} {r.name}
                  </b>{' '}
                  {r.desc}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ÖLÜMSÜZ MAÇLAR */}
      {screen === 'masters' && (
        <div className="page narrow" id="masters-screen">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Ölümsüz Maçlar</h1>
          </div>
          <div className="card">
            <p className="muted">Ünlü bir maçta ustanın yerine otur ve dönüm noktalarında onun hamlesini bul. Kazandığın her emanet katedralde durur.</p>
          </div>
          <div className="master-list">
            {MASTERS.map((g) => (
              <button key={g.id} className={`master-card ${profile.masters[g.id] ? 'won' : ''}`} id={`master-${g.id}`} onClick={() => { play('click'); startMaster(g); }}>
                <b>{g.title}</b>
                <small>{g.when}</small>
                <span className="master-players">
                  <span>{g.white}</span> – <span>{g.black}</span>
                </span>
                <small className="master-relic">{profile.masters[g.id] ? `✓ Emanet senin: ${g.relic}` : `${g.asks.length} soru • ${MASTER_REWARD} altın ve ${g.relic}`}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KATEDRAL SİNEMASI */}
      {screen === 'film' && film && (
        <FilmPlayer film={film} lang={profile.settings.lang} api={api as () => FilmApi} onClose={closeFilm} showToast={showToast} />
      )}

      {/* HAZİNE ODASI */}
      {screen === 'treasury' && <TreasuryRoom won={profile.achievements} lang={profile.settings.lang} api={api} onBack={goMenu} />}

      {/* VİTRAY GALERİSİ */}
      {screen === 'vitray' && (
        <VitrayGallery
          map={profile.vitray}
          cracks={profile.cracks}
          startTab={vitrayTab}
          onSolveCrack={solveCrack}
          lang={profile.settings.lang}
          reasonText={REASON_TEXT}
          api={api}
          onMove={(from, to) => updateProfile((prev) => ({ ...prev, vitray: moveVitray(prev.vitray, from, to) }))}
          onBack={goMenu}
          showToast={showToast}
        />
      )}

      {/* ÇOK OYUNCULU (ONLINE, ODA KODU) */}
      {screen === 'multiplayer' && (
        <div className="page narrow">
          <div className="page-header">
            <button className="back-btn" onClick={goMenu}>
              ← Geri
            </button>
            <h1>Çok Oyunculu</h1>
          </div>
          {mpView === 'searching' ? (
            <div className="card center" id="mp-searching">
              <div className="mp-label">Rastgele rakip aranıyor</div>
              <div className="waiting-dots">
                {CLOCKS.find((c) => c.id === mpClock)?.label || 'Süresiz'}{mpDuel ? ' Büyücü Düellosu' : ''} için rakip bekleniyor
                <span className="thinking-dots" style={{ ['--bot-color' as string]: '#4ea8de' }}>
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <p>Aynı süre ayarını ve aynı oyun türünü seçmiş biri sıraya girince maç kendiliğinden başlar.</p>
              <button className="modal-btn ghost" id="btn-cancel-search" onClick={cancelWaiting}>
                İptal
              </button>
            </div>
          ) : mpView === 'waiting' ? (
            <div className="card center">
              <div className="mp-label">Oda kodun</div>
              <div className="room-code" id="room-code-display">
                {mpCode}
              </div>
              <button
                className="small-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(mpCode).catch(() => {});
                  showToast('Oda kodu kopyalandı');
                }}
              >
                Kodu kopyala
              </button>
              <button
                className="small-btn"
                id="btn-copy-invite"
                onClick={() => {
                  const link = onlineModRef.current?.inviteLink(mpCode) || '';
                  navigator.clipboard
                    ?.writeText(`3D Chess: Cathedral Mate'te benimle oyna! Oda kodu: ${mpCode}\nOyun açıksa bu bağlantıya tıkla: ${link}`)
                    .catch(() => {});
                  showToast('Davet metni kopyalandı');
                }}
              >
                Davet bağlantısını kopyala
              </button>
              <p>Bu kodu ya da davet bağlantısını arkadaşına gönder. Kodu Çok Oyunculu &gt; Odaya Katıl ekranına yazınca ya da bağlantıya tıklayınca maç başlar.</p>
              <div className="waiting-dots">
                Rakip bekleniyor
                <span className="thinking-dots" style={{ ['--bot-color' as string]: '#4ea8de' }}>
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <button className="modal-btn ghost" onClick={cancelWaiting}>
                İptal
              </button>
            </div>
          ) : (
            <div className="mp-grid">
              <div className="card">
                <h2>Oda Kur</h2>
                <p>Bir oda kodu oluştur ve arkadaşına gönder.</p>
                <div className="color-pick">
                  {(['w', 'random', 'b'] as const).map((c) => (
                    <button
                      key={c}
                      className={`color-opt ${mpColor === c ? 'active' : ''}`}
                      onClick={() => {
                        play('click');
                        setMpColor(c);
                      }}
                    >
                      <span className={`color-swatch ${c}`}>{c === 'random' ? '?' : c === 'w' ? '♔' : '♚'}</span>
                      {c === 'w' ? 'Beyaz' : c === 'b' ? 'Siyah' : 'Rastgele'}
                    </button>
                  ))}
                </div>
                <div className="clock-pick" id="mp-clock-pick">
                  <span className="clock-pick-label">⏱ Süre</span>
                  {CLOCKS.map((c) => (
                    <button
                      key={c.id}
                      id={`mp-clock-${c.id.replace('+', '-')}`}
                      className={`clock-opt ${mpClock === c.id ? 'active' : ''}`}
                      onClick={() => {
                        play('click');
                        setMpClock(c.id);
                      }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <label className="mp-duel-toggle">
                  <input type="checkbox" id="mp-duel" checked={mpDuel} onChange={(e) => setMpDuel(e.target.checked)} />
                  🔮 Büyücü Düellosu (büyülerle, puansız)
                </label>
                <button className="play-btn" id="btn-create-room" onClick={() => createOnlineRoom()} disabled={!!mpBusy}>
                  Oda Kur
                </button>
                <button className="play-btn ghost" id="btn-find-match" onClick={findRandomMatch} disabled={!!mpBusy}>
                  🎲 Rastgele Rakip Bul
                </button>
              </div>
              <div className="card">
                <h2>Odaya Katıl</h2>
                <p>Arkadaşının verdiği 5 karakterlik kodu yaz.</p>
                <input
                  className="code-input"
                  id="input-join-code"
                  value={joinInput}
                  maxLength={5}
                  placeholder="ÖRN. K7M2Q"
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && joinInput.length === 5) joinOnlineRoom();
                  }}
                />
                <button
                  className="play-btn"
                  id="btn-join-room"
                  onClick={() => joinOnlineRoom()}
                  disabled={!!mpBusy || joinInput.length !== 5}
                >
                  Katıl
                </button>
                <button
                  className="play-btn ghost"
                  id="btn-spectate"
                  onClick={() => spectateOnlineRoom()}
                  disabled={!!mpBusy || joinInput.length !== 5}
                  title="Süren maçı izle ya da biten maçı baştan oynat"
                >
                  👁 İzle / Tekrar
                </button>
              </div>
              <div className="card friends-card" id="friends-card">
                <h2>Arkadaşlar</h2>
                {account ? (
                  <>
                    <div className="friend-add">
                      <input
                        className="code-input small"
                        id="input-friend"
                        value={friendInput}
                        maxLength={18}
                        placeholder="Kullanıcı adı"
                        onChange={(e) => setFriendInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') onAddFriend();
                        }}
                      />
                      <button className="small-btn" id="btn-add-friend" onClick={onAddFriend} disabled={friendBusy || friendInput.trim().length < 3}>
                        Ekle
                      </button>
                    </div>
                    {friends.length === 0 ? (
                      <p className="muted">Henüz arkadaşın yok. Kullanıcı adıyla ekleyebilirsin.</p>
                    ) : (
                      <ul className="friend-list" id="friend-list">
                        {friends
                          .slice()
                          .sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name, 'tr'))
                          .map((f) => (
                            <li key={f.uid} className={f.on ? 'on' : ''}>
                              <span className="friend-dot" />
                              <span className="friend-name">{f.name}</span>
                              <span className="friend-state">{f.on ? 'Çevrimiçi' : 'Çevrimdışı'}</span>
                              <button className="small-btn" disabled={!f.on || !!mpBusy} onClick={() => onInviteFriend(f.uid)}>
                                Davet et
                              </button>
                              <button className="small-btn ghost" title="Arkadaşlıktan çıkar" onClick={() => onRemoveFriend(f.uid)}>
                                ✕
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="muted">Arkadaş listesi ve davetler için hesabınla giriş yapmalısın.</p>
                )}
              </div>
              <div className="mp-status">
                {mpBusy && <span>{mpBusy}</span>}
                {mpError && <span className="mp-error">{mpError}</span>}
                {!mpBusy && !mpError && <span>Online maç için internet bağlantısı gerekir. Bot maçları internetsiz çalışır.</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* OYUN İÇİ ARAYÜZ: motor bu öğeleri kimlikleriyle bulduğu için hep sayfada durur */}
      <div className={`game-hud ${(screen === 'game' || screen === 'puzzle') && !ceremony ? 'visible' : ''}`}>
        <button
          type="button"
          className="hud-btn mobile-only-restore-ui"
          id="btn-mobile-show-ui"
          onClick={() => api().toggleUI?.(false)}
          title="Arayüzü göster"
        >
          Arayüzü göster
        </button>

        <div id="hud-top">
          <div className="hud-group" id="hud-left">
            <div className="status-pill" id="status-pill">
              <span className="turn-dot" id="turn-dot"></span>
              <span id="turn-text">Beyaz oynuyor</span>
              <span className="mode-badge" id="mode-badge">
                Beyaz taşlar
              </span>
            </div>
            {screen === 'game' && opening && (
              <div className="opening-pill" id="opening-name" title={`${opening.eco} · ${opening.original}`}>
                <span className="opening-eco">{opening.eco}</span> {opening.name}
              </div>
            )}
          </div>
          <div className="hud-group" id="hud-right">
            <button className="hud-btn active" id="btn-cam-player" title="Oyuncu kamerası (tekrar tıkla: taraf değiştir)">
              Oyuncu
            </button>
            <button className="hud-btn" id="btn-cam-top" title="Kuşbakışı">
              Üstten
            </button>
            <button className="hud-btn" id="btn-cam-side" title="Yandan">
              Yandan
            </button>
            <button className="hud-btn" id="btn-cam-wide" title="Geniş katedral görünümü">
              Katedral
            </button>
            <button className="hud-btn" id="btn-hide-ui" title="Arayüzü gizle (H)">
              Arayüzü gizle [H]
            </button>
          </div>
        </div>

        {/* Bulmaca paneli */}
        {screen === 'puzzle' && pz?.master && (
          <MasterPanel
            game={pz.master}
            idx={pz.idx}
            status={pz.status}
            mistakes={pz.mistakes}
            hintUsed={pz.hint > 0}
            note={pz.note}
            reward={pz.reward}
            onHint={onPuzzleHint}
            onFilm={() => openMasterFilm(pz.master!)}
            onRelic={() => { play('click'); api().focusRelic?.(pz.master!.id); }}
            onRestart={() => startMaster(pz.master!)}
            onMenu={goMenu}
          />
        )}
        {screen === 'puzzle' && pz && !pz.master && (
          <aside className="side-panel puzzle-panel" id="puzzle-panel">
            {pz.kind === 'rush' && rush && (
              <div className="rush-head" id="rush-head">
                <div className="pz-kicker">⛓️ Taktik Zindanı</div>
                <div className="rush-stats">
                  <span className="rush-time" id="rush-time">
                    ⏱ {(() => {
                      const left = Math.max(0, Math.ceil(((rush.over ? rush.endAt : rush.endAt) - (rush.over ? rush.endAt : rushNow)) / 1000));
                      return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
                    })()}
                  </span>
                  <span className="rush-lives" id="rush-lives">
                    {Array.from({ length: RUSH_LIVES }).map((_, i) => (
                      <i key={i} className={i < rush.lives ? 'on' : ''}>
                        ♥
                      </i>
                    ))}
                  </span>
                  <span className="rush-score" id="rush-score">
                    {rush.score}
                  </span>
                </div>
                {rush.over && (
                  <div className="rush-over" id="rush-over">
                    <b>Zindan kapandı: {rush.score} bulmaca</b>
                    {rush.best && rush.score > 0 && <span> • Yeni rekor!</span>}
                    <div>
                      <span className="coin">●</span> +{rush.reward || 0} altın
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="pz-head">
              <div className="pz-kicker">
                {pz.kind === 'daily' ? `Günün Bulmacası • ${WEEKDAY_NAMES[pz.weekday]}` : pz.kind === 'rush' ? 'Zindan bulmacası' : pz.crack ? `Kırık Cam • ${pz.crack.o} maçı` : 'Alıştırma Bulmacası'}
              </div>
              <div className="pz-title">
                {pz.crack ? (
                  'Daha iyi hamleyi bul'
                ) : (
                  <>{pz.puzzle.moves.length > 0 && (pz.puzzle.fen.split(' ')[1] === 'w' ? 'Siyah' : 'Beyaz')} oynar ve kazanır</>
                )}
              </div>
              {pz.crack && (
                <div className="crack-stage" id="crack-stage">
                  <CrackGlass crack={pz.crack} repaired={pz.status === 'solved' || pz.replay} sew={!pz.replay} px={260} />
                </div>
              )}
              <div className="pz-meta">
                {pz.crack ? <span className="pz-chip">{`Maçta oynadığın: ${pz.crack.s}`}</span> : <span className="pz-chip">♞ {pz.puzzle.rating}</span>}
                {pz.kind === 'daily' && <span className="pz-chip">{WEEKDAY_LEVEL[pz.weekday]}</span>}
                <span className="pz-chip">{Math.ceil((pz.puzzle.moves.length - 1) / 2)} hamle</span>
              </div>
              {themeLabels(pz.puzzle.themes).length > 0 && (
                <div className="pz-themes">{themeLabels(pz.puzzle.themes).join(' • ')}</div>
              )}
            </div>
            <div className={`pz-status ${pz.status}`} id="puzzle-status">
              {pz.status === 'play' &&
                (pz.idx === 0 ? 'Rakip oynuyor…' : pz.idx % 2 === 1 ? 'Sıra sende. En iyi hamleyi bul.' : 'Rakip yanıt veriyor…')}
              {pz.status === 'correct' && 'Doğru! Devam et.'}
              {pz.status === 'wrong' && 'Bu hamle değil. Tekrar dene.'}
              {pz.status === 'solved' && (pz.note || 'Çözdün!')}
              {pz.status === 'revealed' && (pz.crack ? 'Çözüm gösterildi. Cam kırık kaldı; kendin bulunca onarılır.' : 'Çözüm gösterildi. Yarın yeni bir bulmaca seni bekliyor.')}
              {pz.status === 'error' && 'Bu bulmaca yüklenemedi. Bir sonrakini dene.'}
            </div>
            <div className="pz-progress">
              {Array.from({ length: Math.ceil((pz.puzzle.moves.length - 1) / 2) }).map((_, i) => (
                <i key={i} className={Math.floor(pz.idx / 2) > i ? 'done' : ''} />
              ))}
            </div>
            {(pz.status === 'solved' || pz.status === 'revealed') && pz.reward !== undefined && (
              <div className="pz-reward" id="puzzle-reward">
                {pz.reward > 0 ? (
                  <>
                    <span className="coin">●</span> +{pz.reward} altın
                  </>
                ) : (
                  'Bu sefer ödül yok'
                )}
              </div>
            )}
            {pz.kind !== 'rush' && !pz.crack && (<>
            <div className="pz-streak" id="puzzle-streak">
              🔥 Günlük seri: <b>{shownStreak}</b> gün
              <span className="pz-best">En iyi: {profile.puzzles?.best || 0} • Çözülen: {profile.puzzles?.solved || 0}</span>
            </div>
            <div className="pz-week" title="Son 7 gün">
              {lastWeek.map((d) => (
                <span key={d.key} className={`pz-day ${d.state || ''} ${d.key === today ? 'today' : ''}`} title={d.key}>
                  {d.label}
                </span>
              ))}
            </div>
            </>)}
            <div className="action-row pz-actions">
              {pz.kind === 'rush' ? (
                <button className="act-btn" id="btn-rush-restart" onClick={startRush}>
                  <span>⟳</span>Yeni tur
                </button>
              ) : pz.status !== 'solved' && pz.status !== 'revealed' && pz.status !== 'error' ? (
                <>
                  <button className="act-btn" id="btn-pz-hint" onClick={onPuzzleHint} disabled={pz.idx % 2 === 0}>
                    <span>💡</span>İpucu
                  </button>
                  <button className="act-btn" id="btn-pz-reveal" onClick={onPuzzleReveal} disabled={pz.idx === 0}>
                    <span>👁</span>Çözüm
                  </button>
                </>
              ) : pz.crack ? (
                <button className="act-btn" id="btn-pz-cracks" onClick={openCracks}>
                  <span>❖</span>Kırık Camlar
                </button>
              ) : (
                <button className="act-btn" id="btn-pz-next" onClick={() => startPractice()}>
                  <span>➜</span>Alıştırma
                </button>
              )}
              <button className="act-btn" id="btn-pz-retry" onClick={() => (pz.kind === 'daily' ? openDaily() : runPuzzle({ ...pz, replay: pz.replay || (pz.kind === 'crack' && pz.status === 'solved') }))}>
                <span>⟳</span>Baştan
              </button>
              <button className="act-btn" id="btn-pz-menu" onClick={goMenu}>
                <span>☰</span>Menü
              </button>
            </div>
            {!pz.crack && <a className="pz-source" href={puzzleUrl(pz.puzzle.id)} target="_blank" rel="noreferrer">
              Bulmaca: Lichess veritabanı (CC0) #{pz.puzzle.id}
            </a>}
          </aside>
        )}

        {/* Sağ panel: oyuncu kartları ve hamleler */}
        {screen === 'game' && (
        <aside className="side-panel">
          <div className={`player-card opponent ${thinking ? 'thinking' : ''}`} style={{ ['--bot-color' as string]: bot.color }}>
            <div className="pc-avatar">{bot.avatar}</div>
            <div className="pc-info">
              <div className="pc-name">
                {nameOf(oppColor)} {!twoSided && <span className="pc-elo">({bot.elo})</span>}
                {duelOn && duel && <span className="pc-mana" title="Mana">◆ {duel.mana[oppColor]}</span>}
                {thinking && (
                  <span className="thinking-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </div>
              <div className="pc-captured">
                {capturedBy[oppColor].map((t, i) => (
                  <span key={i} className={`cap-piece ${playerColor}`}>
                    {PIECE_GLYPH[t]}
                  </span>
                ))}
                {diffPlayer < 0 && <span className="mat-diff">+{-diffPlayer}</span>}
              </div>
            </div>
            {clockEl(oppColor)}
            <div className={`pc-color ${oppColor}`} />
          </div>

          <div className="move-list" ref={moveListRef}>
            {moveRows.length === 0 && <div className="move-empty">Hamleler burada listelenecek</div>}
            {moveRows.map((r, i) => (
              <div className={`move-row ${i % 2 ? 'odd' : ''}`} key={r.n}>
                <span className="mv-n">{r.n}.</span>
                <span className={`mv ${i * 2 === moves.length - 1 ? 'last' : ''}`}>{r.w ? figurine(r.w) : ''}</span>
                <span className={`mv ${i * 2 + 1 === moves.length - 1 ? 'last' : ''}`}>{r.b ? figurine(r.b) : ''}</span>
              </div>
            ))}
          </div>

          {/* Online maçta ipucu ve geri al yok: düğmeler gizlenir (DOM'da kalır, motor ipucu dinleyicisi bu düğmeye bağlı) */}
          <div className={`action-row ${isOnline ? 'online' : ''}`}>
            <button
              className="act-btn"
              id="btn-ai-move"
              onClick={onHint}
              title={sealOn ? `Kâhin Gözü: ${sealHintsLeft} ipucu hakkın kaldı` : 'İpucu: en iyi hamleyi göster'}
              disabled={!!result || isOnline || (sealOn && sealHintsLeft <= 0)}
              hidden={isOnline}
            >
              <span>💡</span>
              {sealOn ? `İpucu (${sealHintsLeft})` : 'İpucu'}
            </button>
            <button className="act-btn" id="btn-takeback" onClick={onTakeback} title="Hamleni geri al" disabled={!!result || isOnline || sealOn} hidden={isOnline}>
              <span>↶</span>Geri Al
            </button>
            {isOnline && !isSpectator && (
              <button className="act-btn" id="btn-offer-draw" onClick={onOfferDraw} title="Beraberlik teklif et" disabled={!!result || Boolean(drawOffer?.mine)}>
                <span>½</span>Berabere
              </button>
            )}
            {isOnline && !isSpectator && modeOn !== 'duel' && (
              <button
                className="act-btn"
                id="btn-takeback-req"
                onClick={onRequestTakeback}
                title="Rakipten hamleni geri almak için izin iste"
                disabled={!!result || Boolean(takebackReq)}
              >
                <span>↶</span>Geri İste
              </button>
            )}
            {isOnline && !isSpectator && (
              <button className="act-btn" id="btn-chat" onClick={() => setChatOpen((v) => !v)} title="Hazır mesaj gönder">
                <span>💬</span>Mesaj
              </button>
            )}
            <button
              className="act-btn danger"
              id="btn-resign"
              onClick={() => setConfirmResign(true)}
              title="Teslim ol"
              disabled={!!result}
              hidden={isSpectator}
            >
              <span>⚑</span>Teslim
            </button>
            <button
              className="act-btn"
              id="btn-reset"
              onClick={() => (isOnline || sealOn ? undefined : startGame(bot, storyCtx ? 'w' : colorChoice, false, storyCtx))}
              disabled={isOnline || sealOn}
              title="Aynı rakiple yeni oyun"
            >
              <span>⟳</span>Yeni
            </button>
            <button className="act-btn" id="btn-to-menu" onClick={goMenu} title="Ana menüye dön">
              <span>☰</span>Menü
            </button>
          </div>

          <div className="player-card me">
            <div className="pc-avatar me">{profile.name.slice(0, 1).toUpperCase()}</div>
            <div className="pc-info">
              <div className="pc-name">
                {nameOf(playerColor)} {!twoSided && <span className="pc-elo">({profile.rating})</span>}
                {duelOn && duel && <span className="pc-mana" title="Mana">◆ {duel.mana[playerColor]}</span>}
              </div>
              <div className="pc-captured" id="captured-tray">
                {capturedBy[playerColor].map((t, i) => (
                  <span key={i} className={`cap-piece ${oppColor}`}>
                    {PIECE_GLYPH[t]}
                  </span>
                ))}
                {diffPlayer > 0 && <span className="mat-diff">+{diffPlayer}</span>}
              </div>
            </div>
            {clockEl(playerColor)}
            <div className={`pc-color ${playerColor}`} />
          </div>
        </aside>
        )}

        <div id="hud-bottom">
          {screen === 'game' && duelOn && duel && duel.active && (() => {
            const side: 'w' | 'b' = twoSided ? duel.turn : playerColor;
            const myTurn = duel.turn === side && !result && !thinking && !isSpectator;
            const mana = duel.mana[side];
            return (
              <div className={`spell-bar ${myTurn ? '' : 'waiting'}`} id="spell-bar">
                <div className="mana-row" title={`Mana: ${mana}/${duel.max}`}>
                  {twoSided && <span className="mana-side">{side === 'w' ? 'Beyaz' : 'Siyah'}</span>}
                  {Array.from({ length: duel.max }).map((_, i) => (
                    <i key={i} className={i < mana ? 'full' : ''} />
                  ))}
                  <span className="mana-num" id="mana-num">{mana}</span>
                </div>
                <div className="spell-row">
                  {SPELLS.map((sp) => {
                    const can = myTurn && !duel.cast && mana >= sp.cost && (sp.id !== 'revive' || duel.canRevive[side]);
                    return (
                      <button
                        key={sp.id}
                        id={`spell-${sp.id}`}
                        className={`spell-btn ${sp.id} ${duel.targeting === sp.id ? 'targeting' : ''}`}
                        disabled={!can && duel.targeting !== sp.id}
                        title={`${sp.name} (${sp.cost} mana, kısayol ${sp.key}): ${sp.desc}`}
                        onClick={() => pickSpell(sp.id)}
                      >
                        <span className="spell-icon">{sp.icon}</span>
                        <span className="spell-name">{sp.name}</span>
                        <span className="spell-cost">{sp.cost}◆</span>
                      </button>
                    );
                  })}
                </div>
                <div className="spell-hint">
                  {duel.targeting
                    ? 'Hedef kareyi tahtada seç (iptal: Esc)'
                    : duel.cast && myTurn
                    ? 'Büyünü yaptın, şimdi hamleni oyna'
                    : myTurn
                    ? 'Hamlenden önce bir büyü yapabilirsin (1, 2, 3)'
                    : 'Rakibin sırası'}
                </div>
              </div>
            );
          })()}
          <div className="hint-pill" id="controls-hint">
            <strong>Kontroller:</strong> Taşa tıkla, sonra hedef kareye • Sol sürükle: döndür • Sağ tık: kare işaretle • Tahtada sağ sürükle: ok çiz, boşlukta: kaydır • Tekerlek:
            yakınlaş • WASD + R/F: serbest kamera • H: arayüzü gizle
          </div>
        </div>

        {evalBarOn && (
          <div className={`eval-bar ${playerColor === 'b' ? 'flip' : ''}`} id="eval-bar" title="Değerlendirme (beyaz açısından)">
            <div className="eval-fill" style={{ height: `${evalNow ? winPercent(evalNow.mate !== null ? (evalNow.score > 0 ? 9999 : -9999) : evalNow.score) : 50}%` }} />
            <span className={`eval-label ${evalNow && evalNow.score < 0 ? 'black' : ''}`} id="eval-label">
              {evalNow ? fmtEval(evalNow.score, evalNow.mate) : '…'}
            </span>
          </div>
        )}

        {/* KALICI ŞAH UYARISI: şah durumu bitene kadar ekranda kalır */}
        {check && !result && (
          <>
            <div className={`check-vignette ${playerInCheck ? 'mine' : 'theirs'}`} />
            <div key={checkFlash} className={`check-banner ${playerInCheck ? 'mine' : 'theirs'}`} role="alert">
              <div className="check-title">ŞAH!</div>
              <div className="check-sub">
                {twoSided
                  ? `${check.color === 'w' ? 'Beyaz' : 'Siyah'} şah tehdidi altında! Şahı kurtaran bir hamle yapılmalı (${check.escapeMoves} geçerli hamle var).`
                  : playerInCheck
                  ? `Şahın tehdit altında! Şahı kurtaran bir hamle yapmalısın (${check.escapeMoves} geçerli hamle var).`
                  : `Şah çektin! ${bot.name} şahını kurtarmak zorunda.`}
              </div>
            </div>
          </>
        )}

        {thinking && !isHotseat && !check && !result && <div className="thinking-pill">{bot.name} düşünüyor…</div>}

        {isOnline && oppOffline !== null && !result && (
          <div className="disconnect-pill">
            {bot.name} adlı rakibin bağlantısı koptu. {Math.max(0, 60 - Math.floor((nowTick - oppOffline) / 1000))} sn içinde
            dönmezse maçı kazanırsın.
          </div>
        )}
        {isOnline && mpError && screen === 'game' && !result && <div className="disconnect-pill">{mpError}</div>}
        {isOnline && screen === 'game' && (
          <div className="net-pill" id="net-pill">
            {isSpectator && <span className="spec-tag">👁 İzleyici</span>}
            {netDown ? (
              <span className="net-bad">⚠ Bağlantı yok</span>
            ) : ping !== null ? (
              <span className={ping > 400 ? 'net-bad' : ping > 150 ? 'net-mid' : 'net-good'} id="ping-ms">
                📶 {ping} ms
              </span>
            ) : null}
            {specCount > 0 && <span id="spec-count">👁 {specCount}</span>}
          </div>
        )}
        {isOnline && screen === 'game' && chatOpen && !isSpectator && (
          <div className="chat-pop" id="chat-pop">
            {(onlineModRef.current?.QUICK_CHAT || []).map((t, i) => (
              <button key={i} className="chat-opt" id={`chat-opt-${i}`} onClick={() => sendQuickChat(i)}>
                {t}
              </button>
            ))}
          </div>
        )}
        {isOnline && screen === 'game' && chatBubbles.length > 0 && (
          <div className="chat-bubbles" id="chat-bubbles">
            {chatBubbles.map((b) => (
              <div key={b.id} className={`chat-bubble ${b.mine ? 'mine' : ''}`}>
                <b>{b.who}:</b> {b.text}
              </div>
            ))}
          </div>
        )}
        {isOnline && takebackReq && !takebackReq.mine && !result && screen === 'game' && !isSpectator && (
          <div className="offer-pill" id="takeback-offer">
            <span>↶ {bot.name} hamlesini geri almak istiyor</span>
            <button className="small-btn" id="btn-takeback-accept" onClick={() => onAnswerTakeback(true)}>
              İzin ver
            </button>
            <button className="small-btn ghost" id="btn-takeback-decline" onClick={() => onAnswerTakeback(false)}>
              Reddet
            </button>
          </div>
        )}
        {isOnline && takebackReq && takebackReq.mine && !result && screen === 'game' && (
          <div className="offer-pill mine">↶ Geri alma isteğin rakibe iletildi</div>
        )}
        {isOnline && drawOffer && !drawOffer.mine && !result && screen === 'game' && (
          <div className="offer-pill" id="draw-offer">
            <span>½ {bot.name} beraberlik teklif ediyor</span>
            <button className="small-btn" id="btn-draw-accept" onClick={() => onAnswerDraw(true)}>
              Kabul et
            </button>
            <button className="small-btn ghost" id="btn-draw-decline" onClick={() => onAnswerDraw(false)}>
              Reddet
            </button>
          </div>
        )}
        {isOnline && drawOffer && drawOffer.mine && !result && screen === 'game' && (
          <div className="offer-pill mine">½ Beraberlik teklifin rakibe iletildi</div>
        )}

        {/* Teslim onayı */}
        {confirmResign && (
          <div className="modal-backdrop" onClick={() => setConfirmResign(false)}>
            <div className="modal small" onClick={(e) => e.stopPropagation()}>
              <h2>Teslim olmak istiyor musun?</h2>
              <p>Maç mağlubiyet olarak kaydedilir ve altın kazanılmaz.</p>
              <div className="modal-actions">
                <button className="modal-btn danger" onClick={onResign}>
                  Teslim Ol
                </button>
                <button className="modal-btn" onClick={() => setConfirmResign(false)}>
                  Vazgeç
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Maç sonu */}
        {showResult && result && (
          <div className="modal-backdrop">
            <div className={`modal result ${result.outcome}`}>
              <div className="result-crown">
                {twoSided ? (result.winner === 'w' ? '♔' : result.winner === 'b' ? '♚' : '½') : result.outcome === 'win' ? '♔' : result.outcome === 'loss' ? '♚' : '½'}
              </div>
              <h2>
                {twoSided
                  ? result.winner === 'w'
                    ? 'Beyaz kazandı!'
                    : result.winner === 'b'
                    ? 'Siyah kazandı!'
                    : 'Berabere'
                  : result.outcome === 'win'
                  ? 'Kazandın!'
                  : result.outcome === 'loss'
                  ? 'Kaybettin'
                  : 'Berabere'}
              </h2>
              <div className="result-reason">
                {REASON_TEXT[result.reason] || result.reason}
                {!twoSided && ` • ${bot.name} (${bot.elo})`}
              </div>
              {!twoSided && (
              <div className="result-stats">
                <div className="rs">
                  <span>Puan</span>
                  <b>
                    {result.newRating}{' '}
                    <em className={result.ratingDelta >= 0 ? 'up' : 'down'}>
                      {result.ratingDelta >= 0 ? '+' : ''}
                      {result.ratingDelta}
                    </em>
                  </b>
                </div>
                <div className="rs">
                  <span>Altın</span>
                  <b className="gold">
                    <span className="coin">●</span> +{goldAnim}
                  </b>
                </div>
                <div className="rs">
                  <span>Hamle</span>
                  <b>{Math.ceil(moves.length / 2)}</b>
                </div>
              </div>
              )}
              {result.storyNote && (
                <div className="result-note story" id="story-note">
                  📖 {result.storyNote}
                </div>
              )}
              {result.firstWin && <div className="result-note">İlk galibiyet bonusu: ödül ×2!</div>}
              {result.achievements && result.achievements.length > 0 && (
                <div className="result-ach" id="result-ach">
                  {result.achievements.map((a) => (
                    <div key={a.id} className="ach-pill" title={a.desc}>
                      <AchievementBadge a={a} size={40} />
                      <span>
                        <b>Başarım: {a.name}</b>
                        <small>+{a.reward} altın</small>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {result.assisted && result.outcome !== 'loss' && (
                <div className="result-note muted">İpucu veya geri al kullanıldığı için ödül yarıya indi.</div>
              )}
              {result.vitray && (
                <div className="result-note" id="vitray-note">
                  {result.vitray === PENDING_KEY
                    ? 'Bütün pencereler dolu. Yeni vitrayının yerini Vitray Galerisi\'nden seçebilirsin.'
                    : 'Bu zafer katedralin penceresine vitray olarak takıldı.'}
                </div>
              )}
              {!twoSided && result.outcome === 'win' && (
                <button className="analyze-btn card-btn" id="btn-victory-card" onClick={() => setCardOpen(true)}>
                  <span>🏆</span> Zafer Kartı
                  <small>Berk Elmalı mühürlü kartı kaydet ya da panoya kopyala</small>
                </button>
              )}
              {moves.length >= 2 && !specialMode && (
                <button className="analyze-btn" id="btn-analyze" onClick={runAnalysis}>
                  <span>🔍</span> Maçı Analiz Et
                  <small>İsabet yüzdesi, hata listesi ve anlatıcı yorumu (çevrimdışı)</small>
                </button>
              )}
              <div className="modal-actions">
                {isOnline ? (
                  <>
                    <button className="modal-btn primary" id="btn-rematch" onClick={onRematch} disabled={rematch.me} hidden={isSpectator}>
                      {rematch.me ? (rematch.opp ? 'Yeni oda kuruluyor…' : 'Rövanş istendi, rakip bekleniyor') : rematch.opp ? 'Rövanşı Kabul Et' : 'Rövanş'}
                    </button>
                    <button
                      className="modal-btn"
                      onClick={() => {
                        goMenu();
                        setScreen('multiplayer');
                      }}
                    >
                      Yeni Oda
                    </button>
                  </>
                ) : sealOn ? (
                  <button
                    className="modal-btn primary"
                    id="btn-seal-continue"
                    onClick={() => {
                      setShowResult(false);
                      goMenu();
                      setScreen('seal');
                    }}
                  >
                    {curRun ? 'Rün Seç' : sealDaily ? 'Günün Seferi' : 'Katedral Mührü'}
                  </button>
                ) : storyCtx ? (
                  (() => {
                    const realm = STORY[storyCtx.realm];
                    const nextIdx = storyCtx.idx + 1;
                    if (result.outcome === 'win' && nextIdx < realm.opponents.length)
                      return (
                        <button
                          className="modal-btn primary"
                          id="btn-story-next"
                          onClick={() => startGame(realm.opponents[nextIdx], 'w', false, { realm: storyCtx.realm, idx: nextIdx })}
                        >
                          Sonraki Düello
                        </button>
                      );
                    if (result.outcome === 'win')
                      return (
                        <button
                          className="modal-btn primary"
                          id="btn-story-map"
                          onClick={() => {
                            const r = Math.min(STORY.length - 1, storyCtx.realm + 1);
                            goMenu();
                            setStoryRealm(r);
                            setScreen('story');
                          }}
                        >
                          {storyCtx.realm + 1 < STORY.length ? 'Sonraki Diyar' : 'Hikâye Haritası'}
                        </button>
                      );
                    return (
                      <button className="modal-btn primary" id="btn-story-retry" onClick={() => startGame(bot, 'w', false, storyCtx)}>
                        Tekrar Dene
                      </button>
                    );
                  })()
                ) : (
                  <button className="modal-btn primary" onClick={() => startGame(bot, colorChoice)}>
                    Rövanş
                  </button>
                )}
                <button
                  className="modal-btn"
                  onClick={() => {
                    const st = storyCtx;
                    goMenu();
                    if (st) {
                      setStoryRealm(st.realm);
                      setScreen('story');
                    } else setScreen('bots');
                  }}
                >
                  {storyCtx ? 'Hikâye Haritası' : isOnline ? 'Bota Karşı Oyna' : 'Başka Rakip'}
                </button>
                <button className="modal-btn" onClick={() => setShowResult(false)}>
                  Tahtayı İncele
                </button>
                {(!specialMode || modeOn === 'chess960') && (
                  <button className="modal-btn" id="btn-pgn" onClick={onCopyPgn}>
                    PGN Kopyala
                  </button>
                )}
                {!specialMode && (
                  <button className="modal-btn" id="btn-fen" onClick={onCopyFen}>
                    FEN Kopyala
                  </button>
                )}
                <button className="modal-btn ghost" onClick={goMenu}>
                  Ana Menü
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Terfi seçimi */}
        {promo && (
          <div
            className="modal-backdrop"
            onClick={() => {
              api().resolvePromotion?.(null);
              setPromo(null);
            }}
          >
            <div className="modal small promo-modal" id="promo-modal" onClick={(e) => e.stopPropagation()}>
              <h2>Piyon terfi ediyor</h2>
              <p>Hangi taşa dönüşsün?</p>
              <div className="promo-row">
                {PROMO_OPTIONS.map((o) => (
                  <button
                    key={o.type}
                    id={`promo-${o.type}`}
                    className={`promo-opt ${promo.color}`}
                    onClick={() => {
                      setPromo(null);
                      play('promote');
                      api().resolvePromotion?.(o.type);
                    }}
                  >
                    <span className="promo-glyph">{PIECE_GLYPH[o.type]}</span>
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="modal-actions">
                <button
                  className="modal-btn ghost"
                  onClick={() => {
                    api().resolvePromotion?.(null);
                    setPromo(null);
                  }}
                >
                  Vazgeç
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Zafer kartı */}
        {cardOpen && result && (
          <div className="modal-backdrop" onClick={() => setCardOpen(false)}>
            <div className="modal card-modal" id="card-modal" onClick={(e) => e.stopPropagation()}>
              <h2>Zafer Kartı</h2>
              <VictoryCanvas
                canvasRef={cardCanvasRef}
                info={{
                  playerName: profile.name,
                  opponent: bot.name,
                  opponentElo: isOnline ? undefined : bot.elo,
                  opponentAvatar: bot.avatar,
                  reason: REASON_TEXT[result.reason] || result.reason,
                  moves: Math.ceil(moves.length / 2),
                  rating: result.newRating,
                  ratingDelta: result.ratingDelta,
                  note: storyCtx ? `Hikâye modu · ${STORY[storyCtx.realm].name}` : bot.quote,
                  badges: showcase.map((id) => {
                    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
                    return { icon: a.icon, ring: TIER_INFO[a.tier].ring };
                  })
                }}
              />
              <div className="modal-actions">
                <button
                  className="modal-btn primary"
                  id="btn-card-save"
                  onClick={async () => {
                    const c = cardCanvasRef.current;
                    if (!c) return;
                    const d = new Date();
                    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
                    const ok = await saveCard(c, `CathedralMate-zafer-${stamp}.png`);
                    showToast(ok ? 'Zafer kartı kaydediliyor' : 'Kart kaydedilemedi');
                  }}
                >
                  Kaydet (PNG)
                </button>
                <button
                  className="modal-btn"
                  id="btn-card-copy"
                  onClick={async () => {
                    const c = cardCanvasRef.current;
                    const ok = c ? await copyCard(c) : false;
                    showToast(ok ? 'Kart panoya kopyalandı. Sohbete yapıştırabilirsin.' : 'Kart panoya kopyalanamadı, Kaydet ile dene');
                  }}
                >
                  Panoya Kopyala
                </button>
                <button className="modal-btn ghost" onClick={() => setCardOpen(false)}>
                  Kapat
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Maç sonu analizi */}
        {analysis && (
          <div className="modal-backdrop">
            <div className="modal analysis-modal" id="analysis-modal">
              <h2>Maç Analizi</h2>
              {analysis.status === 'running' && (
                <div className="an-progress">
                  <div className="an-progress-text">
                    Katedral motoru pozisyonları inceliyor… {analysis.done}/{analysis.total}
                  </div>
                  <div className="an-bar">
                    <i style={{ width: `${Math.round((analysis.done / Math.max(1, analysis.total)) * 100)}%` }} />
                  </div>
                </div>
              )}
              {analysis.status === 'error' && <p>Analiz tamamlanamadı. Tekrar deneyebilirsin.</p>}
              {analysis.status === 'done' && crackHunt !== null && (
                <div className="crack-hunt" id="crack-hunt" role="status">
                  <span>
                    {crackHunt === 'search'
                      ? 'Hataların kırık cama dönüştürülüyor…'
                      : crackHunt > 0
                        ? `${crackHunt} hatan kırık cam oldu. Doğru hamleyi bulup onar.`
                        : 'Bu maçtan kırık cam çıkmadı.'}
                  </span>
                  {crackHunt !== 'search' && crackHunt > 0 && (
                    <button className="small-btn" id="btn-open-cracks" onClick={openCracks}>
                      Camları Onar
                    </button>
                  )}
                </div>
              )}
              {analysis.status === 'done' && analysis.data && (
                <div className="crack-hunt">
                  <span>Katedral Sineması: maçın dönüm noktalarını film olarak izle, videosunu kaydet.</span>
                  <button className="small-btn" id="btn-open-film" onClick={() => openFilm(analysis.data!.moves)}>
                    Filmi İzle
                  </button>
                </div>
              )}
              {analysis.status === 'done' && analysis.data && (
                <AnalysisView data={analysis.data} whiteName={nameOf('w')} blackName={nameOf('b')} />
              )}
              <div className="modal-actions">
                <button className="modal-btn primary" id="btn-analysis-close" onClick={closeAnalysis}>
                  {analysis.status === 'running' ? 'İptal' : 'Kapat'}
                </button>
              </div>
            </div>
          </div>
        )}

        {result && !showResult && !analysis && (
          <button className="reopen-result" onClick={() => setShowResult(true)}>
            Maç sonucu
          </button>
        )}
      </div>

      {ceremony && (
        <button className="vitray-ceremony" id="vitray-ceremony" onClick={ceremony.finish}>
          <span className="vitray-ceremony-title">Zafer Vitrayı</span>
          <span>{`${ceremony.opp} karşısında zafer`}</span>
          <small>Geçmek için tıkla ya da bir tuşa bas</small>
        </button>
      )}

      {toast && <div className="toast">{toast}</div>}
      {invites.length > 0 && screen !== 'auth' && (
        <div className="invite-stack" id="invite-stack">
          {invites.slice(0, 3).map((inv) => (
            <div className="offer-pill invite" key={inv.from}>
              <span>✉ {inv.name} seni maça davet ediyor</span>
              <button className="small-btn" id="btn-invite-accept" onClick={() => onAcceptInvite(inv)}>
                Katıl
              </button>
              <button className="small-btn ghost" onClick={() => onDismissInvite(inv.from)}>
                Yok say
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Değerlendirme grafiği: beyaz alan beyazın, koyu alan siyahın üstünlüğü */
function EvalGraph({ evals, marks }: { evals: number[]; marks: { i: number; color: string }[] }) {
  const W = 600;
  const H = 120;
  const n = Math.max(2, evals.length);
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (cp: number) => H - (winPercent(cp) / 100) * H;
  const pts = evals.map((e, i) => `${x(i).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
  return (
    <svg className="an-graph" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Değerlendirme grafiği">
      <rect x={0} y={0} width={W} height={H} fill="#2b2620" />
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="#ece6d6" />
      <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="#8a7a5c" strokeWidth={1} strokeDasharray="4 4" />
      {marks.map((m) => (
        <circle key={m.i} cx={x(m.i)} cy={y(evals[m.i])} r={4.5} fill={m.color} stroke="#1a1612" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

function AnalysisView({ data, whiteName, blackName }: { data: Analysis; whiteName: string; blackName: string }) {
  const rows: { n: number; w?: Analysis['moves'][number]; b?: Analysis['moves'][number] }[] = [];
  data.moves.forEach((m, i) => {
    const n = Math.floor(i / 2);
    if (!rows[n]) rows[n] = { n: n + 1 };
    if (m.color === 'w') rows[n].w = m;
    else rows[n].b = m;
  });
  const marks = data.moves
    .map((m, i) => ({ i: i + 1, cls: m.cls }))
    .filter((m) => m.cls === 'blunder' || m.cls === 'mistake' || m.cls === 'inaccuracy')
    .map((m) => ({ i: m.i, color: CLASS_INFO[m.cls].color }));
  const order = ['brilliant', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'] as const;
  const cell = (m?: Analysis['moves'][number]) =>
    m ? (
      <span
        className={`an-mv ${m.cls}`}
        title={`${CLASS_INFO[m.cls].label} • ${fmtEval(m.evalAfter, null)}${m.bestSan && m.cls !== 'best' && m.cls !== 'book' ? ` • En iyisi: ${m.bestSan}` : ''}`}
      >
        <i style={{ background: CLASS_INFO[m.cls].color }}>{CLASS_INFO[m.cls].icon}</i>
        {figurine(m.san)}
      </span>
    ) : (
      <span />
    );
  return (
    <div className="an-body">
      <div className="an-acc">
        <div className="an-acc-box w">
          <span>{whiteName}</span>
          <b id="acc-w">{data.accuracy.w.toFixed(1)}%</b>
          <small>İsabet</small>
        </div>
        <div className="an-acc-box b">
          <span>{blackName}</span>
          <b id="acc-b">{data.accuracy.b.toFixed(1)}%</b>
          <small>İsabet</small>
        </div>
      </div>
      <EvalGraph evals={data.evals} marks={marks} />
      {data.narration.length > 0 && (
        <div className="an-narr" id="an-narr">
          <div className="an-narr-title">📜 Katedral Anlatıcısı</div>
          {data.narration.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )}
      <div className="an-cols">
        <table className="an-counts">
          <thead>
            <tr>
              <th />
              <th>Beyaz</th>
              <th>Siyah</th>
            </tr>
          </thead>
          <tbody>
            {order.map((k) => (
              <tr key={k}>
                <td>
                  <i style={{ background: CLASS_INFO[k].color }}>{CLASS_INFO[k].icon}</i> {CLASS_INFO[k].label}
                </td>
                <td>{data.counts.w[k]}</td>
                <td>{data.counts.b[k]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="an-moves">
          {rows.map((r) => (
            <div className="an-row" key={r.n}>
              <span className="mv-n">{r.n}.</span>
              {cell(r.w)}
              {cell(r.b)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Zafer kartını canvas'a çizer (bilgi değişince yeniden çizer) */
function VictoryCanvas({ info, canvasRef }: { info: Parameters<typeof drawVictoryCard>[1]; canvasRef: RefObject<HTMLCanvasElement | null> }) {
  const key = JSON.stringify(info);
  useEffect(() => {
    if (canvasRef.current) drawVictoryCard(canvasRef.current, info);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={canvasRef} className="victory-canvas" width={1200} height={630} />;
}
