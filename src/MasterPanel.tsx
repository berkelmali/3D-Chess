// Ölümsüz Maçlar paneli: ustanın hamlesini sorar, kalan hakları ve kazanılan emaneti gösterir
import { MASTER_LIVES, type Master } from './game/masters';

export function MasterPanel({
  game,
  idx,
  status,
  mistakes,
  hintUsed,
  note,
  reward,
  onHint,
  onFilm,
  onRelic,
  onRestart,
  onMenu
}: {
  game: Master;
  idx: number;
  status: string;
  mistakes: number;
  hintUsed: boolean;
  note?: string;
  reward?: number;
  onHint: () => void;
  onFilm: () => void;
  onRelic: () => void;
  onRestart: () => void;
  onMenu: () => void;
}) {
  const ask = game.asks.find((a) => a.ply === idx);
  const last = [...game.asks].reverse().find((a) => a.ply < idx);
  const solved = status === 'solved';
  const over = solved || status === 'failed' || status === 'error';
  return (
    <aside className="side-panel puzzle-panel" id="master-panel">
      <div className="pz-head">
        <div className="pz-kicker">{`Ölümsüz Maçlar • ${game.when}`}</div>
        <div className="pz-title">{game.title}</div>
        <div className="pz-meta">
          <span className="pz-chip"><span>Beyaz</span>: <span>{game.white}</span></span>
          <span className="pz-chip"><span>Siyah</span>: <span>{game.black}</span></span>
        </div>
      </div>
      {last && !over && <p className="master-note">{last.a}</p>}
      <div className={`pz-status ${status}`} id="master-status" role="status">
        {status === 'error' && 'Bu maç yüklenemedi.'}
        {status === 'failed' && `Hakların bitti. Baştan başla, ${game.hero} gibi düşün.`}
        {solved && note}
        {status === 'wrong' && `${game.hero} başka oynadı. Tekrar dene.`}
        {!over && status !== 'wrong' && (ask ? 'Sıra sende. Ustanın hamlesini bul.' : 'Maç oynanıyor…')}
      </div>
      {ask && !over && <p className="master-ask" id="master-ask">{ask.q}</p>}
      {solved && <p className="master-note">{last?.a}</p>}
      <div className="pz-progress">
        {game.asks.map((a) => (
          <i key={a.ply} className={idx > a.ply ? 'done' : ''} />
        ))}
      </div>
      {!over && (
        <span className="rush-lives" id="master-lives" role="img" aria-label={`${MASTER_LIVES - mistakes} hak kaldı`}>
          {Array.from({ length: MASTER_LIVES }).map((_, i) => (
            <i key={i} className={i < MASTER_LIVES - mistakes ? 'on' : ''}>
              ♥
            </i>
          ))}
        </span>
      )}
      {solved && Boolean(reward) && (
        <div className="pz-reward">
          <span className="coin">●</span> +{reward} altın
        </div>
      )}
      <div className="action-row pz-actions">
        {solved ? (
          <>
            <button className="act-btn" id="btn-master-relic" onClick={onRelic}>
              <span>♛</span>Emaneti Gör
            </button>
            <button className="act-btn" id="btn-master-film" onClick={onFilm}>
              <span>🎬</span>Filmi İzle
            </button>
          </>
        ) : (
          <button className="act-btn" id="btn-master-hint" onClick={onHint} disabled={!ask || hintUsed || over}>
            <span>💡</span>İpucu
          </button>
        )}
        <button className="act-btn" id="btn-master-restart" onClick={onRestart}>
          <span>⟳</span>Baştan
        </button>
        <button className="act-btn" id="btn-master-menu" onClick={onMenu}>
          <span>☰</span>Menü
        </button>
      </div>
    </aside>
  );
}
