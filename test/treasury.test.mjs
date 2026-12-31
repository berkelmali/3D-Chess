// Hazine Odası: her başarımın bir kupası ve kendine ait bir yeri olmalı
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS } from '../src/game/achievements.ts';
import { TROPHY_IDS, treasuryLayout, treasuryWalk } from '../src/game/treasury.js';

const ids = ACHIEVEMENTS.map((a) => a.id).sort();

test('her başarımın 3D kupası var', () => {
  assert.deepEqual([...TROPHY_IDS].sort(), ids);
});

test('kaideler üst üste binmez, gezinti her kupaya bir kez uğrar', () => {
  assert.deepEqual([...treasuryWalk(ACHIEVEMENTS)].sort(), ids);
  const spots = Object.values(treasuryLayout(ACHIEVEMENTS));
  spots.forEach(([x, z], i) => {
    for (const [x2, z2] of spots.slice(i + 1)) assert.ok(Math.max(Math.abs(x - x2), Math.abs(z - z2)) > 0.6, `${x},${z} ile ${x2},${z2}`);
    // Katedralin sütunları (x = ±4,25, yarıçap 0,86) ve kuzey duvarı
    assert.ok(Math.abs(x) + 0.25 < 3.39 && z - 0.25 > -18.1);
  });
});
