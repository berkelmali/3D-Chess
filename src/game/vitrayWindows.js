// Katedral modelindeki pencere camlarını bulur ve vitrayları önlerine takar.
import * as THREE from 'three';
import { designVitray, paintVitray, replayGame, slotKey, ROSE_SLOT, VITRAY_SLOTS } from './vitray.ts';

const GAIN = 1.15;

/** Dışbükey zarf (saat yönünün tersine) */
function convexHull(points) {
  const P = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return half(P).concat(half(P.slice().reverse()));
}

/**
 * Cam geometrisini ayrı pencerelere böler. Modelde her camın iki katmanı var; yalnızca içerideki döner.
 * @param {{rose:boolean, positions:number[][], index:ArrayLike<number>}[]} meshes dünya koordinatlarında
 * @returns {{rose:boolean, center:number[], normal:number[], right:number[], origin:number[], w:number, h:number, hull:number[][]}[]}
 */
export function findWindows(meshes) {
  const found = [];
  for (const { rose, positions, index } of meshes) {
    const ids = new Map();
    const parent = [];
    const root = (x) => {
      while (parent[x] !== x) x = parent[x];
      return x;
    };
    const idOf = positions.map((p) => {
      const k = p.map((v) => v.toFixed(3)).join();
      if (!ids.has(k)) {
        ids.set(k, parent.length);
        parent.push(parent.length);
      }
      return ids.get(k);
    });
    for (let t = 0; t < index.length; t += 3) {
      const a = root(idOf[index[t]]);
      parent[root(idOf[index[t + 1]])] = a;
      parent[root(idOf[index[t + 2]])] = a;
    }
    const groups = new Map();
    positions.forEach((p, i) => {
      const r = root(idOf[i]);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(p);
    });
    for (const pts of groups.values()) {
      const min = [0, 1, 2].map((d) => Math.min(...pts.map((p) => p[d])));
      const max = [0, 1, 2].map((d) => Math.max(...pts.map((p) => p[d])));
      const center = min.map((v, d) => (v + max[d]) / 2);
      const onSide = max[0] - min[0] < 0.1;
      const normal = onSide ? [-Math.sign(center[0]), 0, 0] : [0, 0, -Math.sign(center[2])];
      const inward = center[0] * normal[0] + center[2] * normal[2];
      const twin = found.findIndex((f) => Math.hypot(f.center[0] - center[0], f.center[1] - center[1], f.center[2] - center[2]) < 0.2);
      if (twin >= 0 && found[twin].inward >= inward) continue;
      const right = [normal[2], 0, -normal[0]];
      const w = onSide ? max[2] - min[2] : max[0] - min[0];
      const lift = rose ? 0.03 : 0.004;
      const origin = [0, 1, 2].map((d) => (d === 1 ? min[1] : center[d] - (right[d] * w) / 2 + normal[d] * lift));
      const hull = convexHull(pts.map((p) => [(p[0] - origin[0]) * right[0] + (p[2] - origin[2]) * right[2], p[1] - origin[1]]));
      const win = { rose, center, normal, right, origin, w, h: max[1] - min[1], hull, inward };
      if (twin >= 0) found[twin] = win;
      else found.push(win);
    }
  }
  // Dolma sırası: önce beyazın karşısındaki ikili, sonra tahtaya yakın yan pencereler, en son güney duvarı ve gül
  const rank = (f) => (f.rose ? 3 : Math.abs(f.normal[0]) ? 1 : f.center[2] < 0 ? 0 : 2);
  const near = (f) => Math.round(Math.hypot(f.center[0], f.center[2]) * 10);
  return found.sort((a, b) => rank(a) - rank(b) || near(a) - near(b) || a.center[2] - b.center[2] || a.center[0] - b.center[0]);
}

/** Sahnedeki pencerelere vitray takan yönetici */
export function createVitrayWindows(scene, glassMeshes) {
  scene.updateMatrixWorld(true);
  const windows = findWindows(
    glassMeshes.map((o) => {
      const pos = o.geometry.attributes.position;
      const positions = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).toArray());
      return { rose: o.name.includes('Rose'), positions, index: o.geometry.index ? o.geometry.index.array : positions.map((_, i) => i) };
    })
  );
  const ready = windows.length === VITRAY_SLOTS && windows[ROSE_SLOT].rose;
  if (!ready) console.warn('Vitray: beklenen pencere sayısı bulunamadı', windows.length);
  const tint = new THREE.Color(GAIN, GAIN, GAIN);
  const slots = new Map(); // anahtar -> { sig, mesh, design, canvas, texture, scale }
  const queue = [];
  let wanted = {};
  let pxPerM = 380;
  let reveal = null;

  function drop(key) {
    const s = slots.get(key);
    if (!s) return;
    scene.remove(s.mesh);
    s.mesh.geometry.dispose();
    s.mesh.material.dispose();
    s.texture.dispose();
    slots.delete(key);
  }
  function build(key) {
    const entry = wanted[key];
    const win = windows[Number(key.slice(1))];
    drop(key);
    if (!entry || !win) return;
    const game = replayGame(entry);
    if (!game) return;
    const design = designVitray(game, win.hull, win.rose);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(win.w * pxPerM);
    canvas.height = Math.round(win.h * pxPerM);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const geometry = new THREE.ShapeGeometry(new THREE.Shape(win.hull.map((p) => new THREE.Vector2(p[0], p[1]))));
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / win.w, position.getY(i) / win.h);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, fog: false }));
    mesh.material.color.copy(tint);
    mesh.name = `Vitray_${key}`;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.makeBasis(new THREE.Vector3(...win.right), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...win.normal)).setPosition(...win.origin);
    mesh.matrixWorldNeedsUpdate = true;
    scene.add(mesh);
    const slot = { sig: sigOf(entry), mesh, design, canvas, texture };
    slots.set(key, slot);
    paint(slot, reveal && reveal.key === key ? 0 : 1);
  }
  function paint(s, progress) {
    // İşlemcide çizilen tuval: ekran kartı tuvalini dokuya kopyalamak 1-2 sn'lik donma yapıyordu
    const ctx = s.canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, s.canvas.width, s.canvas.height);
    paintVitray(ctx, s.design, s.canvas.width / s.design.w, progress);
    s.texture.needsUpdate = true;
  }
  const sigOf = (e) => `${pxPerM}|${e.c}|${e.m}`;
  function sync() {
    queue.length = 0;
    for (const key of slots.keys()) if (!wanted[key]) drop(key);
    for (const key of Object.keys(wanted)) if (slots.get(key)?.sig !== sigOf(wanted[key])) queue.push(key);
  }

  return {
    /** Profildeki vitrayları takar; her karede en fazla bir pencere hazırlanır, oyun takılmaz */
    set(map) {
      if (!ready) return;
      wanted = {};
      for (let i = 0; i < VITRAY_SLOTS; i++) if (map && map[slotKey(i)]) wanted[slotKey(i)] = map[slotKey(i)];
      sync();
    },
    setQuality(q) {
      const next = q === 'low' ? 170 : q === 'medium' ? 260 : 380;
      if (next === pxPerM) return;
      pxPerM = next;
      sync();
    },
    /** Mekânın pencere ışığı vitrayı hafifçe boyar */
    setTint(color) {
      tint.setRGB(1, 1, 1);
      if (color) tint.lerp(color, 0.3);
      tint.multiplyScalar(GAIN);
      for (const s of slots.values()) s.mesh.material.color.copy(tint);
    },
    /** Zafer töreni: camlar hamle sırasıyla dolar */
    reveal(key, seconds) {
      if (!ready || !wanted[key]) return false;
      reveal = { key, t: 0, dur: Math.max(0.1, seconds), lit: 0 };
      const i = queue.indexOf(key);
      if (i >= 0) queue.splice(i, 1);
      build(key);
      return true;
    },
    finishReveal() {
      const s = reveal && slots.get(reveal.key);
      reveal = null;
      if (s) paint(s, 1);
    },
    /** Pencereyi kadraja sığdıran kamera konumu */
    pose(key, camera, freeW = 1, freeH = 1) {
      const win = ready && windows[Number(String(key).slice(1))];
      if (!win) return null;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const dist = Math.max(win.h / 2 / tan / freeH, win.w / 2 / tan / (camera.aspect * freeW)) * 1.25;
      const target = new THREE.Vector3(...win.center);
      return { target, pos: target.clone().addScaledVector(new THREE.Vector3(...win.normal), dist).setY(win.center[1] - 0.25) };
    },
    update(dt) {
      if (queue.length) build(queue.shift());
      if (!reveal) return;
      reveal.t += dt;
      const s = slots.get(reveal.key);
      const u = reveal.t / reveal.dur;
      if (!s || u >= 1) this.finishReveal();
      else {
        // Yalnızca yeni bir cam yandığında çiz: her karede doku yüklemek zayıf ekran kartını yorar
        const lit = Math.floor(u * (s.design.panes.length + 1));
        if (lit !== reveal.lit) paint(s, u);
        reveal.lit = lit;
      }
    },
    state: () => ({ windows: windows.length, built: [...slots.keys()].sort(), queued: queue.length, revealing: reveal ? reveal.key : null })
  };
}
