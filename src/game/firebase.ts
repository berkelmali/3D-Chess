// Ortak Firebase bağlantısı: hesap sistemi ve çok oyunculu aynı uygulama örneğini kullanır.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, type Database } from 'firebase/database';

// Firebase web yapılandırması. apiKey gizli bir anahtar değildir, projeyi tanıtan bir kimliktir;
// güvenliği veritabanı kuralları ve kimlik doğrulama sağlar.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBr_9CbH-k11jFNErS_vl3JUEROoqaCxNk',
  authDomain: 'wizardgame-5a531.firebaseapp.com',
  databaseURL: 'https://wizardgame-5a531-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'wizardgame-5a531',
  storageBucket: 'wizardgame-5a531.firebasestorage.app',
  messagingSenderId: '899999225712',
  appId: '1:899999225712:web:107ced498f67546d8ca1b5'
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Database | null = null;

function init() {
  if (app) return;
  app = initializeApp(FIREBASE_CONFIG);
  auth = getAuth(app);
  auth.languageCode = 'tr';
  db = getDatabase(app);
  // Geliştirici testi: localStorage 'cm_firebase_emulator' = '1' ise yerel Firebase emülatörü kullanılır
  try {
    if (localStorage.getItem('cm_firebase_emulator') === '1') {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectDatabaseEmulator(db, '127.0.0.1', 9000);
    }
  } catch (e) {}
}

export function fbAuth(): Auth {
  init();
  return auth!;
}

export function fbDb(): Database {
  init();
  return db!;
}

export function withTimeout<T>(p: Promise<T>, ms: number, msg = 'Bağlantı zaman aşımı'): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error(msg), { code: 'timeout' })), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}
