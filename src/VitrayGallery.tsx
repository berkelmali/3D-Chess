// Vitray Galerisi: kazanılan maçların pencereleri; seçme, taşıma, maçı baştan izleme ve PNG kaydetme
import { useEffect, useRef, useState } from 'react';
import { AUTHOR } from './Seal';
import { CrackList } from './CrackList';
import type { Crack } from './game/cracks';
import { translate } from './game/i18n';
import { saveCard } from './game/victoryCard';
import { play, panFor } from './game/sound';
import { designVitray, drawVitrayCard, paintVitray, parseUci, pendingVitrays, replayGame, slotKey, LANCET_HULL, PENDING_KEY, ROSE_HULL, ROSE_SLOT, VITRAY_SLOTS, type VitrayEntry, type VitrayMap } from './game/vitray';

type EngineApi = {
  startGame?: (o: { color: 'w' | 'b'; level: number; cinematic: boolean; online: boolean; spectator: boolean }) => void;
  applyRemoteMove?: (fr: number, fc: number, tr: number, tc: number, promo?: string) => boolean;
  getGameState?: () => { ply: number; animating: boolean };
  enterMenu?: (kind?: string) => void;
  focusVitray?: (key: string, seconds?: number, right?: number) => boolean;
};

const ROSE_KEY = slotKey(ROSE_SLOT);
const KEYS = Array.from({ length: VITRAY_SLOTS }, (_, i) => slotKey(i));
/** Tekrarda iki hamle arasındaki bekleme (ms) */
const REPLAY_PAUSE = 650;

const slotName = (key: string) => (key === ROSE_KEY ? 'Gül pencere' : key === PENDING_KEY ? 'Bekleyen vitray' : `${Number(key.slice(1)) + 1}. pencere`);
const movesOf = (e: VitrayEntry) => Math.ceil(e.m.split(' ').length / 2);

function VitrayThumb({ entry, rose }: { entry: VitrayEntry; rose: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const game = replayGame(entry);
    if (!cv || !game) return;
    const d = designVitray(game, rose ? ROSE_HULL : LANCET_HULL, rose);
    const px = 168;
    cv.width = px;
    cv.height = Math.round((px * d.h) / d.w);
    paintVitray(cv.getContext('2d')!, d, px / d.w);
  }, [entry.m, entry.c, rose]);
  return <canvas ref={ref} />;
}

export function VitrayGallery({
  map,
  cracks,
  startTab,
  onSolveCrack,
  lang,
  reasonText,
  api,
  onMove,
  onBack,
  showToast
}: {
  map: VitrayMap;
  cracks: Crack[];
  startTab: 'wins' | 'cracks';
  onSolveCrack: (k: Crack) => void;
  lang: 'tr' | 'en';
  reasonText: Record<string, string>;
  api: () => EngineApi;
  onMove: (from: string, to: string) => void;
  onBack: () => void;
  showToast: (msg: string) => void;
}) {
  const filled = KEYS.filter((k) => map[k]);
  const pending = map[PENDING_KEY];
  const waiting = pendingVitrays(map).length;
  const newest = filled.reduce<string | null>((a, k) => (!a || map[k].t > map[a].t ? k : a), null);
  const [selected, setSelected] = useState<string>(newest || KEYS[0]);
  const [tab, setTab] = useState(startTab);
  const [moving, setMoving] = useState<string | null>(null);
  const [overwrite, setOverwrite] = useState<string | null>(null);
  const [replay, setReplay] = useState<{ entry: VitrayEntry; ply: number; playing: boolean } | null>(null);
  const replayRef = useRef(replay);
  replayRef.current = replay;
  const entry = map[selected];

  useEffect(() => {
    if (!replay) api().focusVitray?.(selected, 1.1, document.getElementById('vitray-screen')?.offsetWidth);
  }, [selected, Boolean(replay)]);

  // Bekleyen vitray bir maçı sileceği için önce onay istenir
  const place = (from: string, to: string) => {
    onMove(from, to);
    setMoving(null);
    setOverwrite(null);
    setSelected(to);
    play('promote');
  };
  const onSlot = (key: string) => {
    if (!moving) {
      play('click');
      setSelected(key);
      return;
    }
    if (moving === key) return;
    if (moving === PENDING_KEY && map[key]) {
      setSelected(key);
      setOverwrite(key);
    } else place(moving, key);
  };

  // ---- Maçı baştan izleme ----
  const startReplay = (e: VitrayEntry) => {
    play('click');
    api().startGame?.({ color: e.c, level: 1, cinematic: false, online: true, spectator: true });
    setReplay({ entry: e, ply: 0, playing: true });
  };
  const stopReplay = () => {
    api().enterMenu?.('menu');
    setReplay(null);
  };
  const sentRef = useRef(0);
  const step = () => {
    const r = replayRef.current;
    const st = api().getGameState?.();
    if (!r || !st || st.animating || st.ply !== sentRef.current) return false;
    const u = r.entry.m.split(' ')[sentRef.current];
    if (!u) return false;
    const m = parseUci(u);
    sentRef.current++;
    api().applyRemoteMove?.(m.fromR, m.fromC, m.toR, m.toC, m.promotion || 'queen');
    return true;
  };
  useEffect(() => {
    if (!replay) return;
    sentRef.current = 0;
    let readyAt = performance.now() + 1200;
    const onEngineMove = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      const pan = panFor(d.to.c, replay.entry.c);
      play(/[+#]/.test(d.san) ? 'check' : d.promotion ? 'promote' : d.capture ? 'capture' : d.castle ? 'castle' : 'move', pan);
      setReplay((r) => (r ? { ...r, ply: d.ply } : r));
    };
    const id = window.setInterval(() => {
      const st = api().getGameState?.();
      if (!st || st.animating || st.ply !== sentRef.current) {
        readyAt = performance.now() + REPLAY_PAUSE;
        return;
      }
      if (replayRef.current?.playing && performance.now() >= readyAt) step();
    }, 100);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      // Esc ana menüye değil galeriye döndürür
      ev.stopImmediatePropagation();
      stopReplay();
    };
    window.addEventListener('cm:move', onEngineMove);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('cm:move', onEngineMove);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [replay?.entry]);

  const savePng = async () => {
    const cv = document.createElement('canvas');
    const tr = (s: string) => (lang === 'en' ? translate(s) ?? s : s);
    const ok =
      drawVitrayCard(
        cv,
        entry,
        {
          title: tr(`${entry.o} karşısında zafer`),
          sub: `${new Date(entry.t).toLocaleDateString(lang === 'en' ? 'en-GB' : 'tr-TR')} · ${tr(`${movesOf(entry)} hamle`)} · Cathedral Mate`,
          sign: `— ${AUTHOR} —`
        },
        selected === ROSE_KEY
      ) && (await saveCard(cv, `CathedralMate-vitray-${new Date(entry.t).toISOString().slice(0, 10)}.png`));
    showToast(ok ? 'Vitray kaydediliyor' : 'Vitray kaydedilemedi');
  };

  if (replay) {
    const total = replay.entry.m.split(' ').length;
    const ended = replay.ply >= total;
    return (
      <div className="vitray-replay" id="vitray-replay">
        <span className="vitray-replay-title">{`Maç tekrarı: ${replay.entry.o}`}</span>
        <span className="vitray-replay-count" aria-live="off">
          {replay.ply}/{total}
        </span>
        {!ended && (
          <button className="small-btn" id="btn-replay-toggle" onClick={() => setReplay((r) => (r ? { ...r, playing: !r.playing } : r))}>
            {replay.playing ? 'Duraklat' : 'Oynat'}
          </button>
        )}
        {!ended && (
          <button className="small-btn" id="btn-replay-step" disabled={replay.playing} onClick={step}>
            Sonraki hamle
          </button>
        )}
        <button className="small-btn" id="btn-replay-close" onClick={stopReplay}>
          Galeriye dön
        </button>
      </div>
    );
  }

  return (
    <aside className="vitray-gallery" id="vitray-screen" aria-label="Vitray Galerisi">
      <div className="page-header">
        <button className="back-btn" onClick={onBack}>
          ← Geri
        </button>
        <h1>Vitray Galerisi</h1>
        <span className="vitray-count" id="vitray-count">
          {filled.length}/{VITRAY_SLOTS}
        </span>
      </div>
      <div className="vitray-tabs">
        <button className="small-btn" id="tab-wins" aria-pressed={tab === 'wins'} onClick={() => setTab('wins')}>
          Zaferler
        </button>
        <button className="small-btn" id="tab-cracks" aria-pressed={tab === 'cracks'} onClick={() => setTab('cracks')}>
          {`Kırık Camlar (${cracks.filter((k) => !k.d).length})`}
        </button>
      </div>
      {tab === 'cracks' ? (
        <CrackList list={cracks} lang={lang} onSolve={onSolveCrack} />
      ) : (
        <>
      {!filled.length && !pending && (
        <p className="vitray-note" id="vitray-empty">
          Pencereler ilk zaferini bekliyor. Klasik satrançta bir botu, hikâye rakibini ya da online rakibini yen; maçının hamleleri burada vitraya dönüşsün.
        </p>
      )}
      {pending && !overwrite && (
        <div className="vitray-note pending" id="vitray-pending">
          <p>
            {moving === PENDING_KEY
              ? 'Yeni vitrayın takılacağı pencereyi seç.'
              : `${pending.o} zaferinin vitrayı yer bekliyor.${waiting > 1 ? ` Arkasında ${waiting - 1} vitray daha sırada.` : ''}`}
          </p>
          <button className="small-btn" id="btn-vitray-place" onClick={() => setMoving(moving === PENDING_KEY ? null : PENDING_KEY)}>
            {moving === PENDING_KEY ? 'Vazgeç' : 'Pencere seç'}
          </button>
        </div>
      )}
      {overwrite && (
        <div className="vitray-note pending" role="alertdialog" aria-label="Vitrayı değiştir" id="vitray-overwrite">
          <p>{`Bu pencerede ${map[overwrite]?.o} zaferi var. Değiştirirsen o vitray kalıcı olarak silinir.`}</p>
          <button className="small-btn danger" id="btn-vitray-overwrite" onClick={() => place(PENDING_KEY, overwrite)}>
            Sil ve değiştir
          </button>
          <button className="small-btn" onClick={() => setOverwrite(null)}>
            Vazgeç
          </button>
        </div>
      )}
      {moving && moving !== PENDING_KEY && (
        <div className="vitray-note pending" id="vitray-moving">
          <p>Taşınacağı pencereyi seç. Dolu bir pencere seçersen iki vitray yer değiştirir.</p>
          <button className="small-btn" onClick={() => setMoving(null)}>
            Vazgeç
          </button>
        </div>
      )}
      <div className="vitray-grid">
        {[ROSE_KEY, ...KEYS.slice(0, ROSE_SLOT)].map((key) => {
          const e = map[key];
          return (
            <button
              key={key}
              id={`vitray-${key}`}
              className={`vitray-slot ${key === ROSE_KEY ? 'rose' : ''} ${e ? '' : 'empty'} ${moving === key ? 'moving' : ''}`}
              aria-pressed={selected === key}
              aria-label={e ? `${slotName(key)}: ${e.o}` : `${slotName(key)}: boş`}
              onClick={() => onSlot(key)}
            >
              {e && <VitrayThumb entry={e} rose={key === ROSE_KEY} />}
            </button>
          );
        })}
      </div>
      <div className="vitray-detail" id="vitray-detail">
        <h2>{entry ? `${entry.o} karşısında zafer` : slotName(selected)}</h2>
        {entry ? (
          <>
            <p>
              <span>{reasonText[entry.r] || entry.r}</span> · <span>{`${movesOf(entry)} hamle`}</span> ·{' '}
              <span>{new Date(entry.t).toLocaleDateString(lang === 'en' ? 'en-GB' : 'tr-TR')}</span>
            </p>
            <div className="vitray-actions">
              <button className="modal-btn primary" id="btn-vitray-watch" onClick={() => startReplay(entry)}>
                Maçı İzle
              </button>
              <button className="modal-btn" id="btn-vitray-save" onClick={savePng}>
                Kaydet (PNG)
              </button>
              <button className="modal-btn" id="btn-vitray-move" disabled={Boolean(moving)} onClick={() => setMoving(selected)}>
                Taşı
              </button>
            </div>
          </>
        ) : (
          <p>{selected === ROSE_KEY ? 'Gül pencere kendiliğinden dolmaz. En değerli zaferini buraya taşı.' : 'Bu pencere boş.'}</p>
        )}
      </div>
        </>
      )}
    </aside>
  );
}
