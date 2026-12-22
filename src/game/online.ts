// Online çok oyunculu: Firebase Realtime Database + anonim giriş, oda kodu ile eşleşme.
// Bu modül yalnızca "Çok Oyunculu" ekranı açılınca yüklenir; tek oyunculu mod internet istemez.
import { signInAnonymously } from 'firebase/auth';
import {
  ref,
  set,
  get,
  update,
  onValue,
  onChildAdded,
  onChildRemoved,
  onDisconnect,
  push,
  remove,
  runTransaction,
  query,
  orderByChild,
  limitToFirst,
  serverTimestamp,
  type Unsubscribe
} from 'firebase/database';
import { fbAuth, fbDb, withTimeout, FIREBASE_CONFIG } from './firebase';
import RULES_RAW from '../../database.rules.json?raw';

export { FIREBASE_CONFIG };

export type Color = 'w' | 'b';
export type SpellCast = { s: 'freeze' | 'shield' | 'revive'; r: number; c: number };
export type RoomMove = { f: [number, number]; t: [number, number]; by: string; p?: string; ts?: number; sp?: SpellCast };
export type RoomMode = 'standard' | 'duel';
export type RoomClock = { base: number; inc: number };
export type Room = {
  hostUid: string;
  hostName: string;
  hostRating: number;
  hostColor: Color;
  guestUid?: string;
  guestName?: string;
  guestRating?: number;
  status: 'waiting' | 'playing' | 'ended';
  createdAt: number;
  moves?: Record<string, RoomMove>;
  result?: { result: Color | 'draw'; reason: string; by: string };
  presence?: Record<string, boolean>;
  /** Süre kontrolü (dakika + saniye artış); yoksa süresiz */
  clock?: RoomClock;
  /** Beraberlik teklifi: teklif edenin kimliği ve teklif anındaki hamle sayısı */
  offer?: { by: string; ply: number };
  /** Rövanş isteyenler */
  rematch?: Record<string, boolean>;
  /** Rövanş için kurulan yeni oda kodu */
  next?: string;
  /** Oyun türü: klasik ya da Büyücü Düellosu */
  mode?: RoomMode;
  /** Geri alma isteği: isteyen ve istek anındaki hamle sayısı */
  takeback?: { by: string; ply: number };
  /** Hazır mesajlar */
  chat?: Record<string, ChatMsg>;
  /** İzleyiciler */
  spectators?: Record<string, boolean>;
};
export type ChatMsg = { by: string; m: number; ts: number };

/** Hazır mesajlar: odaya yalnızca numarası yazılır, böylece küfür/spam yazılamaz */
export const QUICK_CHAT = [
  '👋 Merhaba!',
  '🍀 İyi şanslar!',
  '👍 Güzel hamle!',
  '😮 Vay be!',
  '🤔 Düşünüyorum…',
  '⏳ Bir dakika',
  '😅 Hata yaptım',
  '🤝 İyi oyundu!',
  '🔁 Rövanş?',
  '🙏 Teşekkürler'
];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // karışan harfler (O/0, I/1) yok

export function friendlyError(e: unknown): string {
  const msg = String((e as { message?: string })?.message || e || '');
  const code = String((e as { code?: string })?.code || '');
  if (code.includes('admin-restricted-operation') || code.includes('operation-not-allowed')) {
    return 'Firebase konsolunda Anonim giriş (Authentication > Sign-in method > Anonymous) açık değil.';
  }
  if (code.includes('network-request-failed') || msg.includes('zaman aşımı')) {
    return 'Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.';
  }
  if (msg.toLowerCase().includes('permission')) {
    return 'Veritabanı erişimi reddedildi. Veritabanı kurallarının yapıştırıldığından emin ol.';
  }
  return msg || 'Bilinmeyen bir hata oluştu.';
}

export async function connect(): Promise<string> {
  const auth = fbAuth();
  // Hesapla giriş yapılmışsa o kimlik kullanılır, yoksa misafir için anonim giriş yapılır
  if (auth.currentUser) return auth.currentUser.uid;
  const cred = await withTimeout(signInAnonymously(auth), 15000, 'Bağlantı zaman aşımı');
  return cred.user.uid;
}

function database() {
  return fbDb();
}

function randomCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

async function markPresence(code: string, uid: string) {
  const pRef = ref(database(), `rooms/${code}/presence/${uid}`);
  await set(pRef, true);
  await onDisconnect(pRef).set(false);
}

export async function createRoom(
  name: string,
  rating: number,
  colorChoice: Color | 'random',
  clock: RoomClock | null = null,
  mode: RoomMode = 'standard'
) {
  const uid = await connect();
  const hostColor: Color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = randomCode();
    const room: Room = {
      hostUid: uid,
      hostName: name.slice(0, 18) || 'Oyuncu',
      hostRating: Math.round(rating),
      hostColor,
      status: 'waiting',
      createdAt: serverTimestamp() as unknown as number
    };
    if (clock && clock.base > 0) room.clock = { base: clock.base, inc: clock.inc };
    if (mode === 'duel') room.mode = 'duel';
    try {
      await withTimeout(set(ref(database(), `rooms/${code}`), room), 15000, 'Bağlantı zaman aşımı');
      await markPresence(code, uid);
      return { code, uid, color: hostColor };
    } catch (e) {
      // aynı kod başkasında varsa kurallar yazmayı reddeder, yeni kod dene
      if (!String((e as Error).message || '').toLowerCase().includes('permission') || attempt === 5) throw e;
    }
  }
  throw new Error('Oda kurulamadı');
}

export async function joinRoom(rawCode: string, name: string, rating: number) {
  const uid = await connect();
  const code = normalizeCode(rawCode);
  if (code.length !== 5) throw new Error('Oda kodu 5 karakter olmalı.');
  const snap = await withTimeout(get(ref(database(), `rooms/${code}`)), 15000, 'Bağlantı zaman aşımı');
  if (!snap.exists()) throw new Error('Bu kodla bir oda bulunamadı.');
  const room = snap.val() as Room;
  if (room.hostUid === uid) throw new Error('Kendi kurduğun odaya katılamazsın.');
  if (room.guestUid && room.guestUid !== uid) throw new Error('Bu oda dolu.');
  if (room.status === 'ended') throw new Error('Bu odadaki maç bitmiş.');
  if (!room.guestUid) {
    await update(ref(database(), `rooms/${code}`), {
      guestUid: uid,
      guestName: name.slice(0, 18) || 'Oyuncu',
      guestRating: Math.round(rating),
      status: 'playing'
    });
  }
  await markPresence(code, uid);
  const color: Color = room.hostColor === 'w' ? 'b' : 'w';
  return { code, uid, color, room };
}

export function watchRoom(code: string, cb: (room: Room | null) => void): Unsubscribe {
  return onValue(ref(database(), `rooms/${code}`), (s) => cb(s.exists() ? (s.val() as Room) : null));
}

export function watchMoves(code: string, cb: (index: number, move: RoomMove) => void): Unsubscribe {
  return onChildAdded(ref(database(), `rooms/${code}/moves`), (s) => {
    cb(Number(s.key), s.val() as RoomMove);
  });
}
/** Geri alma onaylanınca silinen hamleler */
export function watchMovesRemoved(code: string, cb: (index: number) => void): Unsubscribe {
  return onChildRemoved(ref(database(), `rooms/${code}/moves`), (s) => cb(Number(s.key)));
}

export async function sendMove(
  code: string,
  index: number,
  uid: string,
  f: [number, number],
  t: [number, number],
  promotion?: string | null,
  spell?: SpellCast | null
) {
  // ts: sunucu zamanı; iki oyuncunun saati de bu zamanlardan hesaplanır
  const mv: RoomMove = { f, t, by: uid, ts: serverTimestamp() as unknown as number };
  if (promotion) mv.p = promotion;
  if (spell) mv.sp = { s: spell.s, r: spell.r, c: spell.c };
  await set(ref(database(), `rooms/${code}/moves/${index}`), mv);
}

export async function sendResult(code: string, uid: string, result: Color | 'draw', reason: string) {
  try {
    const rRef = ref(database(), `rooms/${code}/result`);
    const existing = await get(rRef);
    if (existing.exists()) return;
    await set(rRef, { result, reason, by: uid });
    await update(ref(database(), `rooms/${code}`), { status: 'ended' });
  } catch (e) {
    // sonuç zaten yazılmışsa sorun değil
  }
}

// Sunucu saati ile bilgisayar saati arasındaki fark (ms): sunucu zamanı = Date.now() + fark
let serverOffset = 0;
let offsetWatch: Unsubscribe | null = null;
export function watchServerOffset() {
  if (offsetWatch) return;
  offsetWatch = onValue(ref(database(), '.info/serverTimeOffset'), (s) => {
    serverOffset = Number(s.val()) || 0;
  });
}
export function serverNow() {
  return Date.now() + serverOffset;
}

/** Beraberlik teklif et (ply: teklif anındaki hamle sayısı) */
export async function offerDraw(code: string, uid: string, ply: number) {
  await set(ref(database(), `rooms/${code}/offer`), { by: uid, ply });
}
/** Teklifi geri çek ya da reddet */
export async function clearOffer(code: string) {
  try {
    await set(ref(database(), `rooms/${code}/offer`), null);
  } catch (e) {}
}

/** Rövanş isteği */
export async function requestRematch(code: string, uid: string) {
  await set(ref(database(), `rooms/${code}/rematch/${uid}`), true);
}
/** Oda sahibi rövanş odasını kurunca eski odaya yeni kodu yazar */
export async function setNextRoom(code: string, next: string) {
  await set(ref(database(), `rooms/${code}/next`), next);
}

// ---------------------------------------------------------------------------
// Geri alma isteği: isteyen yazar, rakip onaylarsa son hamleleri ve isteği tek seferde siler
// ---------------------------------------------------------------------------
export async function requestTakeback(code: string, uid: string, ply: number) {
  await set(ref(database(), `rooms/${code}/takeback`), { by: uid, ply });
}
export async function clearTakeback(code: string) {
  try {
    await set(ref(database(), `rooms/${code}/takeback`), null);
  } catch (e) {}
}
/** Rakip onaylar: isteyenin son hamlesine kadar (isteyen sıradaysa 2, değilse 1 yarım hamle) silinir */
export async function acceptTakeback(code: string, fromPly: number, toPly: number) {
  const upd: Record<string, null> = { takeback: null };
  for (let i = fromPly; i < toPly; i++) upd[`moves/${i}`] = null;
  await update(ref(database(), `rooms/${code}`), upd);
}

// ---------------------------------------------------------------------------
// Hazır mesajlar ve ping
// ---------------------------------------------------------------------------
export async function sendChat(code: string, uid: string, m: number) {
  await push(ref(database(), `rooms/${code}/chat`), { by: uid, m, ts: serverTimestamp() });
}
export function watchChat(code: string, cb: (msg: ChatMsg, key: string) => void): Unsubscribe {
  return onChildAdded(ref(database(), `rooms/${code}/chat`), (s) => cb(s.val() as ChatMsg, String(s.key)));
}
/** Sunucuya gidiş-dönüş süresi (ms) */
export async function measurePing(code: string, uid: string): Promise<number> {
  const t0 = performance.now();
  await withTimeout(set(ref(database(), `rooms/${code}/ping/${uid}`), serverTimestamp()), 8000, 'ping');
  return Math.round(performance.now() - t0);
}
/** Firebase bağlantısı var mı */
export function watchConnected(cb: (on: boolean) => void): Unsubscribe {
  return onValue(ref(database(), '.info/connected'), (s) => cb(s.val() === true));
}

// ---------------------------------------------------------------------------
// İzleyici: odayı yalnızca okur; biten maçlar da aynı yolla baştan izlenebilir (tekrar)
// ---------------------------------------------------------------------------
export async function spectateRoom(rawCode: string) {
  const uid = await connect();
  const code = normalizeCode(rawCode);
  if (code.length !== 5) throw new Error('Oda kodu 5 karakter olmalı.');
  const snap = await withTimeout(get(ref(database(), `rooms/${code}`)), 15000, 'Bağlantı zaman aşımı');
  if (!snap.exists()) throw new Error('Bu kodla bir oda bulunamadı.');
  const room = snap.val() as Room;
  if (!room.guestUid) throw new Error('Bu odada maç henüz başlamadı.');
  if (room.status !== 'ended') {
    const sRef = ref(database(), `rooms/${code}/spectators/${uid}`);
    try {
      await set(sRef, true);
      await onDisconnect(sRef).remove();
    } catch (e) {}
  }
  return { code, uid, room };
}
export async function leaveSpectate(code: string, uid: string) {
  try {
    await remove(ref(database(), `rooms/${code}/spectators/${uid}`));
  } catch (e) {}
}

// ---------------------------------------------------------------------------
// Rastgele eşleşme: queue/$uid. Yeni gelen, kendinden eski bekleyeni (aynı süre ayarı) talep eder.
// Talep eden önce kendi kaydını kilitler (match = 'busy'), oda kurar, sonra rakibin kaydına oda kodunu
// işlemle (transaction) yazar. Bekleyen taraf kaydına kod yazılınca odaya katılır.
// ---------------------------------------------------------------------------
export type QueueEntry = { name: string; rating: number; clock: string; ts: number; match?: string };
export type MatchHandle = { cancel: () => Promise<void> };

export async function findMatch(
  name: string,
  rating: number,
  clockId: string,
  clock: RoomClock | null,
  mode: RoomMode,
  onMatched: (r: { code: string; uid: string; color: Color; host: boolean; oppName: string; oppRating: number; room?: Room }) => void,
  onError: (e: unknown) => void
): Promise<MatchHandle> {
  const uid = await connect();
  const db = database();
  const meRef = ref(db, `queue/${uid}`);
  let done = false;
  let busy = false;
  // aynı süre ayarı ve aynı oyun türü (klasik / Büyücü Düellosu) seçenler eşleşir
  const queueKey = mode === 'duel' ? `${clockId}|duel` : clockId;
  const entry: QueueEntry = { name: name.slice(0, 18) || 'Oyuncu', rating: Math.round(rating), clock: queueKey, ts: serverTimestamp() as unknown as number };
  await withTimeout(set(meRef, entry), 15000, 'Bağlantı zaman aşımı');
  await onDisconnect(meRef).remove();
  const finish = async () => {
    done = true;
    unsubQ();
    unsubMe();
    try {
      await onDisconnect(meRef).cancel();
      await remove(meRef);
    } catch (e) {}
  };
  // Bize oda kodu yazıldıysa: biz misafiriz
  const unsubMe = onValue(meRef, (s) => {
    if (done || busy) return;
    const me = s.val() as QueueEntry | null;
    if (!me || !me.match || me.match === 'busy') return;
    const code = me.match;
    finish().then(() =>
      joinRoom(code, entry.name, entry.rating).then(
        (j) => onMatched({ code: j.code, uid: j.uid, color: j.color, host: false, oppName: j.room.hostName, oppRating: j.room.hostRating, room: j.room }),
        onError
      )
    );
  });
  // Bekleyenler listesi: kendinden eski, aynı süreli, boşta biri varsa talep et
  const unsubQ = onValue(query(ref(db, 'queue'), orderByChild('ts'), limitToFirst(50)), (s) => {
    if (done || busy) return;
    const all = (s.val() || {}) as Record<string, QueueEntry>;
    const mine = all[uid];
    if (!mine || typeof mine.ts !== 'number' || mine.match) return;
    const cands = Object.entries(all)
      .filter(([k, e]) => k !== uid && e && !e.match && e.clock === queueKey && typeof e.ts === 'number' && (e.ts < mine.ts || (e.ts === mine.ts && k < uid)))
      .sort((a, b) => a[1].ts - b[1].ts);
    if (!cands.length) return;
    const [oppUid, opp] = cands[0];
    busy = true;
    claim(oppUid, opp).finally(() => {
      busy = false;
    });
  });
  const claim = async (oppUid: string, opp: QueueEntry) => {
    // kendi kaydını kilitle: o sırada başkası bizi talep ettiyse vazgeç
    const lock = await runTransaction(ref(db, `queue/${uid}/match`), (cur) => (cur == null ? 'busy' : undefined));
    if (!lock.committed) return;
    let roomCode: string | null = null;
    try {
      const created = await createRoom(entry.name, entry.rating, 'random', clock, mode);
      roomCode = created.code;
      // rakip o arada sıradan çıktıysa kurallar yazmayı reddeder: bu da "talep başarısız" demektir
      const tx = await runTransaction(ref(db, `queue/${oppUid}/match`), (cur) => (cur == null ? created.code : undefined)).catch(() => ({ committed: false }));
      if (!tx.committed) {
        // rakip başkasıyla eşleşti: odayı kapat, kilidi aç, sıraya dön
        await set(ref(db, `rooms/${created.code}/status`), 'ended').catch(() => {});
        await runTransaction(ref(db, `queue/${uid}/match`), (cur) => (cur === 'busy' || cur == null ? null : undefined));
        return;
      }
      await finish();
      onMatched({ code: created.code, uid, color: created.color, host: true, oppName: opp.name, oppRating: opp.rating });
    } catch (e) {
      if (roomCode) await set(ref(db, `rooms/${roomCode}/status`), 'ended').catch(() => {});
      await runTransaction(ref(db, `queue/${uid}/match`), (cur) => (cur === 'busy' || cur == null ? null : undefined)).catch(() => {});
      if (!done) onError(e);
    }
  };
  return { cancel: finish };
}

// ---------------------------------------------------------------------------
// Arkadaşlar (hesap gerekir): users/$uid/friends/$fuid = ad, status/$uid = çevrimiçi durumu,
// invites/$alici/$gonderen = oda daveti
// ---------------------------------------------------------------------------
export type FriendStatus = { on: boolean; name: string; ts?: number };
export type Invite = { name: string; code: string; ts: number };

export async function goOnline(name: string): Promise<Unsubscribe> {
  const uid = await connect();
  const sRef = ref(database(), `status/${uid}`);
  const unsub = onValue(ref(database(), '.info/connected'), async (s) => {
    if (s.val() !== true) return;
    try {
      await onDisconnect(sRef).set({ on: false, name: name.slice(0, 18), ts: serverTimestamp() });
      await set(sRef, { on: true, name: name.slice(0, 18), ts: serverTimestamp() });
    } catch (e) {}
  });
  return () => {
    unsub();
    set(sRef, { on: false, name: name.slice(0, 18), ts: serverTimestamp() }).catch(() => {});
  };
}
export async function addFriend(uid: string, username: string) {
  const lower = username.trim().toLowerCase();
  if (lower.length < 3) throw new Error('Kullanıcı adı en az 3 harf olmalı.');
  const snap = await withTimeout(get(ref(database(), `usernames/${lower}`)), 15000, 'Bağlantı zaman aşımı');
  if (!snap.exists()) throw new Error('Bu kullanıcı adıyla bir oyuncu bulunamadı.');
  const fuid = String(snap.val());
  if (fuid === uid) throw new Error('Kendini arkadaş olarak ekleyemezsin.');
  await set(ref(database(), `users/${uid}/friends/${fuid}`), username.trim().slice(0, 18));
  return fuid;
}
export async function removeFriend(uid: string, fuid: string) {
  await remove(ref(database(), `users/${uid}/friends/${fuid}`));
}
export function watchFriends(uid: string, cb: (list: { uid: string; name: string }[]) => void): Unsubscribe {
  return onValue(ref(database(), `users/${uid}/friends`), (s) => {
    const v = (s.val() || {}) as Record<string, string>;
    cb(Object.entries(v).map(([k, n]) => ({ uid: k, name: String(n) })));
  });
}
export function watchStatus(fuid: string, cb: (st: FriendStatus | null) => void): Unsubscribe {
  return onValue(ref(database(), `status/${fuid}`), (s) => cb(s.exists() ? (s.val() as FriendStatus) : null));
}
export async function sendInvite(fromUid: string, toUid: string, name: string, code: string) {
  await set(ref(database(), `invites/${toUid}/${fromUid}`), { name: name.slice(0, 18), code, ts: serverTimestamp() });
}
export function watchInvites(uid: string, cb: (list: (Invite & { from: string })[]) => void): Unsubscribe {
  return onValue(ref(database(), `invites/${uid}`), (s) => {
    const v = (s.val() || {}) as Record<string, Invite>;
    cb(Object.entries(v).map(([from, inv]) => ({ ...inv, from })));
  });
}
export async function clearInvite(toUid: string, fromUid: string) {
  try {
    await remove(ref(database(), `invites/${toUid}/${fromUid}`));
  } catch (e) {}
}

/** Davet bağlantısı: masaüstü uygulaması cathedralmate://join/KOD adresini açar */
export function inviteLink(code: string) {
  return `cathedralmate://join/${code}`;
}

export async function leaveRoom(code: string, uid: string) {
  try {
    await set(ref(database(), `rooms/${code}/presence/${uid}`), false);
  } catch (e) {}
}

// Veritabanı kuralları tek kaynaktan gelir (Firebase konsoluna yapıştırılan dosya)
export const DATABASE_RULES: string = RULES_RAW;
