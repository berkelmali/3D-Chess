import test from 'node:test';
import assert from 'node:assert/strict';
import { createSmoother, MIN_RATIO } from '../src/game/smooth.js';

/** ms(oran): o çözünürlükte bir karenin süresi. Oran değişimlerini döndürür. */
function run(s, ms, seconds) {
  const seen = [];
  for (let t = 0; t < seconds * 1000; ) {
    const d = ms(s.ratio);
    t += d;
    if (s.frame(d)) seen.push(s.ratio);
  }
  return seen;
}

test('Akıcılık: yavaş bilgisayarda çözünürlük birkaç saniyede iner ve orada kalır', () => {
  const s = createSmoother(1.25);
  const gpu = (r) => 8 + 21 * r * r;
  assert.ok(run(s, gpu, 8).length <= 4);
  assert.ok(gpu(s.ratio) <= 26, `kare ${gpu(s.ratio)} ms`);
  assert.deepEqual(run(s, gpu, 60), []);
});

test('Akıcılık: hızlı bilgisayarda çözünürlüğe hiç dokunulmaz', () => {
  const s = createSmoother(2);
  assert.deepEqual(run(s, () => 16.7, 60), []);
  assert.equal(s.ratio, 2);
});

test('Akıcılık: alt sınırın altına inmez, sınırı zaten düşük olan kalite değişmez', () => {
  const s = createSmoother(1.25);
  run(s, () => 90, 20);
  assert.equal(s.ratio, MIN_RATIO);
  const low = createSmoother(0.75);
  assert.deepEqual(run(low, () => 90, 20), []);
});

test('Akıcılık: geçici yavaşlık bitince çözünürlük tam değerine döner', () => {
  const s = createSmoother(1);
  run(s, () => 60, 5);
  assert.ok(s.ratio < 1);
  run(s, () => 16.7, 60);
  assert.equal(s.ratio, 1);
});

test('Akıcılık: tutmayan yükseltme bir kez denenir, çözünürlük gidip gelmez', () => {
  const s = createSmoother(1.25);
  // 60 Hz ekran: 0.9 üstünde kare kaçar
  const ms = (r) => (r > 0.9 ? 33.3 : 16.7);
  run(s, ms, 40);
  assert.deepEqual(run(s, ms, 300), []);
  assert.ok(s.ratio <= 0.9);
});

test('Akıcılık: toplu takılan kareler de yavaşlık sayılır', () => {
  // Ölçülen gerçek durum: 30 kare akıcı, sonra yarım ile bir saniye arası donma
  const s = createSmoother(1.25);
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 30; i++) s.frame(17);
    s.frame(800);
  }
  assert.ok(s.ratio < 1.25);
});

test('Akıcılık: tek takılma ve gizli pencere yavaşlık sayılmaz', () => {
  const s = createSmoother(1.25);
  for (let k = 0; k < 5; k++) {
    s.frame(900);
    for (let i = 0; i < 300; i++) assert.equal(s.frame(16.7), false);
    s.frame(60000);
  }
  assert.equal(s.ratio, 1.25);
});
