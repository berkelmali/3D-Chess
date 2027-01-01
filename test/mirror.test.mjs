// Ayna Rakip: oyuncunun maçlarından öğrenen bot
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHIVE_MAX, aggressionOf, habits, mergeArchives, mirrorBot, mirrorGames, normalizeArchive } from '../src/game/mirror.ts';
import { OPERA } from '../src/game/masters.ts';
import { normalizeProfile, resolveProfiles } from '../src/game/profile.ts';
import { findBestMove } from '../src/game/chessAI.js';

const W = { m: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6', c: 'w', t: 2 };
const B = { m: 'e2e4 c7c5 g1f3 d7d6', c: 'b', t: 1 };

const startCells = () =>
  Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => {
    const type = r % 7 === 0 ? ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'][c] : r === 1 || r === 6 ? 'pawn' : null;
    return type ? { type, color: r < 2 ? 'b' : 'w', hasMoved: false } : null;
  }));

test('arşiv bozuk kayıtları atar, en yeni maçları tutar, aynı maçı iki kez almaz', () => {
  assert.deepEqual(normalizeArchive([null, { m: 'x', c: 'w' }, { m: 'e2e4', c: 'z' }, B, W]), [W, B]);
  const many = Array.from({ length: ARCHIVE_MAX + 5 }, (_, i) => ({ ...W, t: i }));
  assert.equal(normalizeArchive(many).length, ARCHIVE_MAX);
  assert.equal(normalizeArchive(many)[0].t, ARCHIVE_MAX + 4);
  assert.deepEqual(mergeArchives([W], [W, B]), [W, B]);
});

test('eski profil açılır, iki cihazın arşivi birleşir, vitraylar da sayılır', () => {
  assert.deepEqual(normalizeProfile({ name: 'x' }).archive, []);
  const a = normalizeProfile({ archive: [W], updatedAt: 5 }), b = normalizeProfile({ archive: [B], updatedAt: 6 });
  assert.equal(resolveProfiles(a, b, { seen: 1 }).profile.archive.length, 2);
  assert.equal(mirrorGames({ archive: [W], vitray: { w0: { ...W, o: '', e: 0, r: '' }, w1: { ...B, o: '', e: 0, r: '' } } }).length, 2);
});

test('ayna yalnızca oynadığı renkteki maçların açılışını kullanır', () => {
  const p = { archive: [W, B], vitray: {}, rating: 1290 };
  assert.deepEqual(mirrorBot(p, 'b').style.book, [B.m]);
  assert.deepEqual(mirrorBot(p, 'w').style.book, [W.m]);
  assert.equal(mirrorBot(p).elo, 1200);
  assert.deepEqual(habits([W, B]), { white: 'd4', against: 'e4', reply: 'c5' });
  const cells = startCells();
  cells[4][4] = cells[6][4]; cells[6][4] = null;
  const mv = findBestMove({ cells, turn: 'b', ep: null, style: mirrorBot(p, 'b').style, uciHistory: ['e2e4'] }, 3);
  assert.deepEqual([mv.fromR, mv.fromC, mv.toR, mv.toC, mv.book], [1, 2, 3, 2, true]);
});

test('saldırı maçı saldırgan, geri çekilen maç savunmacı, az hamle dengeli sayılır', () => {
  const twice = (m, c) => [1, 2, 3, 4, 5].map((t) => ({ m, c, t }));
  assert.ok(aggressionOf(twice(OPERA.m, OPERA.color)) > 0.5);
  const quiet = 'e2e3 e7e6 d2d3 d7d6 b1d2 b8d7 g1e2 g8e7 c2c3 c7c6 a2a3 a7a6 d1c2 h7h6 d2b1 h6h5 c2d1 h5h4 h1g1 h4h3 b1d2 a6a5';
  assert.ok(aggressionOf(twice(quiet, 'w')) < -0.25);
  assert.equal(aggressionOf([]), 0);
  assert.equal(aggressionOf([{ m: OPERA.m, c: OPERA.color, t: 0 }]), 0);
});

test('bilerek kaybedilmiş maçlar aynayı mata sokmaz', () => {
  const line = 'e2e4 e7e5 f1c4 b8c6 d1h5';
  const cells = startCells();
  for (const u of line.split(' ')) {
    const [fc, fr, tc, tr] = [u.charCodeAt(0) - 97, 8 - u[1], u.charCodeAt(2) - 97, 8 - u[3]];
    cells[tr][tc] = { ...cells[fr][fc], hasMoved: true };
    cells[fr][fc] = null;
  }
  const archive = [1, 2, 3, 4, 5].map((t) => ({ m: `${line} g8f6 h5f7`, c: 'b', t }));
  const { style } = mirrorBot({ archive, vitray: {}, rating: 2400 }, 'b');
  const mv = findBestMove({ cells, turn: 'b', ep: null, style, uciHistory: line.split(' ') }, 5);
  assert.notDeepEqual([mv.fromR, mv.fromC, mv.toR, mv.toC], [0, 6, 2, 5]);
});
