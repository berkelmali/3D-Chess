// Emanetler: Ölümsüz Maçlar'ı tamamlayınca katedralde kaide üstünde duran 3D nesneler.
// Ölçüler sahne birimindedir (metre); +Y yukarı, ön yüz +Z, taban y = 0.

import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const PLINTH = { w: 0.5, h: 0.92, cap: 0.58 };
const GLASS = {
  gap: 0.098, // iki borunun merkezden uzaklığı
  len: 0.23,
  eye: 0.05,
  front: 0.082
};

export function materials(THREE) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    stone: std({ color: 0x57504a, roughness: 0.82, metalness: 0 }),
    trim: std({ color: 0xb58a3a, roughness: 0.34, metalness: 1 }),
    gold: std({ color: 0xe6b34c, roughness: 0.22, metalness: 1 }),
    pearl: std({ color: 0xe9e1d6, roughness: 0.24, metalness: 0.05 }),
    // Katedralde metalin yansıtacağı ortam yok; levha okunabilsin diye daha mat
    plate: std({ color: 0xd9a743, roughness: 0.5, metalness: 0.25 }),
    velvet: std({ color: 0x6d1220, roughness: 0.95, metalness: 0 }),
    porcelain: std({ color: 0xf1ece2, roughness: 0.18, metalness: 0 }),
    cobalt: std({ color: 0x1f3f7a, roughness: 0.25, metalness: 0 }),
    coffee: std({ color: 0x2b1408, roughness: 0.12, metalness: 0 }),
    brass: std({ color: 0xc08f3c, roughness: 0.32, metalness: 0.9 }),
    ivory: std({ color: 0xefe4c8, roughness: 0.6, metalness: 0 }),
    red: std({ color: 0xa81e1e, roughness: 0.4, metalness: 0.2 }),
    steel: std({ color: 0x3a4a63, roughness: 0.35, metalness: 0.4 }),
    leaf: std({ color: 0x3f7a35, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }),
    sand: std({ color: 0xe0b45a, roughness: 0.9, metalness: 0 }),
    glass: std({ color: 0xdfeef2, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
    lens: std({ color: 0x1c2c3c, roughness: 0.05, metalness: 0.4 })
  };
}

/** Kenarları yumuşak kutu; ortası başlangıç noktasında */
export function softBox(THREE, w, h, d, r) {
  const x = w / 2 - r;
  const z = d / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-x, -d / 2);
  s.lineTo(x, -d / 2);
  s.absarc(x, -z, r, -Math.PI / 2, 0);
  s.absarc(x, z, r, 0, Math.PI / 2);
  s.absarc(-x, z, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5);
  const b = Math.min(r * 0.6, h * 0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 6 });
  return g.rotateX(-Math.PI / 2).translate(0, b - h / 2, 0);
}

/** Boru ekseni +Z: profil [yarıçap, z] noktalarından döndürülür */
function turned(THREE, pts, seg = 48) {
  return new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);
}

export function add(THREE, parent, name, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function plateText(THREE, top, bottom) {
  const cv = document.createElement('canvas');
  cv.width = 520;
  cv.height = 220;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2a1c08';
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px Georgia, serif';
  ctx.fillText(top, 260, 104, 480);
  ctx.font = '56px Georgia, serif';
  ctx.fillText(bottom, 260, 180, 480);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, metalness: 0 });
}

/** Altın opera dürbünü: iki sedefli boru, üstte ve altta köprü, ortada odak tekeri */
function buildOperaGlasses(THREE, M) {
  const g = new THREE.Group();
  g.name = 'opera-glasses';
  const { gap, len, eye, front } = GLASS;
  const back = -len / 2;
  for (const [side, x] of [['left', -gap], ['right', gap]]) {
    // Sedef gövde öne doğru genişler
    add(THREE, g, `barrel-${side}`, turned(THREE, [[eye * 0.94, back + 0.045], [eye * 1.02, back + 0.075], [front * 0.84, len / 2 - 0.062], [front * 0.9, len / 2 - 0.036]]), M.pearl, x);
    add(THREE, g, `front-ring-${side}`, turned(THREE, [
      [front * 0.8, len / 2 - 0.044], [front * 0.93, len / 2 - 0.044], [front * 0.95, len / 2 - 0.038], [front * 0.92, len / 2 - 0.03],
      [front * 0.97, len / 2 - 0.02], [front, len / 2 - 0.012], [front, len / 2 - 0.003], [front * 0.97, len / 2], [front * 0.88, len / 2], [front * 0.85, len / 2 - 0.004], [front * 0.82, len / 2 - 0.03]
    ]), M.gold, x);
    add(THREE, g, `eye-ring-${side}`, turned(THREE, [
      [eye * 0.62, back + 0.016], [eye * 0.66, back + 0.002], [eye * 0.74, back], [eye * 1.02, back], [eye * 1.1, back + 0.004], [eye * 1.1, back + 0.012], [eye * 0.9, back + 0.02],
      [eye * 0.84, back + 0.032], [eye * 0.98, back + 0.042], [eye * 1.04, back + 0.048], [eye * 1.0, back + 0.054], [eye * 0.9, back + 0.054]
    ]), M.gold, x);
    add(THREE, g, `front-lens-${side}`, new THREE.SphereGeometry(front * 1.7, 40, 10, 0, Math.PI * 2, 0, Math.asin(0.86 / 1.7)).rotateX(Math.PI / 2), M.lens, x, 0, len / 2 - 0.012 - front * 1.7);
    add(THREE, g, `eye-lens-${side}`, new THREE.CircleGeometry(eye * 0.66, 32).rotateY(Math.PI), M.lens, x, 0, back + 0.012);
  }
  // Köprüler boruların arasında, üstte ve altta
  for (const [name, z, w] of [['front', 0.052, 0.09], ['back', -0.05, 0.116]]) {
    for (const s of [1, -1]) add(THREE, g, `bridge-${name}-${s > 0 ? 'top' : 'bottom'}`, softBox(THREE, w + 0.03, 0.012, 0.026, 0.005), M.gold, 0, s * 0.03, z);
  }
  const post = new THREE.CylinderGeometry(0.0075, 0.0075, 0.15, 20).rotateX(Math.PI / 2);
  add(THREE, g, 'focus-screw', post, M.gold, 0, 0, 0);
  add(THREE, g, 'focus-wheel', turned(THREE, [[0.006, -0.013], [0.024, -0.013], [0.028, -0.009], [0.028, 0.009], [0.024, 0.013], [0.006, 0.013]], 32), M.trim, 0, 0, 0);
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0028, 0.0028, 0.017), M.trim, 24);
  ribs.name = 'focus-wheel-ribs';
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ribs.setMatrixAt(i, m4.makeRotationZ(a).setPosition(Math.cos(a) * 0.0282, Math.sin(a) * 0.0282, 0));
  }
  g.add(ribs);
  return g;
}

/** Dikey eksende döndürülen parça: profil [yarıçap, y], aşağıdan yukarı */
export const lathe = (THREE, pts, seg = 56) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Altın kum saati: iki tabla, üç sütun, camın içinde yarısı akmış kum */
export function buildHourglass(THREE, M) {
  const g = new THREE.Group();
  g.name = 'hourglass';
  const H = 0.4;
  const disc = [[0, 0], [0.112, 0], [0.12, 0.006], [0.12, 0.018], [0.108, 0.026], [0.1, 0.034], [0, 0.034]];
  add(THREE, g, 'base', lathe(THREE, disc), M.gold);
  add(THREE, g, 'top', lathe(THREE, disc.map(([r, y]) => [r, H - y]).reverse()), M.gold);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 6 + (i * Math.PI * 2) / 3;
    add(THREE, g, `post-${i}`, lathe(THREE, [[0.006, 0.03], [0.011, 0.045], [0.006, 0.07], [0.007, 0.15], [0.013, H / 2 - 0.012], [0.013, H / 2 + 0.012], [0.007, 0.25], [0.006, H - 0.07], [0.011, H - 0.045], [0.006, H - 0.03]], 20), M.gold, Math.cos(a) * 0.097, 0, Math.sin(a) * 0.097);
  }
  // Cam profili boğazda daralır; kum aynı profilin içinde kalır
  const R = (y) => 0.01 + 0.066 * Math.min(1, Math.abs(y - H / 2) / 0.12) ** 0.75;
  const ys = Array.from({ length: 41 }, (_, i) => 0.034 + ((H - 0.068) * i) / 40);
  const bulb = add(THREE, g, 'glass', lathe(THREE, ys.map((y) => [R(y), y])), M.glass);
  bulb.castShadow = false;
  bulb.renderOrder = 2;
  const up = ys.filter((y) => y >= H / 2 && y < H / 2 + 0.075);
  add(THREE, g, 'sand-top', lathe(THREE, [[0, H / 2 - 0.004], ...up.map((y) => [R(y) - 0.003, y]), [0, H / 2 + 0.062]]), M.sand);
  const low = ys.filter((y) => y < 0.085);
  add(THREE, g, 'sand-bottom', lathe(THREE, [[0, 0.034], ...low.map((y) => [R(y) - 0.003, y]), [0.03, 0.118], [0, 0.132]]), M.sand);
  add(THREE, g, 'sand-stream', new THREE.CylinderGeometry(0.0022, 0.0022, 0.08, 8), M.sand, 0, H / 2 - 0.036);
  return g;
}

/** Defne çelengi: iki dal, önde altın kurdele, üstte açık uç */
function buildLaurel(THREE, M) {
  const g = new THREE.Group();
  g.name = 'laurel';
  const R = 0.15;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.022, 0.018, 0.02, 0.05, 0, 0.078);
  shape.bezierCurveTo(-0.02, 0.05, -0.022, 0.018, 0, 0);
  const leaf = new THREE.ShapeGeometry(shape, 8);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setZ(i, Math.abs(lp.getX(i)) * 0.55 - (lp.getY(i) / 0.078) ** 2 * 0.012);
  leaf.computeVertexNormals();
  const n = 15;
  const leaves = new THREE.InstancedMesh(leaf, M.leaf, n * 6);
  leaves.name = 'leaves';
  leaves.castShadow = true;
  const o = new THREE.Object3D();
  const berries = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 14, 10), M.gold, n);
  berries.name = 'berries';
  let k = 0;
  let b = 0;
  for (const s of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 + s * (0.06 + (i / 24) * 2.72);
      pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0));
    }
    add(THREE, g, `branch-${s > 0 ? 'right' : 'left'}`, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0065, 8), M.gold);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + s * (0.2 + (i / (n - 1)) * 2.55);
      const along = a + (s * Math.PI) / 2; // dalın büyüdüğü yön
      for (const side of [-1, 0, 1]) {
        o.position.set(Math.cos(a) * R, Math.sin(a) * R, side === 0 ? 0.006 : 0);
        o.rotation.set(0, 0, along - Math.PI / 2 + side * 0.62);
        o.rotateX(side === 0 ? 0.55 : 0.18);
        o.scale.setScalar(i === n - 1 ? 0.8 : 1);
        o.updateMatrix();
        leaves.setMatrixAt(k++, o.matrix);
      }
      if (i % 2 === 1 && b < n) {
        o.position.set(Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02), 0.016);
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        berries.setMatrixAt(b++, o.matrix);
      }
    }
  }
  berries.count = b;
  g.add(leaves, berries);
  // Kurdele: ortada düğüm, iki halka
  add(THREE, g, 'knot', new THREE.SphereGeometry(0.018, 20, 14).scale(1, 0.9, 0.8), M.gold, 0, -R, 0.012);
  for (const s of [1, -1]) {
    const loop = new THREE.TorusGeometry(0.026, 0.0065, 10, 32).scale(1.25, 0.72, 1).rotateZ(s * 0.35);
    add(THREE, g, `bow-${s > 0 ? 'right' : 'left'}`, loop, M.gold, s * 0.038, -R + 0.008, 0.012);
  }
  return g;
}

/** Altın elma: üstte ve altta çukur, sap ve bir yaprak */
function buildApple(THREE, M) {
  const g = new THREE.Group();
  g.name = 'apple';
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI; // 0 alt, π üst
    const top = i / 48;
    const r = 0.118 * Math.sin(t) ** 0.8 * (0.93 + 0.12 * top);
    const dip = 0.036 * Math.exp(-((r / 0.036) ** 2));
    pts.push([i === 0 || i === 48 ? 0 : r, 0.115 - 0.112 * Math.cos(t) + (top < 0.5 ? dip * 0.6 : -dip)]);
  }
  const geo = lathe(THREE, pts, 72);
  // Hafif beş dilimli gövde
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.022 * Math.cos(a * 5);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  add(THREE, g, 'body', geo, M.gold);
  const stem = new THREE.CatmullRomCurve3([[0, 0.185, 0], [0.002, 0.225, 0], [0.018, 0.268, 0.004]].map((v) => new THREE.Vector3(...v)));
  add(THREE, g, 'stem', new THREE.TubeGeometry(stem, 16, 0.0062, 10), M.brass);
  add(THREE, g, 'stem-tip', new THREE.SphereGeometry(0.008, 14, 10), M.brass, 0.018, 0.268, 0.004);
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.03, 0.03, 0.09, 0.034, 0.12, 0);
  s.bezierCurveTo(0.09, -0.03, 0.03, -0.028, 0, 0);
  const leaf = new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 14 });
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setZ(i, lp.getZ(i) + Math.abs(lp.getY(i)) * 0.5 - (lp.getX(i) / 0.12) ** 2 * 0.03);
  leaf.computeVertexNormals();
  const m = add(THREE, g, 'leaf', leaf, M.leaf, -0.001, 0.232, 0.002);
  m.rotation.set(-0.9, 0, Math.PI - 0.25);
  return g;
}

/** Viyana kahve fincanı: tabak, altın yaldızlı fincan, kulp ve kaşık */
function buildCoffeeCup(THREE, M) {
  const g = new THREE.Group();
  g.name = 'coffee-cup';
  add(THREE, g, 'saucer', lathe(THREE, [[0, 0], [0.066, 0], [0.07, 0.006], [0.12, 0.02], [0.158, 0.034], [0.16, 0.038], [0.156, 0.04], [0.118, 0.027], [0.072, 0.014], [0.06, 0.011], [0, 0.011]], 72), M.porcelain);
  add(THREE, g, 'saucer-rim', new THREE.TorusGeometry(0.1585, 0.0026, 10, 72).rotateX(Math.PI / 2), M.gold, 0, 0.0385);
  add(THREE, g, 'cup', lathe(THREE, [
    [0, 0.011], [0.046, 0.011], [0.05, 0.016], [0.046, 0.026], [0.056, 0.036], [0.08, 0.062], [0.092, 0.098], [0.096, 0.14], [0.101, 0.152],
    [0.099, 0.155], [0.0925, 0.141], [0.088, 0.1], [0.076, 0.066], [0.05, 0.042], [0, 0.038]
  ], 72), M.porcelain);
  add(THREE, g, 'cup-band', lathe(THREE, [[0.0915, 0.096], [0.0945, 0.108], [0.0962, 0.122], [0.0955, 0.122], [0.0935, 0.108], [0.0905, 0.096]], 72), M.cobalt);
  for (const [y, r] of [[0.095, 0.0918], [0.123, 0.0956], [0.1535, 0.1], [0.018, 0.0495]]) add(THREE, g, `gilding-${y}`, new THREE.TorusGeometry(r, 0.0024, 10, 72).rotateX(Math.PI / 2), M.gold, 0, y);
  add(THREE, g, 'coffee', new THREE.CircleGeometry(0.0915, 56).rotateX(-Math.PI / 2), M.coffee, 0, 0.132);
  const h = new THREE.CatmullRomCurve3([[0.09, 0.128, 0], [0.122, 0.142, 0], [0.146, 0.122, 0], [0.138, 0.09, 0], [0.108, 0.07, 0], [0.078, 0.064, 0]].map((v) => new THREE.Vector3(...v)));
  add(THREE, g, 'handle', new THREE.TubeGeometry(h, 48, 0.0075, 12), M.porcelain);
  // Kaşık tabağın ön kenarında
  const spoon = new THREE.Group();
  spoon.name = 'spoon';
  add(THREE, spoon, 'bowl', new THREE.SphereGeometry(0.02, 24, 14).scale(1.35, 0.3, 0.9), M.gold, -0.075);
  add(THREE, spoon, 'shaft', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.052, 0.001, 0], [-0.02, 0.007, 0], [0.04, 0.008, 0], [0.078, 0.004, 0]].map((v) => new THREE.Vector3(...v))), 24, 0.0035, 8), M.gold);
  add(THREE, spoon, 'tip', new THREE.SphereGeometry(0.008, 16, 10).scale(1.4, 0.5, 1), M.gold, 0.08, 0.004);
  spoon.position.set(0.0, 0.04, 0.122);
  spoon.rotation.y = 0.12;
  g.add(spoon);
  return g;
}

/** Pirinç pusula: açık kapak, rüzgâr gülü ve kırmızı uçlu iğne */
function buildCompass(THREE, M) {
  const g = new THREE.Group();
  g.name = 'compass';
  const r = 0.125;
  add(THREE, g, 'case', lathe(THREE, [[0, 0], [r * 0.9, 0], [r, 0.01], [r + 0.004, 0.02], [r, 0.03], [r, 0.042], [r - 0.006, 0.046], [r - 0.013, 0.044], [r - 0.014, 0.03], [0, 0.03]], 72), M.brass);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#efe4c8';
  c.fillRect(0, 0, 512, 512);
  c.translate(256, 256);
  c.strokeStyle = c.fillStyle = '#3b2a14';
  c.lineWidth = 4;
  for (const q of [238, 196]) { c.beginPath(); c.arc(0, 0, q, 0, Math.PI * 2); c.stroke(); }
  for (let i = 0; i < 72; i++) {
    c.save();
    c.rotate((i * Math.PI) / 36);
    c.lineWidth = i % 6 ? 2 : 6;
    c.beginPath();
    c.moveTo(0, -238);
    c.lineTo(0, i % 6 ? -222 : -200);
    c.stroke();
    c.restore();
  }
  for (let i = 0; i < 8; i++) {
    const L = i % 2 ? 105 : 150;
    c.save();
    c.rotate((i * Math.PI) / 4);
    for (const s of [1, -1]) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(s * 24, -34);
      c.lineTo(0, -L);
      c.closePath();
      c.fillStyle = s > 0 ? '#8a5a1e' : '#d9a743';
      c.fill();
    }
    c.restore();
  }
  c.fillStyle = '#3b2a14';
  c.font = 'bold 46px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // Uluslararası yön harfleri: kuzey, doğu, güney, batı
  [['N', 0, -174], ['E', 174, 0], ['S', 0, 174], ['W', -174, 0]].forEach(([t, x, y]) => c.fillText(t, x, y));
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  add(THREE, g, 'dial', new THREE.CircleGeometry(r - 0.013, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0 }), 0, 0.0312);
  const needle = new THREE.Group();
  needle.name = 'needle';
  for (const [s, mat] of [[1, M.red], [-1, M.steel]]) {
    const n = new THREE.ConeGeometry(0.0105, 0.082, 4).scale(1, 1, 0.35).rotateX((-s * Math.PI) / 2);
    add(THREE, needle, s > 0 ? 'north' : 'south', n, mat, 0, 0, -s * 0.041);
  }
  add(THREE, needle, 'pivot', new THREE.SphereGeometry(0.0085, 18, 12), M.gold);
  needle.position.y = 0.04;
  needle.rotation.y = -0.5;
  g.add(needle);
  // Kapak arkadaki menteşeden açılır
  const lid = new THREE.Group();
  lid.name = 'lid';
  add(THREE, lid, 'lid-shell', lathe(THREE, [[0, 0], [r - 0.008, 0], [r, 0.004], [r + 0.002, 0.012], [r - 0.004, 0.02], [r * 0.7, 0.026], [0, 0.03]], 72), M.brass, 0, 0, r + 0.004);
  add(THREE, lid, 'lid-ring', new THREE.TorusGeometry(r * 0.72, 0.003, 8, 64).rotateX(Math.PI / 2), M.gold, 0, 0.0, r + 0.004);
  lid.position.set(0, 0.046, -r - 0.004);
  lid.rotation.x = -1.92;
  g.add(lid);
  add(THREE, g, 'hinge', new THREE.CylinderGeometry(0.008, 0.008, 0.06, 18).rotateZ(Math.PI / 2), M.gold, 0, 0.046, -r - 0.004);
  add(THREE, g, 'loop', new THREE.TorusGeometry(0.02, 0.0045, 10, 32).rotateX(Math.PI / 2), M.gold, 0, 0.022, r + 0.022);
  return g;
}

/** Taş kaide, isim levhası ve kadife yastık; soft: yastığın üstü bombeli mi */
function buildStand(THREE, M, id, top, bottom, soft) {
  const root = new THREE.Group();
  root.name = `relic-${id}`;
  const { w, h, cap } = PLINTH;
  add(THREE, root, 'plinth-foot', softBox(THREE, cap, 0.12, cap, 0.02), M.stone, 0, 0.06);
  add(THREE, root, 'plinth-step', softBox(THREE, w + 0.03, 0.05, w + 0.03, 0.02), M.stone, 0, 0.143);
  add(THREE, root, 'plinth-shaft', softBox(THREE, w - 0.08, h - 0.27, w - 0.08, 0.012), M.stone, 0, 0.165 + (h - 0.27) / 2);
  add(THREE, root, 'plinth-band', softBox(THREE, w - 0.05, 0.024, w - 0.05, 0.012), M.trim, 0, h - 0.115);
  add(THREE, root, 'plinth-cap', softBox(THREE, cap, 0.1, cap, 0.022), M.stone, 0, h - 0.052);
  add(THREE, root, 'name-plate', softBox(THREE, 0.28, 0.13, 0.012, 0.004), M.plate, 0, 0.56, (w - 0.08) / 2 + 0.003);
  add(THREE, root, 'name-plate-text', new THREE.PlaneGeometry(0.26, 0.11), plateText(THREE, top, bottom), 0, 0.56, (w - 0.08) / 2 + 0.0095).castShadow = false;

  // Yastık: dürbün için bombeli; dik duran emanetler düz bir mindere oturur
  const cw = 0.46;
  const cd = 0.36;
  const geo = new THREE.BoxGeometry(cw, 0.07, cd, 28, 6, 24);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) / cw) * 2;
    const v = (p.getZ(i) / cd) * 2;
    const puff = Math.max(0, 1 - u ** 4) * Math.max(0, 1 - v ** 4);
    p.setY(i, p.getY(i) * (0.28 + (soft ? 0.92 : 0.6) * Math.min(soft ? 1 : 0.62, puff ** 0.5)));
    p.setX(i, p.getX(i) * (1 - 0.05 * (1 - v * v)));
    p.setZ(i, p.getZ(i) * (1 - 0.06 * (1 - u * u)));
  }
  geo.computeVertexNormals();
  add(THREE, root, 'cushion', geo, M.velvet, 0, h + 0.038);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(THREE, root, `tassel-${x}-${z}`, new THREE.SphereGeometry(0.016, 16, 12), M.gold, x * (cw / 2 - 0.004), h + 0.03, z * (cd / 2 - 0.004));
  return root;
}

// Levha yazısı ve emanetin kendisi. Düz minderin üstü CUSHION_TOP yüksekliğinde
const CUSHION_TOP = PLINTH.h + 0.038 + 0.035 * (0.28 + 0.6 * 0.62);
const RELICS = {
  opera: ['MORPHY', 'PARIS · 1858', (THREE, M) => {
    const glasses = buildOperaGlasses(THREE, M);
    // Kalın ön halka ve ince göz halkası yastığa birlikte değer
    glasses.position.set(0, PLINTH.h + 0.08 + (GLASS.front + GLASS.eye * 1.1) / 2 - 0.007, 0);
    glasses.rotation.x = -Math.asin((GLASS.front - GLASS.eye * 1.1) / (GLASS.len - 0.02));
    return glasses;
  }],
  immortal: ['ANDERSSEN', 'LONDON · 1851', buildHourglass],
  evergreen: ['ANDERSSEN', 'BERLIN · 1852', (THREE, M) => {
    // Çelenk küçük bir altın sehpaya yaslanır
    const g = new THREE.Group();
    const wreath = buildLaurel(THREE, M);
    wreath.position.set(0, 0.205, 0.0);
    wreath.rotation.x = -0.2;
    g.add(wreath);
    add(THREE, g, 'easel-foot', softBox(THREE, 0.2, 0.02, 0.13, 0.008), M.gold, 0, 0.01, -0.005);
    for (const s of [1, -1]) {
      const peg = new THREE.CatmullRomCurve3([[s * 0.06, 0.015, -0.045], [s * 0.112, 0.1, -0.03], [s * 0.145, 0.2, -0.014]].map((v) => new THREE.Vector3(...v)));
      add(THREE, g, `easel-${s > 0 ? 'right' : 'left'}`, new THREE.TubeGeometry(peg, 16, 0.006, 8), M.gold);
    }
    return g;
  }],
  century: ['FISCHER', 'NEW YORK · 1956', buildApple],
  reti: ['RÉTI', 'WIEN · 1910', buildCoffeeCup],
  kingwalk: ['LASKER', 'LONDON · 1912', buildCompass]
};
export const RELIC_IDS = Object.keys(RELICS);

/** Aynı malzemeli parçaları tek çizimde toplar: emanet onlarca yerine birkaç çizim olur */
export function flatten(THREE, root) {
  root.updateMatrixWorld(true);
  const byMat = new Map();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry.index ? o.geometry : mergeVertices(o.geometry);
    const list = byMat.get(o.material) || [];
    byMat.set(o.material, list);
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
      const g = src.clone();
      if (o.isInstancedMesh) {
        o.getMatrixAt(i, m4);
        g.applyMatrix4(m4);
      }
      list.push(g.applyMatrix4(o.matrixWorld));
    }
  });
  const out = new THREE.Group();
  out.name = root.name;
  for (const [mat, list] of byMat) {
    const m = add(THREE, out, 'part', mergeGeometries(list), mat);
    m.castShadow = !mat.transparent;
    if (mat.transparent) m.renderOrder = 2;
  }
  return out;
}

let shared = null;
export function buildRelic(THREE, id) {
  const M = (shared ||= materials(THREE));
  const [top, bottom, make] = RELICS[id];
  const root = buildStand(THREE, M, id, top, bottom, id === 'opera');
  const item = make(THREE, M);
  if (id !== 'opera') item.position.y = CUSHION_TOP - 0.002;
  root.add(item);
  return flatten(THREE, root);
}
