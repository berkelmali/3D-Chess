// Katedral Sineması: maçın dönüm noktalarını sinema kamerasıyla oynatır; oynarken videoyu da kaydeder
import { useEffect, useRef, useState } from 'react';
import { CLASS_INFO, type AnalyzedMove, type Cells } from './game/analysis';
import { chance, drawCover, drawTitles, pickScenes, recordFilm, VIDEO_H, VIDEO_W, warmRecorder, type FilmScene, type FilmTitles, type FilmVideo } from './game/film';
import { panFor, play, tapAudio } from './game/sound';
import { translate } from './game/i18n';
import { saveBlob } from './game/victoryCard';

type Sq = { fromR: number; fromC: number; toR: number; toC: number; promotion?: string | null };
export type Film = {
  positions: { cells: Cells; turn: 'w' | 'b'; ep?: { r: number; c: number } | null; move: Sq }[];
  moves: AnalyzedMove[];
  /** Verilmezse sahneler analizden seçilir */
  scenes?: FilmScene[];
  white: string;
  black: string;
  /** Kapanış yazısı */
  ending: string;
  playerColor: 'w' | 'b';
};
export type FilmApi = {
  filmBegin?: () => boolean;
  filmPosition?: (p: { cells: Cells; turn: 'w' | 'b'; ep?: { r: number; c: number } | null }) => void;
  filmShot?: (m: Sq | null) => void;
  filmFrame?: (cb: ((dt: number, canvas: HTMLCanvasElement) => void) | null) => void;
  filmEnd?: () => void;
  executeChessMove?: (fr: number, fc: number, tr: number, tc: number, o?: { promotion?: string }) => boolean;
  getGameState?: () => { animating: boolean };
};

const FADE = 0.4;

export function FilmPlayer({ film, lang, api, onClose, showToast }: { film: Film; lang: 'tr' | 'en'; api: () => FilmApi; onClose: () => void; showToast: (t: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [take, setTake] = useState(0);
  const [video, setVideo] = useState<FilmVideo | null>(null);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const a = api();
    const cv = ref.current;
    if (!cv || !a.filmBegin?.()) {
      onClose();
      return;
    }
    const tr = (s: string) => (lang === 'en' ? translate(s) ?? s : s);
    const octx = cv.getContext('2d')!;
    const out = document.createElement('canvas');
    out.width = VIDEO_W;
    out.height = VIDEO_H;
    const vctx = out.getContext('2d')!;
    const titles: FilmTitles = { black: 1 };
    let fadeTo = 1;
    let dead = false;
    let waiter: { left: number; until?: () => boolean; go: () => void } | null = null;
    // Film saati motorun kareleridir: yavaş cihazda ya da gizli pencerede sahne atlanmaz
    const wait = (seconds: number, until?: () => boolean) => new Promise<void>((go) => (waiter = { left: seconds, until, go }));
    const fade = (v: number) => {
      fadeTo = v;
      return wait(FADE);
    };
    a.filmFrame?.((dt, gl) => {
      titles.black += Math.sign(fadeTo - titles.black) * Math.min(Math.abs(fadeTo - titles.black), dt / FADE);
      const w = Math.round(cv.clientWidth * devicePixelRatio);
      const h = Math.round(cv.clientHeight * devicePixelRatio);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      octx.clearRect(0, 0, w, h);
      drawTitles(octx, w, h, titles);
      drawCover(vctx, gl, VIDEO_W, VIDEO_H);
      drawTitles(vctx, VIDEO_W, VIDEO_H, titles);
      if (!waiter) return;
      waiter.left -= dt;
      if (waiter.left <= 0 && (!waiter.until || waiter.until())) {
        const { go } = waiter;
        waiter = null;
        go();
      }
    });

    const tap = tapAudio();
    let rec: ReturnType<typeof recordFilm> = null;
    const onHide = () => rec?.hold(document.hidden);
    const onMove = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      play(/[+#]/.test(d.san) ? 'check' : d.promotion ? 'promote' : d.capture ? 'capture' : d.castle ? 'castle' : 'move', panFor(d.to.c, film.playerColor));
    };
    const onKey = (ev: KeyboardEvent) => {
      // Oyunun kısayolları filmde çalışmaz; Esc maça döndürür
      ev.stopImmediatePropagation();
      if (ev.key === 'Escape') onClose();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('cm:move', onMove);
    window.addEventListener('keydown', onKey, true);

    const still = () => !a.getGameState?.().animating;
    const show = (ply: number) => {
      const { cells, turn, ep } = film.positions[ply];
      a.filmPosition?.({ cells, turn, ep });
    };
    (async () => {
      const scenes = film.scenes || pickScenes(film.moves);
      show(scenes[0].from);
      a.filmShot?.(null);
      // Kayıt, ilk sahne yüklenip kareler akmaya başlayınca açılır; yoksa videoda boş saniyeler kalır
      titles.card = { title: tr('Katedral Sineması'), sub: tr('Film hazırlanıyor…') };
      await wait(0.5);
      await warmRecorder();
      if (dead) return;
      rec = recordFilm(out, tap?.stream ?? null);
      titles.card = { title: `${film.white} – ${film.black}`, sub: tr('Katedral Sineması') };
      await fade(0.4);
      await wait(2.6);
      for (const s of scenes) {
        await fade(1);
        if (dead) return;
        titles.card = titles.move = null;
        show(s.from);
        for (let ply = s.from; ply < s.from + s.count; ply++) {
          const m = film.moves[ply];
          const mv = film.positions[ply].move;
          a.filmShot?.(mv);
          titles.move = `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${m.san}`;
          titles.cls = null;
          titles.odds = undefined;
          if (ply === s.from) await fade(0);
          await wait(1);
          if (dead) return;
          a.executeChessMove?.(mv.fromR, mv.fromC, mv.toR, mv.toC, { promotion: mv.promotion || 'queen' });
          await wait(0.3, still);
          if (dead) return;
          const [before, after] = chance(m);
          titles.cls = m.cls;
          titles.label = tr(CLASS_INFO[m.cls].label);
          if (Math.abs(after - before) >= 3) titles.odds = tr(`${m.color === 'w' ? film.white : film.black}: kazanma şansı %${before} → %${after}`);
          // Mat: şahın devrilişi görülsün
          await wait(m.san.includes('#') ? 3.4 : 1.8);
        }
      }
      await fade(0.65);
      titles.move = null;
      titles.card = { title: tr(film.ending), sub: 'Cathedral Mate' };
      await wait(3);
      await fade(1);
      if (dead) return;
      const v = rec ? await rec.stop() : null;
      tap?.stop();
      if (dead) return;
      setVideo(v);
      setEnded(true);
      titles.card = null;
      a.filmShot?.(null);
      fadeTo = 0.55;
    })();

    return () => {
      dead = true;
      a.filmFrame?.(null);
      rec?.stop();
      tap?.stop();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('cm:move', onMove);
      window.removeEventListener('keydown', onKey, true);
      a.filmEnd?.();
    };
  }, [film, take]);

  return (
    <div className="film" id="film">
      <canvas ref={ref} aria-hidden="true" />
      {!ended ? (
        <button className="small-btn film-close" id="btn-film-close" onClick={onClose}>
          Filmden çık
        </button>
      ) : (
        <div className="film-end" id="film-end" role="dialog" aria-label="Film bitti">
          <h2>Film bitti</h2>
          {!video && <p>Bu cihazda video kaydedilemiyor.</p>}
          <div className="film-actions">
            {video && (
              <button
                className="modal-btn primary"
                id="btn-film-save"
                autoFocus
                onClick={() => {
                  saveBlob(video.blob, `CathedralMate-film-${new Date().toISOString().slice(0, 10)}.${video.ext}`);
                  showToast('Film kaydediliyor');
                }}
              >
                Videoyu Kaydet
              </button>
            )}
            <button
              className="modal-btn"
              id="btn-film-again"
              onClick={() => {
                setEnded(false);
                setVideo(null);
                setTake((n) => n + 1);
              }}
            >
              Yeniden İzle
            </button>
            <button className="modal-btn" id="btn-film-back" onClick={onClose}>
              Maça Dön
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
