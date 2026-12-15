// Giriş / kayıt / şifre sıfırlama ve hesap ekranları
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Account } from './game/account';
import { play } from './game/sound';

type AccountModule = typeof import('./game/account');

// ---------------------------------------------------------------------------
// Ortak alan bileşenleri
// ---------------------------------------------------------------------------
function Field(props: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  ok?: string | null;
  autoComplete?: string;
  maxLength?: number;
  autoFocus?: boolean;
  hint?: ReactNode;
  disabled?: boolean;
  onBlur?: () => void;
}) {
  const [show, setShow] = useState(false);
  const isPassword = props.type === 'password';
  return (
    <label className={`auth-field ${props.error ? 'has-error' : ''} ${props.ok && !props.error ? 'has-ok' : ''}`}>
      <span className="auth-label">{props.label}</span>
      <span className="auth-input-wrap">
        <input
          id={props.id}
          type={isPassword && !show ? 'password' : isPassword ? 'text' : props.type || 'text'}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onBlur={props.onBlur}
          autoComplete={props.autoComplete}
          maxLength={props.maxLength}
          autoFocus={props.autoFocus}
          disabled={props.disabled}
          spellCheck={false}
          aria-invalid={Boolean(props.error)}
        />
        {isPassword && (
          <button
            type="button"
            className="auth-eye"
            tabIndex={-1}
            onClick={() => setShow((s) => !s)}
            title={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
          >
            {show ? 'Gizle' : 'Göster'}
          </button>
        )}
      </span>
      {props.error ? (
        <span className="auth-msg error">{props.error}</span>
      ) : props.ok ? (
        <span className="auth-msg ok">{props.ok}</span>
      ) : props.hint ? (
        <span className="auth-msg hint">{props.hint}</span>
      ) : null}
    </label>
  );
}

function StrengthMeter({ mod, value }: { mod: AccountModule; value: string }) {
  if (!value) return null;
  const s = mod.passwordStrength(value);
  return (
    <div className={`strength s${s}`}>
      <div className="strength-bars">
        {[1, 2, 3, 4].map((i) => (
          <i key={i} className={i <= s ? 'on' : ''} />
        ))}
      </div>
      <span>Şifre gücü: {mod.STRENGTH_LABEL[s]}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Giriş / Kayıt / Şifremi unuttum
// ---------------------------------------------------------------------------
export function AuthScreen(props: {
  mod: AccountModule | null;
  modError: string | null;
  canGoBack: boolean;
  onBack: () => void;
  onGuest: () => void;
  guestHasProgress: boolean;
  onRegistered: (acc: Account, importGuest: boolean) => void;
  onLoggedIn: (acc: Account) => void;
  beforeRegister: (importGuest: boolean) => void;
  afterRegisterFailed: () => void;
}) {
  const { mod } = props;
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState(() => localStorage.getItem('cm_last_email') || '');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [username, setUsername] = useState('');
  const [remember, setRemember] = useState(true);
  const [importGuest, setImportGuest] = useState(props.guestHasProgress);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nameState, setNameState] = useState<{ name: string; free: boolean | null } | null>(null);
  const nameSeq = useRef(0);

  useEffect(() => {
    setSubmitted(false);
    setTouched({});
    setFormError(null);
    setNotice(null);
    setPassword('');
    setPassword2('');
  }, [tab]);

  // Kullanıcı adı müsait mi (yazmayı bırakınca kontrol edilir)
  useEffect(() => {
    if (tab !== 'register' || !mod) return;
    const name = username.trim();
    if (mod.validateUsername(name)) {
      setNameState(null);
      return;
    }
    const seq = ++nameSeq.current;
    setNameState({ name, free: null });
    const t = window.setTimeout(() => {
      mod
        .isUsernameAvailable(name)
        .then((free) => {
          if (nameSeq.current === seq) setNameState({ name, free });
        })
        .catch(() => {
          if (nameSeq.current === seq) setNameState(null);
        });
    }, 500);
    return () => window.clearTimeout(t);
  }, [username, tab, mod]);

  const show = (k: string) => submitted || touched[k];
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const emailErr = mod ? mod.validateEmail(email) : null;
  const passErrLogin = password ? null : 'Şifre gerekli.';
  const passErr = mod ? mod.validatePassword(password) : null;
  const pass2Err = !password2 ? 'Şifreyi tekrar gir.' : password2 !== password ? 'Şifreler eşleşmiyor.' : null;
  let nameErr = mod ? mod.validateUsername(username) : null;
  if (!nameErr && nameState && nameState.name === username.trim() && nameState.free === false) {
    nameErr = 'Bu kullanıcı adı alınmış.';
  }
  const nameOk =
    !nameErr && nameState && nameState.name === username.trim()
      ? nameState.free === null
        ? 'Kontrol ediliyor…'
        : nameState.free
          ? 'Kullanıcı adı müsait ✓'
          : null
      : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mod || busy) return;
    setSubmitted(true);
    setFormError(null);
    setNotice(null);
    const errs =
      tab === 'login'
        ? [emailErr, passErrLogin]
        : tab === 'register'
          ? [nameErr, emailErr, passErr, pass2Err]
          : [emailErr];
    if (errs.some(Boolean)) {
      play('error');
      return;
    }
    setBusy(true);
    try {
      if (tab === 'login') {
        const acc = await mod.login(email, password, remember);
        localStorage.setItem('cm_last_email', email.trim());
        play('start');
        props.onLoggedIn(acc);
      } else if (tab === 'register') {
        props.beforeRegister(importGuest);
        try {
          const acc = await mod.register({ username, email, password, remember });
          localStorage.setItem('cm_last_email', email.trim());
          play('win');
          props.onRegistered(acc, importGuest);
        } catch (err) {
          props.afterRegisterFailed();
          throw err;
        }
      } else {
        await mod.resetPassword(email);
        play('coin');
        setNotice(
          'Bu e-postaya kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi. Gelen kutunu (ve spam klasörünü) kontrol et.'
        );
      }
    } catch (err) {
      play('error');
      setFormError(mod.authErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-panel">
        {props.canGoBack && (
          <button className="back-btn auth-back" onClick={props.onBack}>
            ← Geri
          </button>
        )}
        <div className="menu-logo">
          <div className="menu-logo-crown">♔</div>
          <div className="menu-logo-title">Cathedral Mate</div>
          <div className="menu-logo-sub">3D Satranç · Katedralde Mat</div>
        </div>

        {tab !== 'forgot' ? (
          <div className="auth-tabs" role="tablist">
            <button
              id="auth-tab-login"
              className={tab === 'login' ? 'active' : ''}
              onClick={() => {
                play('click');
                setTab('login');
              }}
            >
              Giriş Yap
            </button>
            <button
              id="auth-tab-register"
              className={tab === 'register' ? 'active' : ''}
              onClick={() => {
                play('click');
                setTab('register');
              }}
            >
              Kayıt Ol
            </button>
          </div>
        ) : (
          <div className="auth-title">
            <h2>Şifremi unuttum</h2>
            <p>Hesabına bağlı e-postayı yaz, sana şifre sıfırlama bağlantısı gönderelim.</p>
          </div>
        )}

        {!mod && !props.modError && <div className="auth-info">Hesap sistemi yükleniyor…</div>}
        {props.modError && <div className="auth-error">{props.modError}</div>}

        <form className="auth-form" onSubmit={submit} noValidate>
          {tab === 'register' && (
            <Field
              id="auth-username"
              label="Kullanıcı adı"
              value={username}
              onChange={setUsername}
              onBlur={touch('username')}
              error={show('username') || (username && nameErr === 'Bu kullanıcı adı alınmış.') ? nameErr : null}
              ok={nameOk}
              maxLength={18}
              autoComplete="username"
              autoFocus
              hint="3-18 karakter: harf, rakam, alt çizgi. Rakiplerin bu adı görür."
              disabled={busy}
            />
          )}
          <Field
            id="auth-email"
            label="E-posta"
            type="email"
            value={email}
            onChange={setEmail}
            onBlur={touch('email')}
            error={show('email') ? emailErr : null}
            autoComplete="email"
            maxLength={254}
            autoFocus={tab !== 'register'}
            disabled={busy}
          />
          {tab !== 'forgot' && (
            <Field
              id="auth-password"
              label="Şifre"
              type="password"
              value={password}
              onChange={setPassword}
              onBlur={touch('password')}
              error={show('password') ? (tab === 'login' ? passErrLogin : passErr) : null}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              maxLength={64}
              hint={tab === 'register' ? 'En az 8 karakter, en az bir harf ve bir rakam.' : undefined}
              disabled={busy}
            />
          )}
          {tab === 'register' && mod && <StrengthMeter mod={mod} value={password} />}
          {tab === 'register' && (
            <Field
              id="auth-password2"
              label="Şifre (tekrar)"
              type="password"
              value={password2}
              onChange={setPassword2}
              onBlur={touch('password2')}
              error={show('password2') || (password2 && password2.length >= password.length) ? pass2Err : null}
              ok={password2 && !pass2Err ? 'Şifreler eşleşiyor ✓' : null}
              autoComplete="new-password"
              maxLength={64}
              disabled={busy}
            />
          )}

          {tab !== 'forgot' && (
            <label className="auth-check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={busy} />
              <span>Beni hatırla</span>
            </label>
          )}
          {tab === 'register' && props.guestHasProgress && (
            <label className="auth-check">
              <input
                id="auth-import-guest"
                type="checkbox"
                checked={importGuest}
                onChange={(e) => setImportGuest(e.target.checked)}
                disabled={busy}
              />
              <span>Bu bilgisayardaki misafir ilerlememi (altın, puan, skinler) hesaba aktar</span>
            </label>
          )}

          {formError && (
            <div className="auth-error" id="auth-error">
              {formError}
            </div>
          )}
          {notice && <div className="auth-info ok">{notice}</div>}

          <button id="auth-submit" className="menu-btn primary auth-submit" type="submit" disabled={busy || !mod}>
            {busy
              ? 'Lütfen bekle…'
              : tab === 'login'
                ? 'Giriş Yap'
                : tab === 'register'
                  ? 'Hesap Oluştur'
                  : 'Sıfırlama Bağlantısı Gönder'}
          </button>
        </form>

        <div className="auth-links">
          {tab === 'login' && (
            <button className="link-btn" id="auth-forgot" onClick={() => setTab('forgot')}>
              Şifremi unuttum
            </button>
          )}
          {tab === 'forgot' && (
            <button className="link-btn" onClick={() => setTab('login')}>
              ← Girişe dön
            </button>
          )}
        </div>

        <div className="auth-divider">
          <span>ya da</span>
        </div>
        <button id="auth-guest" className="menu-btn ghost auth-guest" onClick={props.onGuest} disabled={busy}>
          Misafir olarak oyna
          <span className="menu-btn-sub">İlerleme yalnızca bu bilgisayarda saklanır</span>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hesap ekranı
// ---------------------------------------------------------------------------
export type SyncState = 'idle' | 'saving' | 'saved' | 'error';

export function AccountScreen(props: {
  mod: AccountModule;
  account: Account;
  sync: SyncState;
  lastSync: number | null;
  onBack: () => void;
  onSyncNow: () => void;
  onAccountChanged: (acc: Account) => void;
  onLogout: () => Promise<void>;
  toast: (m: string) => void;
}) {
  const { mod, account } = props;
  const [name, setName] = useState(account.username);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ err?: string; ok?: string } | null>(null);
  const [cur, setCur] = useState('');
  const [np, setNp] = useState('');
  const [np2, setNp2] = useState('');
  const [pwSubmitted, setPwSubmitted] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ err?: string; ok?: string } | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => setName(account.username), [account.username]);

  const nameErr = mod.validateUsername(name);
  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    setNameMsg(null);
    if (nameErr) {
      setNameMsg({ err: nameErr });
      play('error');
      return;
    }
    if (name.trim() === account.username) {
      setNameMsg({ err: 'Bu zaten mevcut kullanıcı adın.' });
      return;
    }
    setNameBusy(true);
    try {
      const acc = await mod.changeUsername(name);
      props.onAccountChanged(acc);
      setNameMsg({ ok: 'Kullanıcı adı güncellendi ✓' });
      play('coin');
    } catch (err) {
      setNameMsg({ err: mod.authErrorText(err) });
      play('error');
    } finally {
      setNameBusy(false);
    }
  };

  const npErr = mod.validatePassword(np) || (np && np === cur ? 'Yeni şifre eskisiyle aynı olamaz.' : null);
  const np2Err = !np2 ? 'Yeni şifreyi tekrar gir.' : np2 !== np ? 'Şifreler eşleşmiyor.' : null;
  const curErr = cur ? null : 'Mevcut şifre gerekli.';
  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwSubmitted(true);
    setPwMsg(null);
    if (curErr || npErr || np2Err) {
      play('error');
      return;
    }
    setPwBusy(true);
    try {
      await mod.changePassword(cur, np);
      setCur('');
      setNp('');
      setNp2('');
      setPwSubmitted(false);
      setPwMsg({ ok: 'Şifren değiştirildi ✓' });
      play('coin');
    } catch (err) {
      setPwMsg({ err: mod.authErrorText(err) });
      play('error');
    } finally {
      setPwBusy(false);
    }
  };

  const resend = async () => {
    setVerifyBusy(true);
    try {
      await mod.resendVerification();
      props.toast('Doğrulama e-postası gönderildi');
    } catch (err) {
      props.toast(mod.authErrorText(err));
    } finally {
      setVerifyBusy(false);
    }
  };
  const recheck = async () => {
    setVerifyBusy(true);
    try {
      const acc = await mod.refreshAccount();
      if (acc) props.onAccountChanged(acc);
      props.toast(acc?.verified ? 'E-posta doğrulandı ✓' : 'Henüz doğrulanmamış. E-postadaki bağlantıya tıkla.');
    } catch (err) {
      props.toast(mod.authErrorText(err));
    } finally {
      setVerifyBusy(false);
    }
  };

  const syncText =
    props.sync === 'saving'
      ? 'Kaydediliyor…'
      : props.sync === 'error'
        ? 'Buluta kaydedilemedi (çevrimdışı olabilirsin). İlerleme bu bilgisayarda güvende, bağlantı gelince tekrar denenir.'
        : props.lastSync
          ? `Bulutla eşit • ${new Date(props.lastSync).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Bulutla eşit';

  return (
    <div className="page narrow">
      <div className="page-header">
        <button className="back-btn" onClick={props.onBack}>
          ← Geri
        </button>
        <h1>Hesap</h1>
      </div>

      <div className="card account-head">
        <div className="avatar-circle big">{account.username.slice(0, 1).toUpperCase()}</div>
        <div className="account-id">
          <div className="account-name" id="account-username">
            {account.username}
          </div>
          <div className="account-email">
            {account.email}{' '}
            {account.verified ? (
              <span className="badge ok">Doğrulandı</span>
            ) : (
              <span className="badge warn">Doğrulanmadı</span>
            )}
          </div>
          <div className={`account-sync ${props.sync}`} id="account-sync">
            ☁ {syncText}
          </div>
        </div>
        <button className="small-btn" onClick={props.onSyncNow} disabled={props.sync === 'saving'}>
          Şimdi eşitle
        </button>
      </div>

      {!account.verified && (
        <div className="card verify-card">
          <p>
            E-posta adresini doğrula: <b>{account.email}</b> adresine bir bağlantı gönderdik. Doğrulanmış e-posta,
            şifreni unutursan hesabını kurtarmanı sağlar.
          </p>
          <div className="row-actions">
            <button className="small-btn" onClick={resend} disabled={verifyBusy}>
              Tekrar gönder
            </button>
            <button className="small-btn" onClick={recheck} disabled={verifyBusy}>
              Doğruladım, yenile
            </button>
          </div>
        </div>
      )}

      <form className="card" onSubmit={saveName} noValidate>
        <h3>Kullanıcı adı</h3>
        <Field
          id="account-new-username"
          label="Yeni kullanıcı adı"
          value={name}
          onChange={(v) => {
            setName(v);
            setNameMsg(null);
          }}
          maxLength={18}
          error={nameMsg?.err || (name && nameErr) || null}
          ok={nameMsg?.ok}
          disabled={nameBusy}
        />
        <button className="small-btn" type="submit" disabled={nameBusy}>
          {nameBusy ? 'Kaydediliyor…' : 'Adı değiştir'}
        </button>
      </form>

      <form className="card" onSubmit={savePassword} noValidate>
        <h3>Şifre değiştir</h3>
        <Field
          id="account-cur-pass"
          label="Mevcut şifre"
          type="password"
          value={cur}
          onChange={setCur}
          error={pwSubmitted ? curErr : null}
          autoComplete="current-password"
          disabled={pwBusy}
        />
        <Field
          id="account-new-pass"
          label="Yeni şifre"
          type="password"
          value={np}
          onChange={setNp}
          error={pwSubmitted || np.length >= 8 ? npErr : null}
          autoComplete="new-password"
          maxLength={64}
          disabled={pwBusy}
        />
        <StrengthMeter mod={mod} value={np} />
        <Field
          id="account-new-pass2"
          label="Yeni şifre (tekrar)"
          type="password"
          value={np2}
          onChange={setNp2}
          error={pwSubmitted || (np2 && np2.length >= np.length) ? np2Err : null}
          autoComplete="new-password"
          maxLength={64}
          disabled={pwBusy}
        />
        {pwMsg?.err && <div className="auth-error">{pwMsg.err}</div>}
        {pwMsg?.ok && <div className="auth-info ok">{pwMsg.ok}</div>}
        <div className="row-actions">
          <button className="small-btn" type="submit" disabled={pwBusy}>
            {pwBusy ? 'Değiştiriliyor…' : 'Şifreyi değiştir'}
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={async () => {
              try {
                await mod.resetPassword(account.email);
                props.toast('Şifre sıfırlama e-postası gönderildi');
              } catch (err) {
                props.toast(mod.authErrorText(err));
              }
            }}
          >
            Mevcut şifremi bilmiyorum, e-posta gönder
          </button>
        </div>
      </form>

      <div className="card">
        <div className="toggle-row danger">
          <span>
            Çıkış yap
            <small>İlerlemen hesabında kalır. Bu bilgisayar misafir moduna döner.</small>
          </span>
          {confirmLogout ? (
            <span className="confirm-inline">
              <button
                id="account-logout-confirm"
                className="small-btn danger"
                disabled={logoutBusy}
                onClick={async () => {
                  setLogoutBusy(true);
                  try {
                    await props.onLogout();
                  } finally {
                    setLogoutBusy(false);
                  }
                }}
              >
                {logoutBusy ? 'Çıkılıyor…' : 'Evet, çıkış yap'}
              </button>
              <button className="small-btn" onClick={() => setConfirmLogout(false)}>
                Vazgeç
              </button>
            </span>
          ) : (
            <button id="account-logout" className="small-btn" onClick={() => setConfirmLogout(true)}>
              Çıkış yap
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
