// Hazine Odası: başarımların 3D kupaları arasında gezme
import { useEffect, useRef, useState } from 'react';
import { AchievementBadge } from './Badge';
import { ACHIEVEMENTS, TIER_INFO } from './game/achievements';
import { translate } from './game/i18n';
import { play } from './game/sound';

type EngineApi = {
  /** Odayı kurar, kupaların gezinti sırasını döner */
  openTreasury?: (list: { id: string; name: string; tier: string }[], won: Record<string, number>, labels: Record<string, string>, onReady: () => void) => string[];
  closeTreasury?: () => void;
  focusTrophy?: (id: string | null, right?: number) => void;
  pickTrophy?: (x: number, y: number) => string | null;
};

export function TreasuryRoom({ won, lang, api, onBack }: { won: Record<string, number>; lang: 'tr' | 'en'; api: () => EngineApi; onBack: () => void }) {
  const [order, setOrder] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const a = ACHIEVEMENTS.find((x) => x.id === selected);
  const count = ACHIEVEMENTS.filter((x) => won[x.id]).length;

  useEffect(() => {
    const labels = Object.fromEntries(ACHIEVEMENTS.map((x) => [x.id, (lang === 'en' && translate(x.name)) || x.name]));
    setOrder(api().openTreasury?.(ACHIEVEMENTS, won, labels, () => setReady(true)) || []);
    return () => api().closeTreasury?.();
  }, [won, lang]);
  useEffect(() => {
    if (order.length) api().focusTrophy?.(selected, panel.current?.offsetWidth);
  }, [selected, order]);

  const pick = (id: string | null) => {
    play('click');
    setSelected(id);
  };
  const step = (d: number) => {
    const at = selected ? order.indexOf(selected) : d > 0 ? -1 : 0;
    pick(order[(at + d + order.length) % order.length]);
  };

  useEffect(() => {
    // Kupaya tıklama; sürükleme kamerayı çevirir
    let down: [number, number] | null = null;
    const onDown = (e: PointerEvent) => (down = e.target instanceof HTMLCanvasElement ? [e.clientX, e.clientY] : null);
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const id = api().pickTrophy?.(e.clientX, e.clientY);
      if (id) pick(id);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      // Motor ok tuşlarıyla kamerayı çevirir; burada kupadan kupaya geçilir
      e.stopImmediatePropagation();
      step(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('keydown', onKey, true);
    };
  });

  return (
    <aside className="vitray-gallery" id="treasury-screen" aria-label="Hazine Odası" ref={panel}>
      <div className="page-header">
        <button className="back-btn" onClick={onBack}>
          ← Geri
        </button>
        <h1>Hazine Odası</h1>
        <span className="vitray-count" id="treasury-count">
          {count}/{ACHIEVEMENTS.length}
        </span>
      </div>
      <p className="vitray-note">Her başarım bu odada bir kupadır. Açılmamış kupalar ham taş durur; başarımı açınca metale döner.</p>
      <div className="trophy-grid">
        {order.map((id) => {
          const x = ACHIEVEMENTS.find((y) => y.id === id)!;
          return (
            <button key={id} id={`trophy-${id}`} className="trophy-slot" aria-pressed={selected === id} aria-label={x.name} title={x.name} onClick={() => pick(id)}>
              <AchievementBadge a={x} size={44} locked={!won[id]} />
            </button>
          );
        })}
      </div>
      <div className="vitray-detail" id="trophy-detail">
        {!ready && <p role="status">Kupalar diziliyor…</p>}
        <h2>{a ? a.name : 'Bir kupa seç'}</h2>
        {a ? (
          <>
            <p>{a.desc}</p>
            <p>
              <span className={`tier-${a.tier}`}>{`${TIER_INFO[a.tier].label} kupa`}</span> ·{' '}
              {won[a.id] ? <span>{new Date(won[a.id]).toLocaleDateString(lang === 'en' ? 'en-GB' : 'tr-TR')}</span> : <span>{`Açınca +${a.reward} altın`}</span>}
            </p>
          </>
        ) : (
          <p>Kupaya tıkla ya da ok tuşlarıyla sırayla gez.</p>
        )}
        <div className="vitray-actions">
          <button className="modal-btn" id="btn-trophy-prev" onClick={() => step(-1)}>
            ← Önceki
          </button>
          <button className="modal-btn primary" id="btn-trophy-next" onClick={() => step(1)}>
            Sonraki →
          </button>
          <button className="modal-btn" id="btn-trophy-all" disabled={!selected} onClick={() => pick(null)}>
            Bütün oda
          </button>
        </div>
      </div>
    </aside>
  );
}
