import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePosition } from '../src/game/chessAI.js';
import { addCracks, crackCandidates, crackPuzzle, findCracks, normalizeCracks, rightMoves, CRACK_MAX, mergeCracks } from '../src/game/cracks.ts';
import { parseUci, replayGame } from '../src/game/vitray.ts';

const crack = (o = {}) => ({ m: 'e2e4 e7e5 d1h5 g7g6', c: 'b', b: 'b8c6', s: 'g6', o: 'Test', t: 1, d: 0, ...o });

test('Kırık Cam: konum rakibin hamlesinden önce başlar, kurala uymayan kayıt açılmaz', () => {
  const p = crackPuzzle(crack({ b: 'b8c6 d8e7' }));
  assert.equal(p.fen, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 1');
  assert.deepEqual(p.moves, ['d1h5', 'b8c6']);
  assert.deepEqual(p.alts, ['d8e7']);
  assert.equal(crackPuzzle(crack({ b: 'b8b6' })), null);
  assert.equal(crackPuzzle(crack({ m: 'e2e4 e7e5 d1h6 g7g6' })), null);
});

test('Kırık Cam: denk hamleler kabul edilir, belirsiz konum sorulmaz', async () => {
  const pos = { cells: [], turn: 'w', ep: null };
  // puanlar sırayla en iyi, ikinci, üçüncü... hamlenin değeri
  const fake = (scores, late) => (req, ms) => {
    const i = req.skip.length;
    return { score: ms > 1000 && late !== undefined ? late : scores[i], best: { ...parseUci(['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3'][i]) } };
  };
  assert.deepEqual(await rightMoves(fake([300, -100]), pos), ['a2a3']);
  assert.deepEqual(await rightMoves(fake([300, 280, -100]), pos), ['a2a3', 'b2b3']);
  assert.equal(await rightMoves(fake([300, 180, -100]), pos), null, 'ne denk ne belirgin kötü');
  assert.equal(await rightMoves(fake([300, 295, 290, 285, -100]), pos), null, 'çok fazla iyi hamle');
  assert.equal(await rightMoves(fake([300, -100], 290), pos), null, 'uzun arama iyi bir hamle daha buldu');
  assert.equal(await rightMoves(() => null, pos), null);
});

test('Kırık Cam: yalnızca oyuncunun büyük hataları aday olur', () => {
  const mv = (ply, color, evalBefore, evalAfter) => ({ ply, color, evalBefore, evalAfter });
  const list = [mv(0, 'w', 0, -500), mv(1, 'b', -500, 0), mv(2, 'w', 0, -30), mv(4, 'w', 0, -300), mv(6, 'w', 0, -900), mv(8, 'w', -1400, -1500)];
  assert.deepEqual(crackCandidates(list, 'w').map((m) => m.ply), [6, 4]);
  assert.deepEqual(crackCandidates(list, 'b').map((m) => m.ply), [1]);
});

test('Kırık Cam: gerçek motorla kaçırılan vezir kırık cam olur', async () => {
  const uci = 'e2e4 e7e5 g1f3 d8g5 a2a3'.split(' ');
  const positions = uci.map((u, i) => ({ ...replayGame({ m: uci.slice(0, i + 1).join(' '), c: 'w' }).prev, move: parseUci(u) }));
  const moves = [{ ply: 4, color: 'w', san: 'a3', evalBefore: 900, evalAfter: 0 }];
  const [k, ...rest] = await findCracks(analyzePosition, positions, moves, { color: 'w', opp: 'Arda' });
  assert.equal(rest.length, 0);
  assert.deepEqual({ ...k, t: 0 }, { m: uci.join(' '), c: 'w', b: 'f3g5', s: 'a3', o: 'Arda', t: 0, d: 0 });
  assert.deepEqual(crackPuzzle(k).moves, ['d8g5', 'f3g5']);
});

test('Kırık Cam: kayıt süzülür, yer dolunca önce eski onarılmış camlar çıkar', () => {
  assert.deepEqual(normalizeCracks([crack(), null, crack({ b: 'x' }), crack({ m: 'e2e4' })]), [crack()]);
  assert.equal(normalizeCracks({ 0: crack(), 3: crack({ d: 5 }) }).length, 2);
  assert.deepEqual(normalizeCracks(undefined), []);
  const full = Array.from({ length: CRACK_MAX }, (_, i) => crack({ m: `e2e4 e7e5 d1h5 g7g6 x${i}`, d: i === 5 || i === 9 ? 1 : 0 }));
  const next = addCracks(full, [crack({ m: 'yeni' })]);
  assert.equal(next.length, CRACK_MAX);
  assert.equal(next[0].m, 'yeni');
  assert.ok(!next.includes(full[9]) && next.includes(full[5]));
  assert.equal(addCracks(full, [full[0]]).length, CRACK_MAX);
});

test('Kırık Cam: iki cihazın camları birleşir, onarılan onarılmış kalır, sınır aşılmaz', () => {
  const k = (n, d = 0) => ({ m: `e2e4 oyun${n}`, c: 'w', b: 'e2e4', s: 'x', o: 'y', t: n, d });
  assert.deepEqual(mergeCracks([k(3), k(1)], [k(3, 9), k(2)]).map((x) => [x.t, x.d]), [[3, 9], [2, 0], [1, 0]]);
  const many = mergeCracks(Array.from({ length: 20 }, (_, i) => k(100 - i)), Array.from({ length: 20 }, (_, i) => k(50 - i, 5)));
  assert.equal(many.length, 24);
  assert.equal(many.filter((x) => !x.d).length, 20);
});
