// Oyuncu hesapları: Firebase e-posta/şifre girişi, benzersiz kullanıcı adı ve bulutta profil.
// Misafir (anonim) oturumlar burada "giriş yapılmamış" sayılır.
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as updateAuthProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signOut,
  type User
} from 'firebase/auth';
import { ref, get, set, remove, onValue, runTransaction } from 'firebase/database';
import { fbAuth, fbDb, withTimeout } from './firebase';
import { normalizeProfile, resolveProfiles, type Profile } from './profile';

export type Account = {
  uid: string;
  email: string;
  username: string;
  verified: boolean;
};

// ---------------------------------------------------------------------------
// Alan kontrolleri (arayüz anlık gösterir, sunucuya gitmeden önce de çalışır)
// ---------------------------------------------------------------------------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[A-Za-z0-9_çğıöşüÇĞİÖŞÜ]+$/;

export function validateEmail(v: string): string | null {
  const s = v.trim();
  if (!s) return 'E-posta gerekli.';
  if (s.length > 254 || !EMAIL_RE.test(s)) return 'Geçerli bir e-posta adresi gir (ornek@mail.com).';
  return null;
}

export function validateUsername(v: string): string | null {
  const s = v.trim();
  if (!s) return 'Kullanıcı adı gerekli.';
  if (s.length < 3) return 'Kullanıcı adı en az 3 karakter olmalı.';
  if (s.length > 18) return 'Kullanıcı adı en fazla 18 karakter olabilir.';
  if (!USERNAME_RE.test(s)) return 'Yalnızca harf, rakam ve alt çizgi (_) kullanılabilir.';
  if (/^_|_$/.test(s)) return 'Kullanıcı adı alt çizgiyle başlayamaz ya da bitemez.';
  return null;
}

export function validatePassword(v: string): string | null {
  if (!v) return 'Şifre gerekli.';
  if (v.length < 8) return 'Şifre en az 8 karakter olmalı.';
  if (v.length > 64) return 'Şifre en fazla 64 karakter olabilir.';
  if (!/[A-Za-zçğıöşüÇĞİÖŞÜ]/.test(v) || !/\d/.test(v)) return 'Şifre en az bir harf ve bir rakam içermeli.';
  if (/\s/.test(v)) return 'Şifre boşluk içeremez.';
  return null;
}

/** 0 (çok zayıf) .. 4 (çok güçlü) */
export function passwordStrength(v: string): number {
  if (!v) return 0;
  let score = 0;
  if (v.length >= 8) score++;
  if (v.length >= 12) score++;
  if (/[a-zçğıöşü]/.test(v) && /[A-ZÇĞİÖŞÜ]/.test(v)) score++;
  if (/\d/.test(v) && /[^A-Za-z0-9çğıöşüÇĞİÖŞÜ]/.test(v)) score++;
  if (validatePassword(v)) score = Math.min(score, 1);
  return Math.max(1, Math.min(4, score));
}

export const STRENGTH_LABEL = ['', 'Zayıf', 'Orta', 'İyi', 'Güçlü'];

function usernameKey(name: string) {
  return name.trim().toLocaleLowerCase('tr-TR');
}

// ---------------------------------------------------------------------------
// Hata mesajları
// ---------------------------------------------------------------------------
export function authErrorText(e: unknown): string {
  const code = String((e as { code?: string })?.code || '');
  const msg = String((e as { message?: string })?.message || e || '');
  const map: Record<string, string> = {
    'auth/email-already-in-use': 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.',
    'auth/invalid-email': 'E-posta adresi geçersiz.',
    'auth/weak-password': 'Şifre çok zayıf. En az 8 karakter, harf ve rakam kullan.',
    'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
    'auth/invalid-login-credentials': 'E-posta ya da şifre hatalı.',
    'auth/wrong-password': 'E-posta ya da şifre hatalı.',
    'auth/user-not-found': 'E-posta ya da şifre hatalı.',
    'auth/user-disabled': 'Bu hesap devre dışı bırakılmış.',
    'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.',
    'auth/network-request-failed': 'Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.',
    'auth/requires-recent-login': 'Güvenlik için tekrar giriş yapman gerekiyor.',
    'auth/operation-not-allowed':
      'Firebase konsolunda E-posta/Şifre girişi açık değil (Authentication > Sign-in method).',
    'auth/missing-password': 'Şifre gerekli.',
    'auth/missing-email': 'E-posta gerekli.',
    timeout: 'Sunucu yanıt vermedi. İnternet bağlantını kontrol et.',
    'username-taken': 'Bu kullanıcı adı alınmış, başka bir tane dene.'
  };
  if (map[code]) return map[code];
  if (msg.toLowerCase().includes('permission')) {
    return 'Veritabanı erişimi reddedildi. Güncel veritabanı kurallarının yayınlandığından emin ol.';
  }
  return msg.replace(/^Firebase:\s*/, '') || 'Bilinmeyen bir hata oluştu.';
}

function codedError(code: string) {
  return Object.assign(new Error(code), { code });
}

// ---------------------------------------------------------------------------
// Oturum
// ---------------------------------------------------------------------------
function toAccount(u: User | null): Account | null {
  if (!u || u.isAnonymous || !u.email) return null;
  return {
    uid: u.uid,
    email: u.email,
    username: u.displayName || u.email.split('@')[0],
    verified: u.emailVerified
  };
}

/** Oturum değişimini dinler. İlk çağrı kayıtlı oturum geri yüklenince gelir. */
export function watchAccount(cb: (a: Account | null) => void) {
  return onAuthStateChanged(fbAuth(), (u) => cb(toAccount(u)));
}

export function currentAccount(): Account | null {
  return toAccount(fbAuth().currentUser);
}

export async function isUsernameAvailable(name: string, ownUid?: string) {
  const snap = await withTimeout(get(ref(fbDb(), `usernames/${usernameKey(name)}`)), 12000);
  return !snap.exists() || snap.val() === ownUid;
}

async function claimUsername(name: string, uid: string) {
  try {
    await withTimeout(set(ref(fbDb(), `usernames/${usernameKey(name)}`), uid), 12000);
  } catch (e) {
    if (String((e as Error).message || '').toLowerCase().includes('permission')) throw codedError('username-taken');
    throw e;
  }
}

export async function register(opts: {
  username: string;
  email: string;
  password: string;
  remember: boolean;
}): Promise<Account> {
  const auth = fbAuth();
  const username = opts.username.trim();
  if (!(await isUsernameAvailable(username))) throw codedError('username-taken');
  await setPersistence(auth, opts.remember ? browserLocalPersistence : browserSessionPersistence);
  const cred = await withTimeout(createUserWithEmailAndPassword(auth, opts.email.trim(), opts.password), 20000);
  try {
    await claimUsername(username, cred.user.uid);
  } catch (e) {
    // Ad son anda başkası tarafından alındıysa yarım hesabı geri al
    try {
      await cred.user.delete();
    } catch (e2) {}
    throw e;
  }
  await updateAuthProfile(cred.user, { displayName: username });
  sendEmailVerification(cred.user).catch(() => {});
  return { uid: cred.user.uid, email: cred.user.email || opts.email, username, verified: false };
}

export async function login(email: string, password: string, remember: boolean): Promise<Account> {
  const auth = fbAuth();
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const cred = await withTimeout(signInWithEmailAndPassword(auth, email.trim(), password), 20000);
  return toAccount(cred.user)!;
}

export async function resetPassword(email: string) {
  try {
    await withTimeout(sendPasswordResetEmail(fbAuth(), email.trim()), 15000);
  } catch (e) {
    // Hesap var mı yok mu belli etmemek için "kullanıcı yok" hatası gizlenir
    if (String((e as { code?: string }).code) === 'auth/user-not-found') return;
    throw e;
  }
}

export async function resendVerification() {
  const u = fbAuth().currentUser;
  if (!u) throw new Error('Oturum açık değil.');
  await withTimeout(sendEmailVerification(u), 15000);
}

/** E-postadaki doğrulama bağlantısına tıklandıysa durumu yeniler */
export async function refreshAccount(): Promise<Account | null> {
  const u = fbAuth().currentUser;
  if (!u) return null;
  await withTimeout(u.reload(), 12000);
  return toAccount(fbAuth().currentUser);
}

export async function changeUsername(newName: string): Promise<Account> {
  const u = fbAuth().currentUser;
  if (!u || u.isAnonymous) throw new Error('Oturum açık değil.');
  const name = newName.trim();
  const oldName = u.displayName || '';
  if (usernameKey(name) !== usernameKey(oldName)) {
    if (!(await isUsernameAvailable(name, u.uid))) throw codedError('username-taken');
    await claimUsername(name, u.uid);
    if (oldName) remove(ref(fbDb(), `usernames/${usernameKey(oldName)}`)).catch(() => {});
  }
  await updateAuthProfile(u, { displayName: name });
  return toAccount(u)!;
}

export async function changePassword(current: string, next: string) {
  const u = fbAuth().currentUser;
  if (!u || !u.email) throw new Error('Oturum açık değil.');
  try {
    await withTimeout(reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current)), 15000);
  } catch (e) {
    const code = String((e as { code?: string }).code || '');
    if (code.includes('credential') || code.includes('password')) throw new Error('Mevcut şifre hatalı.');
    throw e;
  }
  await withTimeout(updatePassword(u, next), 15000);
}

export async function logout() {
  warm?.stop();
  warm = null;
  await signOut(fbAuth());
}

// ---------------------------------------------------------------------------
// Bulut profili
// ---------------------------------------------------------------------------
let warm: { uid: string; stop: () => void } | null = null;
/** Buluttaki profili dinler: kayıt tek istekte, pencere kapanırken de tamamlanabilsin */
function keepWarm(uid: string) {
  if (warm?.uid === uid) return;
  warm?.stop();
  warm = { uid, stop: onValue(ref(fbDb(), `users/${uid}/profile`), () => {}, () => (warm = null)) };
}

/** Profili buluta yazar. Buluttaki kayıt aynı işlemde okunur; okunamadan üzerine yazılmaz. */
export async function syncCloudProfile(uid: string, local: Profile, o: { fresh: boolean; seen: number | null }) {
  keepWarm(uid);
  let out = { profile: local, cloudWon: false };
  await withTimeout(
    runTransaction(
      ref(fbDb(), `users/${uid}/profile`),
      (cur) => {
        out = resolveProfiles(local, cur ? normalizeProfile(cur) : null, o);
        // Firebase boş nesne/dizi saklamaz; normalizeProfile okurken tamamlar
        return JSON.parse(JSON.stringify({ ...out.profile, name: local.name }));
      },
      { applyLocally: false }
    ),
    15000
  );
  return out;
}
