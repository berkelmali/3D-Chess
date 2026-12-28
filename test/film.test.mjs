import test from 'node:test';
import assert from 'node:assert/strict';
import { chance, pickScenes, MAX_MOMENTS } from '../src/game/film.ts';

// evals: her yarım hamleden sonraki değer; ilk değer başlangıç
const game = (evals, cls = {}, san = {}) =>
  evals.slice(1).map((e, i) => ({ ply: i, color: i % 2 ? 'b' : 'w', san: san[i] || 'e4', evalBefore: evals[i], evalAfter: e, cls: cls[i] || 'good' }));

test('Film: dönüm noktaları sırayla, hatanın cezası aynı sahnede', () => {
  const m = game([0, 0, 0, 0, -600, -600, -600, -600, -600, -600], { 3: 'blunder' });
  assert.deepEqual(pickScenes(m), [{ from: 3, count: 2 }, { from: 8, count: 1 }]);
});

test('Film: iki an arasındaki tek hamle atlanmaz', () => {
  const m = game([0, 0, 300, 300, -100, -100, -100, -100, -100]);
  assert.deepEqual(pickScenes(m), [{ from: 1, count: 3 }, { from: 7, count: 1 }]);
});

test('Film: son hamle her zaman var, sakin maç taş almalarla tamamlanır', () => {
  assert.deepEqual(pickScenes([]), []);
  assert.deepEqual(pickScenes(game([0, 0])), [{ from: 0, count: 1 }]);
  const calm = game([0, 5, 0, 10, 0, 5, 0, 5, 0], {}, { 1: 'Nxe4', 4: 'Bb5+' });
  assert.deepEqual(pickScenes(calm), [{ from: 1, count: 1 }, { from: 4, count: 1 }, { from: 7, count: 1 }]);
  // son hamle hata olsa da maçın dışına taşmaz
  assert.deepEqual(pickScenes(game([0, 0, 900], { 1: 'blunder' })), [{ from: 1, count: 1 }]);
});

test('Film: çok inişli çıkışlı maçta sahne sayısı sınırlı, parlak hamle atlanmaz', () => {
  const ev = Array.from({ length: 61 }, (_, i) => (i % 6 < 3 ? 400 : -400));
  const s = pickScenes(game(ev, { 31: 'brilliant' }));
  assert.ok(s.length <= MAX_MOMENTS + 1);
  assert.ok(s.some((x) => x.from <= 31 && 31 < x.from + x.count));
  assert.equal(s.at(-1).from + s.at(-1).count, 60);
});

test('Film: kazanma şansı hamleyi yapanın gözünden', () => {
  assert.deepEqual(chance({ color: 'w', evalBefore: 0, evalAfter: 0 }), [50, 50]);
  const [a, b] = chance({ color: 'b', evalBefore: 0, evalAfter: 500 });
  assert.equal(a, 50);
  assert.ok(b < 20);
});
