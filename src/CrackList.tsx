// Kırık Camlar: maç analizinde bulunan büyük hatalar. Doğru hamle bulununca cam altın dikişle onarılır.
import { useEffect, useRef, useState } from 'react';
import { crackPuzzle, paintCracks, type Crack } from './game/cracks';
import { designVitray, paintVitray, replayGame, LANCET_HULL } from './game/vitray';

const SEW_MS = 1600;

/** Tek cam. sew: açıldığında dikiş canlandırılır */
export function CrackGlass({ crack, repaired, sew = false, px = 168 }: { crack: Crack; repaired: boolean; sew?: boolean; px?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const game = replayGame(crack);
    if (!cv || !game) return;
    const d = designVitray(game, LANCET_HULL);
    cv.width = px;
    cv.height = Math.round((px * d.h) / d.w);
    const ctx = cv.getContext('2d')!;
    const draw = (seam: number) => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      paintVitray(ctx, d, px / d.w);
      paintCracks(ctx, d, px / d.w, seam);
    };
    if (!repaired || !sew || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(repaired ? 1 : 0);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const u = Math.min(1, Math.max(0, now - t0) / SEW_MS);
      draw(u);
      if (u < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [crack.m, crack.c, repaired, sew, px]);
  return <canvas ref={ref} />;
}

export function CrackList({ list, lang, onSolve }: { list: Crack[]; lang: 'tr' | 'en'; onSolve: (k: Crack) => void }) {
  const [pick, setPick] = useState(() => Math.max(0, list.findIndex((k) => !k.d)));
  const k = list[pick];
  if (!k)
    return (
      <p className="vitray-note" id="crack-empty">
        Henüz kırık cam yok. Maç bitince "Maçı Analiz Et" düğmesine bas; büyük hataların burada kırık cam olur. Doğru hamleyi bulunca cam onarılır.
      </p>
    );
  const moveNo = Math.ceil(k.m.split(' ').length / 2);
  return (
    <>
      <div className="vitray-grid" id="crack-grid">
        {list.map((x, i) => (
          <button
            key={x.m}
            className="vitray-slot"
            aria-pressed={i === pick}
            aria-label={x.d ? `Onarılmış cam: ${x.o}` : `Kırık cam: ${x.o}`}
            onClick={() => setPick(i)}
          >
            <CrackGlass crack={x} repaired={x.d > 0} />
          </button>
        ))}
      </div>
      <div className="vitray-detail" id="crack-detail">
        <h2>{k.d ? 'Onarılmış cam' : 'Kırık cam'}</h2>
        <p>
          <span>{`Rakip: ${k.o}`}</span> · <span>{new Date(k.t).toLocaleDateString(lang === 'en' ? 'en-GB' : 'tr-TR')}</span>
        </p>
        <p>{`${moveNo}. hamlede ${k.s} oynadın. Daha iyisi vardı.`}</p>
        <div className="vitray-actions">
          <button className="modal-btn primary" id="btn-crack-solve" disabled={!crackPuzzle(k)} onClick={() => onSolve(k)}>
            {k.d ? 'Yeniden Çöz' : 'Camı Onar'}
          </button>
        </div>
      </div>
    </>
  );
}
