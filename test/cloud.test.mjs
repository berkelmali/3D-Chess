import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, resolveProfiles } from '../src/game/profile.ts';

const P = (o) => ({ ...defaultProfile(), ...o });

test('Bulutu hiç okumamış cihaz, saati yeni olsa da buluttaki profili ezmez', () => {
  const cloud = P({ gold: 777, rating: 1200, updatedAt: 100, story: { ice: 3 } });
  const blank = P({ updatedAt: 999, achievements: { mate: 5 } });
  const r = resolveProfiles(blank, cloud, { fresh: true });
  assert.equal(r.cloudWon, true);
  assert.equal(r.profile.gold, 777);
  assert.equal(r.profile.rating, 1200);
  assert.deepEqual(r.profile.achievements, { mate: 5 });
  assert.equal(r.profile.story.ice, 3);
});

test('Araya başka cihaz girmediyse yerel kayıt olduğu gibi yazılır', () => {
  const local = P({ gold: 10, updatedAt: 200 });
  const cloud = P({ gold: 50, updatedAt: 100, ownedPieces: ['klasik', 'buz'] });
  assert.equal(resolveProfiles(local, cloud, { seen: 100 }).profile, local);
  assert.equal(resolveProfiles(local, null).profile, local);
});

test('İki cihaz: yeni kayıt geçerli olur, biriken kazanımlar birleşir', () => {
  const local = P({ gold: 10, updatedAt: 300, ownedPieces: ['klasik', 'lav'], story: { ice: 1, lava: 2 }, achievements: { a: 1 }, masters: {} });
  const cloud = P({ gold: 50, updatedAt: 200, ownedPieces: ['klasik', 'buz'], story: { ice: 3 }, achievements: { b: 2 }, masters: { opera: 7 } });
  const { profile, cloudWon } = resolveProfiles(local, cloud, { seen: 100 });
  assert.equal(cloudWon, false);
  assert.equal(profile.gold, 10);
  assert.deepEqual(profile.masters, { opera: 7 });
  assert.deepEqual(profile.ownedPieces, ['klasik', 'lav', 'buz']);
  assert.deepEqual(profile.story, { ice: 3, lava: 2 });
  assert.deepEqual(profile.achievements, { a: 1, b: 2 });
  assert.equal(resolveProfiles({ ...local, updatedAt: 150 }, cloud, { seen: 100 }).profile.gold, 50);
});

test('Birleşen kaydı öteki cihaz fark eder, üzerine yazıp silmez', () => {
  let cloud = P({ updatedAt: 5 });
  const b = resolveProfiles(P({ updatedAt: 3, achievements: { b: 1 } }), cloud, { seen: 2 });
  cloud = b.profile;
  assert.notEqual(cloud.updatedAt, 5);
  const a = resolveProfiles(P({ updatedAt: 6000, gold: 7 }), cloud, { seen: 5 });
  assert.deepEqual(a.profile.achievements, { b: 1 });
  assert.equal(a.profile.gold, 7);
});

test('Değişiklik yapmamış cihaz bulutu olduğu gibi alır, silinenler geri gelmez', () => {
  const old = P({ updatedAt: 5, ownedPieces: ['klasik', 'buz'], achievements: { x: 1 } });
  const reset = P({ updatedAt: 9 });
  assert.equal(resolveProfiles(old, reset, { seen: 5 }).profile, reset);
  assert.equal(resolveProfiles(old, P({ updatedAt: 5 }), {}).cloudWon, true);
});
