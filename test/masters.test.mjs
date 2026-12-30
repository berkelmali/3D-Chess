import test from 'node:test';
import assert from 'node:assert/strict';
import { MASTERS, masterMoves, normalizeMasters } from '../src/game/masters.ts';
import { parseUci, replayGame } from '../src/game/vitray.ts';
import { moveToSAN } from '../src/game/chessAI.js';

test('Ölümsüz Maçlar: hamleler kurallı, notasyon doğru, sorular ustanın hamlesinde', () => {
  for (const g of MASTERS) {
    const uci = g.m.split(' ');
    const end = replayGame({ m: g.m, c: g.color });
    assert.ok(end?.mate, g.id);
    const sans = uci.map((u, i) => {
      const { cells, turn, ep } = replayGame({ m: uci.slice(0, i + 1).join(' '), c: 'w' }).prev;
      const m = parseUci(u);
      return moveToSAN(cells, turn, m.fromR, m.fromC, m.toR, m.toC, ep, m.promotion);
    });
    assert.equal(sans.join(' '), g.sans);
    assert.equal(g.evals.length, uci.length + 1);
    assert.equal(masterMoves(g).length, uci.length);
    for (const a of g.asks) assert.equal(a.ply % 2 === 0 ? 'w' : 'b', g.color);
    assert.equal(g.asks.at(-1).ply, uci.length - 1);
    for (const u of g.alts || []) assert.ok(replayGame({ m: [...uci.slice(0, -1), u].join(' '), c: g.color })?.mate, u);
    for (const s of g.scenes) assert.ok(s.from + s.count <= uci.length);
  }
});

test('Ölümsüz Maçlar: bozuk ya da tanınmayan emanet kaydı atılır', () => {
  assert.deepEqual(normalizeMasters({ opera: 5, yok: 3 }), { opera: 5 });
  assert.deepEqual(normalizeMasters({ opera: 'x' }), {});
  assert.deepEqual(normalizeMasters(undefined), {});
});
