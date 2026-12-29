// Emanetler: Ölümsüz Maçlar'ı tamamlayınca katedralde kaide üstünde duran 3D nesneler.
// Ölçüler sahne birimindedir (metre); +Y yukarı, ön yüz +Z, taban y = 0.

const PLINTH = { w: 0.5, h: 0.92, cap: 0.58 };
const GLASS = {
  gap: 0.098, // iki borunun merkezden uzaklığı
  len: 0.23,
  eye: 0.05,
  front: 0.082
};

function materials(THREE) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    stone: std({ color: 0x57504a, roughness: 0.82, metalness: 0 }),
    trim: std({ color: 0xb58a3a, roughness: 0.34, metalness: 1 }),
    gold: std({ color: 0xe6b34c, roughness: 0.22, metalness: 1 }),
    pearl: std({ color: 0xe9e1d6, roughness: 0.24, metalness: 0.05 }),
    // Katedralde metalin yansıtacağı ortam yok; levha okunabilsin diye daha mat
    plate: std({ color: 0xd9a743, roughness: 0.5, metalness: 0.25 }),
    velvet: std({ color: 0x6d1220, roughness: 0.95, metalness: 0 }),
    lens: std({ color: 0x1c2c3c, roughness: 0.05, metalness: 0.4 })
  };
}

/** Kenarları yumuşak kutu; ortası başlangıç noktasında */
function softBox(THREE, w, h, d, r) {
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

function add(THREE, parent, name, geo, mat, x = 0, y = 0, z = 0) {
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
  ctx.fillText(top, 260, 104);
  ctx.font = '56px Georgia, serif';
  ctx.fillText(bottom, 260, 180);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, metalness: 0 });
}

/** Altın opera dürbünü: iki sedefli boru, üstte ve altta köprü, ortada odak tekeri */
export function buildOperaGlasses(THREE, M = materials(THREE)) {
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

/** Taş kaide, kadife yastık ve üstünde emanet */
export function buildOperaRelic(THREE) {
  const M = materials(THREE);
  const root = new THREE.Group();
  root.name = 'relic-opera';
  const { w, h, cap } = PLINTH;
  add(THREE, root, 'plinth-foot', softBox(THREE, cap, 0.12, cap, 0.02), M.stone, 0, 0.06);
  add(THREE, root, 'plinth-step', softBox(THREE, w + 0.03, 0.05, w + 0.03, 0.02), M.stone, 0, 0.143);
  add(THREE, root, 'plinth-shaft', softBox(THREE, w - 0.08, h - 0.27, w - 0.08, 0.012), M.stone, 0, 0.165 + (h - 0.27) / 2);
  add(THREE, root, 'plinth-band', softBox(THREE, w - 0.05, 0.024, w - 0.05, 0.012), M.trim, 0, h - 0.115);
  add(THREE, root, 'plinth-cap', softBox(THREE, cap, 0.1, cap, 0.022), M.stone, 0, h - 0.052);
  add(THREE, root, 'name-plate', softBox(THREE, 0.28, 0.13, 0.012, 0.004), M.plate, 0, 0.56, (w - 0.08) / 2 + 0.003);
  add(THREE, root, 'name-plate-text', new THREE.PlaneGeometry(0.26, 0.11), plateText(THREE, 'MORPHY', 'PARIS · 1858'), 0, 0.56, (w - 0.08) / 2 + 0.0095).castShadow = false;

  // Yastık: üstü bombeli, dürbünün altında hafif çökük
  const cw = 0.46;
  const cd = 0.36;
  const geo = new THREE.BoxGeometry(cw, 0.07, cd, 28, 6, 24);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) / cw) * 2;
    const v = (p.getZ(i) / cd) * 2;
    const puff = Math.max(0, 1 - u ** 4) * Math.max(0, 1 - v ** 4);
    p.setY(i, p.getY(i) * (0.28 + 0.92 * puff ** 0.5));
    p.setX(i, p.getX(i) * (1 - 0.05 * (1 - v * v)));
    p.setZ(i, p.getZ(i) * (1 - 0.06 * (1 - u * u)));
  }
  geo.computeVertexNormals();
  add(THREE, root, 'cushion', geo, M.velvet, 0, h + 0.038);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(THREE, root, `tassel-${x}-${z}`, new THREE.SphereGeometry(0.016, 16, 12), M.gold, x * (cw / 2 - 0.004), h + 0.03, z * (cd / 2 - 0.004));

  const glasses = buildOperaGlasses(THREE, M);
  // Kalın ön halka ve ince göz halkası yastığa birlikte değer
  glasses.position.set(0, h + 0.08 + (GLASS.front + GLASS.eye * 1.1) / 2 - 0.007, 0);
  glasses.rotation.x = -Math.asin((GLASS.front - GLASS.eye * 1.1) / (GLASS.len - 0.02));
  root.add(glasses);
  return root;
}
