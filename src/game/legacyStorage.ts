// Oyunun önceki adından kalan tarayıcı kayıt anahtarlarını yeni adlara taşır.
// Diğer modüller localStorage'ı okumadan önce, main.tsx'te ilk iş olarak yüklenir.
// Eski anahtarlar silinmez; böylece eski bir sürüm açılırsa da veriler yerinde kalır.

const PREFIX_MAP: Array<[string, string]> = [
  ['wizard_chess_profile_', 'cathedral_mate_profile_'],
];

const KEY_MAP: Record<string, string> = {
  wizard_chess_token: 'cathedral_mate_token',
  wc_guest_mode: 'cm_guest_mode',
  wc_last_email: 'cm_last_email',
  wc_firebase_emulator: 'cm_firebase_emulator',
};

const DONE_FLAG = 'cm_legacy_keys_migrated_v1';

export function migrateLegacyStorage(store: Storage = window.localStorage): number {
  let moved = 0;
  try {
    if (store.getItem(DONE_FLAG) === '1') return 0;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k) keys.push(k);
    }
    for (const oldKey of keys) {
      let newKey = KEY_MAP[oldKey];
      if (!newKey) {
        const hit = PREFIX_MAP.find(([from]) => oldKey.startsWith(from));
        if (hit) newKey = hit[1] + oldKey.slice(hit[0].length);
      }
      if (!newKey || store.getItem(newKey) !== null) continue;
      const value = store.getItem(oldKey);
      if (value === null) continue;
      store.setItem(newKey, value);
      moved++;
    }
    store.setItem(DONE_FLAG, '1');
  } catch {
    // Depolama erişilemezse oyun yine de açılır; yalnızca eski kayıtlar taşınmamış olur.
  }
  return moved;
}

migrateLegacyStorage();
