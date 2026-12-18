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
  onDisconnect,
  serverTimestamp,
  type Unsubscribe
} from 'firebase/database';
import { fbAuth, fbDb, withTimeout, FIREBASE_CONFIG } from './firebase';

export { FIREBASE_CONFIG };

export type Color = 'w' | 'b';
export type RoomMove = { f: [number, number]; t: [number, number]; by: string; p?: string; ts?: number };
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
};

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

export async function createRoom(name: string, rating: number, colorChoice: Color | 'random', clock: RoomClock | null = null) {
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

export async function sendMove(
  code: string,
  index: number,
  uid: string,
  f: [number, number],
  t: [number, number],
  promotion?: string | null
) {
  // ts: sunucu zamanı; iki oyuncunun saati de bu zamanlardan hesaplanır
  const mv: RoomMove = { f, t, by: uid, ts: serverTimestamp() as unknown as number };
  if (promotion) mv.p = promotion;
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

export async function leaveRoom(code: string, uid: string) {
  try {
    await set(ref(database(), `rooms/${code}/presence/${uid}`), false);
  } catch (e) {}
}

export const DATABASE_RULES = `{
  "rules": {
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid",
        "profile": {
          ".validate": "newData.hasChildren(['name', 'gold', 'rating', 'updatedAt']) && newData.child('gold').isNumber() && newData.child('rating').isNumber()"
        }
      }
    },
    "usernames": {
      "$name": {
        ".read": true,
        ".write": "auth != null && ((!data.exists() && newData.val() === auth.uid) || (data.val() === auth.uid && !newData.exists()))",
        ".validate": "newData.isString() && $name.length >= 3 && $name.length <= 18"
      }
    },
    "rooms": {
      "$code": {
        ".read": "auth != null",
        ".write": "auth != null && !data.exists() && newData.child('hostUid').val() === auth.uid",
        ".validate": "$code.length === 5 && newData.hasChildren(['hostUid', 'hostColor', 'status'])",
        "guestUid": {
          ".write": "auth != null && !data.exists() && newData.val() === auth.uid"
        },
        "guestName": {
          ".write": "auth != null && newData.parent().child('guestUid').val() === auth.uid",
          ".validate": "newData.isString() && newData.val().length <= 18"
        },
        "guestRating": {
          ".write": "auth != null && newData.parent().child('guestUid').val() === auth.uid",
          ".validate": "newData.isNumber()"
        },
        "status": {
          ".write": "auth != null && (data.parent().child('hostUid').val() === auth.uid || newData.parent().child('guestUid').val() === auth.uid)",
          ".validate": "newData.val() === 'waiting' || newData.val() === 'playing' || newData.val() === 'ended'"
        },
        "moves": {
          "$i": {
            ".write": "auth != null && !data.exists() && (data.parent().parent().child('hostUid').val() === auth.uid || data.parent().parent().child('guestUid').val() === auth.uid)",
            ".validate": "newData.hasChildren(['f', 't', 'by']) && newData.child('by').val() === auth.uid && (!newData.hasChild('ts') || newData.child('ts').val() === now)"
          }
        },
        "result": {
          ".write": "auth != null && !data.exists() && (data.parent().child('hostUid').val() === auth.uid || data.parent().child('guestUid').val() === auth.uid)",
          ".validate": "newData.hasChildren(['result', 'reason', 'by']) && newData.child('by').val() === auth.uid"
        },
        "presence": {
          "$uid": {
            ".write": "auth != null && auth.uid === $uid",
            ".validate": "newData.isBoolean()"
          }
        },
        "offer": {
          ".write": "auth != null && (data.parent().child('hostUid').val() === auth.uid || data.parent().child('guestUid').val() === auth.uid)",
          ".validate": "newData.hasChildren(['by', 'ply']) && newData.child('by').val() === auth.uid && newData.child('ply').isNumber()"
        },
        "rematch": {
          "$uid": {
            ".write": "auth != null && auth.uid === $uid && (data.parent().parent().child('hostUid').val() === auth.uid || data.parent().parent().child('guestUid').val() === auth.uid)",
            ".validate": "newData.isBoolean()"
          }
        },
        "next": {
          ".write": "auth != null && !data.exists() && data.parent().child('hostUid').val() === auth.uid",
          ".validate": "newData.isString() && newData.val().length === 5"
        }
      }
    }
  }
}`;
