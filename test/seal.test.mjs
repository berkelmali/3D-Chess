import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyRun, DAILY_ROUNDS, mergeDailySeal, normalizeDailySeal, runeById, sealBotIndex, sealPosition } from '../src/game/seal.ts';
import { defaultProfile, normalizeProfile, resolveProfiles } from '../src/game/profile.ts';

const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));

test('Günün Seferi: aynı gün herkese aynı, günler birbirinden farklı', () => {
  const kinds = new Set();
  for (const day of days) {
    const run = dailyRun(day);
    assert.deepEqual(dailyRun(day), run);
    assert.equal(run.offer.length, 3);
    assert.equal(new Set(run.offer).size, 3);
    assert.ok(runeById(run.runes[0]));
    const bots = [0, 1, 2].map((i) => sealBotIndex(i, run));
    assert.ok(bots[0] < bots[1] && bots[1] < bots[2] && bots[2] < 5, bots.join());
    assert.equal(sealPosition(run).cells.length, 8);
    kinds.add([run.runes[0], ...run.offer, ...bots].join());
  }
  assert.ok(kinds.size > 250, String(kinds.size));
  assert.equal(new Set(days.map((d) => dailyRun(d).runes[0])).size, 8);
});

test('Uzun seferde rakip sırası değişmedi', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => sealBotIndex(i)), [0, 1, 2, 3, 4, 5]);
});

test('Günün Seferi kaydı: bozuk kayıt atılır, iki cihazda yeni gün ve çok zafer kalır', () => {
  assert.deepEqual(normalizeDailySeal({ day: '2026-12-30', wins: 9 }), { day: '2026-12-30', wins: DAILY_ROUNDS });
  assert.equal(normalizeDailySeal({ day: 'dün', wins: 1 }), null);
  assert.deepEqual(mergeDailySeal({ day: '2026-12-30', wins: 1 }, { day: '2026-12-30', wins: 2 }), { day: '2026-12-30', wins: 2 });
  assert.deepEqual(mergeDailySeal({ day: '2026-12-31', wins: 0 }, { day: '2026-12-30', wins: 3 }), { day: '2026-12-31', wins: 0 });
  // Firebase tanımsız alanı kabul etmez
  assert.equal(normalizeProfile({ gold: 1 }).dailySeal, null);
  const a = { ...defaultProfile(), updatedAt: 3 };
  assert.equal(resolveProfiles(a, { ...defaultProfile(), updatedAt: 4 }, { seen: 1 }).profile.dailySeal, null);
});
