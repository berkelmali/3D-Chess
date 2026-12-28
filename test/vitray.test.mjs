import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { addVitray, designVitray, historyToUci, mergeVitrays, moveVitray, pendingVitrays, normalizeVitray, parseUci, polyArea, replayGame, slotKey, LANCET_HULL, PENDING_KEY, ROSE_HULL, ROSE_SLOT, VITRAY_SLOTS } from '../src/game/vitray.ts';
import { findWindows } from '../src/game/vitrayWindows.js';

const OPERA =
  'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8';
const entry = (m = OPERA, c = 'w', t = 1) => ({ m, c, o: 'Test', e: 800, r: 'checkmate', t });

test('Vitray: maç kurallara göre oynatılır (rok, taş alma, şah, mat)', () => {
  const g = replayGame(entry());
  assert.equal(g.moves.length, 33);
  assert.equal(g.mate, true);
  assert.equal(g.piece, 'rook');
  assert.deepEqual(g.king, { r: 0, c: 4 });
  assert.equal(g.moves.filter((m) => m.check).length, 4);
  // geçerken alma ve terfi
  assert.equal(replayGame(entry('e2e4 a7a6 e4e5 d7d5 e5d6')).moves[4].cap, true);
  const promo = replayGame(entry('a2a4 b7b5 a4b5 a7a6 b5a6 h7h6 a6a7 h6h5 a7b8n'));
  assert.equal(promo.piece, 'knight');
  assert.equal(replayGame(entry('e2e5')), null);
  assert.equal(replayGame(entry('e2e4 e2e4')), null);
});

test('Vitray: desen belirlenimci, camlar pencereyi doldurur ve dışına taşmaz', () => {
  const g = replayGame(entry());
  const d = designVitray(g, LANCET_HULL);
  assert.deepEqual(d, designVitray(replayGame(entry()), LANCET_HULL));
  assert.notDeepEqual(d.panes, designVitray(replayGame(entry('f2f3 e7e5 g2g4 d8h4', 'b')), LANCET_HULL).panes);
  for (const [design, hull] of [[d, LANCET_HULL], [designVitray(g, ROSE_HULL, true), ROSE_HULL]]) {
    for (const p of design.panes.flatMap((x) => x.poly)) {
      assert.ok(p.every(Number.isFinite));
      assert.ok(p[0] > -1e-6 && p[0] < design.w + 1e-6 && p[1] > -1e-6 && p[1] < design.h + 1e-6);
    }
    const rim = design.panes.slice(0, g.moves.length);
    assert.equal(rim.length, 33);
    // madalyon halkası öteki camların üstüne çizilir, alan toplamına katılmaz
    const flat = hull === LANCET_HULL ? design.panes.slice(0, -16) : design.panes;
    const cover = flat.reduce((s, x) => s + polyArea(x.poly), 0) / polyArea(hull);
    assert.ok(cover > 0.85 && cover < 1.02, `kaplama ${cover}`);
  }
});

test('Vitray: çok kısa ve çok uzun maçlar da geçerli desen verir', () => {
  const shuffle = ['g1f3 g8f6 f3g1 f6g8'];
  const long = Array(75).fill(shuffle[0]).join(' ');
  for (const m of ['e2e4', long]) {
    const g = replayGame(entry(m));
    for (const [hull, rose] of [[LANCET_HULL, false], [ROSE_HULL, true]]) {
      const d = designVitray(g, hull, rose);
      assert.ok(d.panes.every((p) => p.poly.length > 2 && p.poly.flat().every(Number.isFinite)));
      assert.ok(d.medal.at.every(Number.isFinite));
    }
  }
});

test('Vitray arşivi: boş pencere, bekleyen vitray, taşıma ve yer değiştirme', () => {
  let map = {};
  for (let i = 0; i < ROSE_SLOT; i++) {
    const r = addVitray(map, entry(OPERA, 'w', i));
    assert.equal(r.key, slotKey(i));
    map = r.map;
  }
  assert.equal(map[slotKey(ROSE_SLOT)], undefined, 'gül pencere kendiliğinden dolmaz');
  const full = addVitray(map, entry(OPERA, 'w', 99));
  assert.equal(full.key, PENDING_KEY);
  const placed = moveVitray(full.map, PENDING_KEY, 'w4');
  assert.equal(placed.w4.t, 99);
  assert.equal(placed[PENDING_KEY], undefined);
  const swapped = moveVitray(map, 'w1', 'w2');
  assert.deepEqual([swapped.w1.t, swapped.w2.t], [2, 1]);
  const toRose = moveVitray(map, 'w3', slotKey(ROSE_SLOT));
  assert.equal(toRose.w3, undefined);
  assert.equal(toRose[slotKey(ROSE_SLOT)].t, 3);
  assert.equal(moveVitray(map, slotKey(ROSE_SLOT), 'w0'), map, 'boş pencereden taşınmaz');
});

test('Vitray arşivi: pencereler doluyken gelen vitraylar sırada bekler, hiçbiri silinmez', () => {
  let map = {};
  for (let i = 0; i < ROSE_SLOT + 12; i++) map = addVitray(map, entry(OPERA, 'w', i)).map;
  assert.deepEqual(pendingVitrays(map).map((e) => e.t), Array.from({ length: 12 }, (_, i) => ROSE_SLOT + i));
  assert.deepEqual(normalizeVitray(JSON.parse(JSON.stringify(map))), map);
  const placed = moveVitray(map, PENDING_KEY, slotKey(ROSE_SLOT));
  assert.equal(placed[slotKey(ROSE_SLOT)].t, ROSE_SLOT);
  assert.deepEqual(pendingVitrays(placed).map((e) => e.t), Array.from({ length: 11 }, (_, i) => ROSE_SLOT + 1 + i));
});

test('Vitray arşivi: iki cihazın vitrayları birleşir, aynı maç iki kez eklenmez', () => {
  const e = (t) => entry(OPERA, 'w', t);
  const win = { w0: e(1), w5: e(2), w1: e(4) };
  const merged = mergeVitrays(win, { w0: e(1), w1: e(2), w2: e(3), w5: e(6), new: e(5) });
  assert.deepEqual(Object.values(merged).map((x) => x.t).sort(), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([merged.w0.t, merged.w5.t, merged.w1.t, merged.w2.t], [1, 2, 4, 3]);
  assert.deepEqual(mergeVitrays(win, win), win);
});

test('Vitray arşivi: bozuk kayıtlar atılır, sağlamlar korunur', () => {
  const ok = entry();
  assert.deepEqual(normalizeVitray({ w0: ok, w1: { m: 'e9e4', c: 'w' }, w2: { m: 5, c: 'w' }, w3: { ...ok, c: 'x' }, w24: ok, zz: ok, new: ok }), { w0: ok, new: ok });
  assert.deepEqual(normalizeVitray(null), {});
  assert.deepEqual(normalizeVitray({ w0: { ...ok, m: Array(601).fill('e2e4').join(' ') } }), {});
});

test('Vitray: motor geçmişi UCI olarak saklanıp geri okunur', () => {
  const uci = historyToUci([{ move: { fromR: 6, fromC: 4, toR: 4, toC: 4, promotion: null } }, { move: { fromR: 1, fromC: 0, toR: 0, toC: 1, promotion: 'knight' } }]);
  assert.equal(uci, 'e2e4 a7b8n');
  assert.deepEqual(parseUci('a7b8n'), { fromR: 1, fromC: 0, toR: 0, toC: 1, promotion: 'knight' });
});

test('Vitray: katedral modelinde 23 sivri pencere ve bir gül pencere bulunur', () => {
  const b = zlib.gunzipSync(Buffer.from(fs.readFileSync(path.join(process.cwd(), 'public/assets/glb/option8_cathedral.glb.gz.b64'), 'utf-8').trim(), 'base64'));
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString());
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    const dims = { SCALAR: 1, VEC3: 3 }[a.type], size = a.componentType === 5123 ? 2 : 4;
    const at = (o) => (a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5125 ? b.readUInt32LE(o) : b.readUInt16LE(o));
    return Array.from({ length: a.count }, (_, q) =>
      Array.from({ length: dims }, (_, d) => at(28 + n + (v.byteOffset || 0) + (a.byteOffset || 0) + q * (v.byteStride || dims * size) + d * size))
    );
  };
  const meshes = j.nodes
    .filter((o) => o.mesh != null && /Glass/.test(o.name))
    .map((o) => {
      const p = j.meshes[o.mesh].primitives[0];
      return { rose: o.name.includes('Rose'), positions: read(p.attributes.POSITION).map((q) => [q[0], q[1], q[2] - 0.65]), index: read(p.indices).flat() };
    });
  const wins = findWindows(meshes);
  assert.equal(wins.length, VITRAY_SLOTS);
  assert.deepEqual(wins.map((w) => w.rose), [...Array(ROSE_SLOT).fill(false), true]);
  for (const w of wins) assert.ok(w.hull.length > 20 && w.hull.every((p) => p[0] > -0.01 && p[0] < w.w + 0.01 && p[1] > -0.01 && p[1] < w.h + 0.01));
});
