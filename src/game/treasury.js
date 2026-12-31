// Hazine Odası: başarımlar katedralin kuzey nefinde kaide üstünde 3D kupa olur.
// Açılmamış kupa ham taştır; başarım açılınca kademesinin metaline döner.
// Ölçüler metre; +Y yukarı, kupanın ön yüzü +Z. Figürler y = 0'dan başlar, yaklaşık 0,4 m boyundadır.
import { add, buildHourglass, flatten, lathe, materials, softBox } from './relics.js';

const TAU = Math.PI * 2;
const PLINTH_H = 0.95;

/** Kapalı 2D yoldan kenarı pahlı levha; ortası z = 0. pts: [x, y] köşeler ya da hazır Shape */
function slab(THREE, pts, depth, bevel = 0.006, curve = 12) {
  const shape = Array.isArray(pts) ? new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))) : pts;
  return new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: curve }).translate(0, 0, bevel - depth / 2);
}
/** Köşeli profil noktalarından akıcı döner yüzey profili */
const soft = (THREE, pts, n = 40) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
const ball = (THREE, r) => new THREE.SphereGeometry(r, 24, 16);
const tube = (THREE, pts, r, seg = 48) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), seg, r, 12);
/** Düz yüzeyli taş: her yüzün kendi normali olur */
const facet = (geo) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
};
function starPts(n, R, r, cy) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const q = i % 2 ? r : R;
    return [Math.cos(a) * q, cy + Math.sin(a) * q];
  });
}

// Her figür (T, M, g): M.metal kademenin metali; diğerleri renkli ayrıntılar
const FIGURES = {
  'first-win': (T, M, g) => {
    add(T, g, 'blade', slab(T, [[0, 0], [0.026, 0.05], [0.03, 0.27], [-0.03, 0.27], [-0.026, 0.05]], 0.018, 0.007), M.steel);
    add(T, g, 'fuller', slab(T, [[0, 0.07], [0.007, 0.09], [0.007, 0.26], [-0.007, 0.26], [-0.007, 0.09]], 0.022, 0.002), M.metal);
    add(T, g, 'guard', tube(T, [[-0.1, 0.262, 0], [-0.05, 0.278, 0], [0, 0.28, 0], [0.05, 0.278, 0], [0.1, 0.262, 0]], 0.012), M.metal);
    for (const s of [1, -1]) add(T, g, `guard-tip${s}`, ball(T, 0.017), M.metal, s * 0.1, 0.262);
    add(T, g, 'grip', lathe(T, [[0, 0.285], [0.014, 0.285], [0.017, 0.33], [0.013, 0.375], [0, 0.375]], 24), M.leather);
    add(T, g, 'pommel', ball(T, 0.022), M.metal, 0, 0.392);
  },
  'mate-10': (T, M, g) => {
    add(T, g, 'body', lathe(T, [[0, 0], [0.085, 0], [0.09, 0.014], [0.082, 0.03], [0.062, 0.042], ...soft(T, [[0.06, 0.055], [0.038, 0.09], [0.028, 0.16], [0.03, 0.225]], 16), [0.05, 0.24], [0.05, 0.25], [0.034, 0.262], [0.038, 0.29], [0.062, 0.34], [0.05, 0.345], [0, 0.335]]), M.metal);
    for (let i = 0; i < 8; i++) add(T, g, `pearl-${i}`, ball(T, 0.0115), M.metal, Math.cos((i / 8) * TAU) * 0.058, 0.348, Math.sin((i / 8) * TAU) * 0.058);
    add(T, g, 'top', ball(T, 0.021), M.ruby, 0, 0.362);
  },
  'quick-mate': (T, M, g) => {
    add(T, g, 'bolt', slab(T, [[-0.035, 0], [0.09, 0.225], [0.022, 0.215], [0.075, 0.4], [-0.055, 0.4], [-0.09, 0.175], [-0.018, 0.185]], 0.05, 0.01), M.metal);
  },
  'en-passant': (T, M, g) => {
    const geo = lathe(T, soft(T, [[0.106, 0.012], [0.088, 0.09], [0.076, 0.17], [0.078, 0.24], [0.068, 0.3], [0.038, 0.34], [0, 0.35]], 48), 96);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const low = Math.max(0, 1 - p.getY(i) / 0.2);
      const w = Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 7);
      p.setX(i, p.getX(i) * (1 + 0.13 * low * w));
      p.setZ(i, p.getZ(i) * (1 + 0.13 * low * w));
      if (p.getY(i) < 0.03) p.setY(i, p.getY(i) * (1 - w));
    }
    geo.computeVertexNormals();
    add(T, g, 'sheet', geo, M.metal);
    for (const s of [1, -1]) {
      add(T, g, `eye${s}`, ball(T, 0.014).scale(0.8, 1.25, 0.5), M.dark, s * 0.027, 0.258, 0.07);
      add(T, g, `arm${s}`, ball(T, 0.026).scale(1.3, 0.8, 0.9), M.metal, s * 0.092, 0.185, 0.022);
    }
    add(T, g, 'mouth', ball(T, 0.011).scale(0.9, 1.3, 0.5), M.dark, 0, 0.215, 0.076);
  },
  underpromote: (T, M, g) => {
    add(T, g, 'foot', lathe(T, [[0, 0], [0.09, 0], [0.095, 0.014], [0.086, 0.03], [0.066, 0.042], [0.062, 0.056], [0, 0.056]]), M.metal);
    const s = new T.Shape();
    s.moveTo(-0.07, 0.05);
    s.bezierCurveTo(-0.115, 0.18, -0.085, 0.3, 0.0, 0.345); // ense
    s.lineTo(0.008, 0.385);
    s.lineTo(0.032, 0.345); // kulak
    s.bezierCurveTo(0.07, 0.325, 0.1, 0.27, 0.125, 0.225); // alın, burun
    s.bezierCurveTo(0.132, 0.2, 0.112, 0.182, 0.09, 0.188);
    s.bezierCurveTo(0.06, 0.205, 0.045, 0.212, 0.018, 0.2); // çene
    s.bezierCurveTo(0.03, 0.15, 0.07, 0.11, 0.065, 0.05);
    add(T, g, 'head', slab(T, s, 0.07, 0.016, 20), M.metal);
    for (const z of [1, -1]) add(T, g, `eye${z}`, ball(T, 0.0085), M.dark, 0.042, 0.282, z * 0.034);
    // Yele ense eğrisini izler
    const neck = new T.CubicBezierCurve(new T.Vector2(-0.07, 0.05), new T.Vector2(-0.115, 0.18), new T.Vector2(-0.085, 0.3), new T.Vector2(0, 0.345));
    for (let i = 0; i < 7; i++) {
      const v = neck.getPoint(0.3 + i * 0.108);
      add(T, g, `mane-${i}`, ball(T, 0.023), M.leather, v.x + 0.004, v.y - 0.003, 0);
    }
  },
  'queen-safe': (T, M, g) => {
    add(T, g, 'pillow', new T.SphereGeometry(0.13, 40, 20).scale(1, 0.36, 1), M.velvet, 0, 0.047);
    const n = 6;
    const band = [];
    for (let i = 0; i <= 96; i++) {
      const u = (i / 96) * n;
      band.push(0.075 + 0.105 * Math.abs(Math.cos(u * Math.PI)) ** 1.6);
    }
    // Taç: dilimli üst kenarı olan ince halka
    const geo = new T.CylinderGeometry(0.112, 0.094, 1, 96, 1, true);
    const inner = new T.CylinderGeometry(0.106, 0.088, 1, 96, 1, true).scale(-1, 1, 1);
    for (const q of [geo, inner]) {
      const p = q.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? 0.085 + band[i % 97] : 0.085);
      q.computeVertexNormals();
    }
    add(T, g, 'crown', geo, M.metalTwo);
    add(T, g, 'crown-inside', inner, M.metalTwo);
    for (const [y, r] of [[0.09, 0.096], [0.135, 0.101]]) add(T, g, `band-${y}`, new T.TorusGeometry(r, 0.0065, 12, 80).rotateX(Math.PI / 2), M.metal, 0, y);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.PI / 2;
      add(T, g, `tip-${i}`, ball(T, 0.0125), M.metal, Math.cos(a) * 0.111, 0.272, Math.sin(a) * 0.111);
      add(T, g, `gem-${i}`, ball(T, 0.0125), i % 2 ? M.sapphire : M.ruby, Math.cos(a) * 0.1, 0.112, Math.sin(a) * 0.1);
    }
  },
  'clock-win': (T, M, g) => g.add(buildHourglass(T, { ...M, gold: M.metal })),
  'online-win': (T, M, g) => {
    add(T, g, 'foot', lathe(T, [[0, 0], [0.08, 0], [0.084, 0.01], [0.074, 0.02], [0.025, 0.032], [0.012, 0.055], [0.012, 0.085], [0, 0.085]]), M.metal);
    const globe = new T.Group();
    add(T, globe, 'sea', new T.SphereGeometry(0.118, 56, 36), M.sapphire);
    for (let i = 0; i < 6; i++) add(T, globe, `meridian-${i}`, new T.TorusGeometry(0.1185, 0.0022, 8, 72).rotateY((i * Math.PI) / 6), M.metal);
    for (const t of [-50, -25, 0, 25, 50]) {
      const a = (t * Math.PI) / 180;
      add(T, globe, `parallel-${t}`, new T.TorusGeometry(0.1185 * Math.cos(a), 0.0022, 8, 72).rotateX(Math.PI / 2), M.metal, 0, 0.1185 * Math.sin(a));
    }
    for (const s of [1, -1]) add(T, globe, `pole${s}`, ball(T, 0.012), M.metal, 0, s * 0.137);
    globe.position.y = 0.225;
    globe.rotation.z = -0.41;
    g.add(globe);
    const arc = new T.TorusGeometry(0.143, 0.0075, 12, 80, Math.PI + 0.46).rotateZ(Math.PI / 2 - 0.41);
    add(T, g, 'arm', arc, M.metal, 0, 0.225);
  },
  'beat-malakar': (T, M, g) => {
    add(T, g, 'foot', lathe(T, [[0, 0], [0.095, 0], [0.1, 0.014], [0.09, 0.03], [0.05, 0.046], [0.045, 0.075], [0.07, 0.1], [0.066, 0.108], [0, 0.09]]), M.metal);
    add(T, g, 'orb', new T.SphereGeometry(0.115, 56, 36), M.orb, 0, 0.212);
    add(T, g, 'core', new T.IcosahedronGeometry(0.045, 1), M.glow, 0, 0.212);
    for (let i = 0; i < 4; i++) {
      const c = new T.Group();
      add(T, c, `claw-${i}`, tube(T, [[0.055, 0.095, 0], [0.105, 0.13, 0], [0.126, 0.19, 0], [0.112, 0.25, 0]], 0.0095, 28), M.metal);
      add(T, c, `claw-tip-${i}`, ball(T, 0.0125), M.metal, 0.112, 0.25);
      c.rotation.y = (i / 4) * TAU + Math.PI / 4;
      g.add(c);
    }
  },
  'all-bots': (T, M, g) => {
    const tower = (x, z, r, h, roof) => {
      add(T, g, `tower${x}${z}`, lathe(T, [[0, 0], [r * 1.12, 0], [r * 1.12, 0.012], [r, 0.022], [r, h - 0.02], [r * 1.2, h - 0.006], [r * 1.2, h + 0.008], [0, h + 0.008]], 32), M.metal, x, 0, z);
      if (roof) {
        add(T, g, `roof${x}${z}`, lathe(T, [[0, h + 0.004], [r * 1.25, h + 0.004], [r * 0.5, h + roof * 0.55], [0, h + roof]], 32), M.amethyst, x, 0, z);
      } else {
        for (let i = 0; i < 8; i++) {
          const m = add(T, g, `merlon${x}${z}${i}`, new T.BoxGeometry(r * 0.42, 0.024, r * 0.3), M.metal, x + Math.sin((i / 8) * TAU) * r * 1.03, h + 0.018, z + Math.cos((i / 8) * TAU) * r * 1.03);
          m.rotation.y = (i / 8) * TAU;
        }
      }
    };
    add(T, g, 'rock', lathe(T, [[0, -0.004], [0.155, -0.004], [0.15, 0.01], [0, 0.016]], 9), M.metal);
    for (const x of [1, -1]) for (const z of [1, -1]) tower(x * 0.092, z * 0.07, 0.03, 0.17, 0);
    for (const z of [1, -1]) add(T, g, `wall-z${z}`, new T.BoxGeometry(0.184, 0.115, 0.022), M.metal, 0, 0.058, z * 0.07);
    for (const x of [1, -1]) add(T, g, `wall-x${x}`, new T.BoxGeometry(0.022, 0.115, 0.14), M.metal, x * 0.092, 0.058, 0);
    tower(0, -0.005, 0.05, 0.255, 0.13);
    const gate = new T.Shape();
    gate.moveTo(-0.024, 0);
    gate.lineTo(0.024, 0);
    gate.lineTo(0.024, 0.045);
    gate.absarc(0, 0.045, 0.024, 0, Math.PI);
    add(T, g, 'gate', slab(T, gate, 0.012, 0.002), M.dark, 0, 0.012, 0.08);
    for (const x of [1, -1]) add(T, g, `window${x}`, ball(T, 0.0085).scale(0.8, 1.6, 0.5), M.glow, x * 0.018, 0.2, 0.041);
  },
  'story-all': (T, M, g) => {
    add(T, g, 'foot', lathe(T, [[0, 0], [0.075, 0], [0.08, 0.01], [0.07, 0.022], [0.022, 0.04], [0.016, 0.1], [0.026, 0.16], [0, 0.16]]), M.metal);
    const book = new T.Group();
    for (const s of [1, -1]) {
      const page = new T.Shape();
      page.moveTo(0, 0.004);
      page.bezierCurveTo(s * 0.04, 0.03, s * 0.11, 0.022, s * 0.145, 0.004);
      page.lineTo(s * 0.145, 0.03);
      page.bezierCurveTo(s * 0.11, 0.05, s * 0.04, 0.062, 0, 0.03);
      add(T, book, `pages${s}`, slab(T, page, 0.2, 0.003), M.ivory);
      add(T, book, `cover${s}`, slab(T, [[0, -0.008], [s * 0.155, -0.006], [s * 0.155, 0.004], [0, 0.004]], 0.216, 0.003), M.amethyst);
      for (const z of [1, -1]) add(T, book, `corner${s}${z}`, new T.BoxGeometry(0.03, 0.014, 0.03), M.metal, s * 0.144, -0.001, z * 0.096);
      const top = new T.CubicBezierCurve(new T.Vector2(s * 0.145, 0.03), new T.Vector2(s * 0.11, 0.05), new T.Vector2(s * 0.04, 0.062), new T.Vector2(0, 0.03));
      const row = [0.2, 0.35, 0.5, 0.65, 0.78].map((t) => top.getPoint(t));
      for (let i = 0; i < 5; i++) add(T, book, `line${s}${i}`, tube(T, row.map((v) => [v.x, v.y, -0.06 + i * 0.03]), 0.0018, 16), M.dark);
    }
    add(T, book, 'ribbon', new T.BoxGeometry(0.01, 0.0016, 0.25), M.ruby, 0, 0.0365, 0.02);
    book.position.set(0, 0.185, 0);
    book.rotation.x = 0.62;
    g.add(book);
    add(T, g, 'star', slab(T, starPts(4, 0.036, 0.011, 0), 0.016, 0.004), M.glow, 0, 0.335, -0.03);
  },
  'rating-1200': (T, M, g) => {
    const form = (k) => {
      const s = new T.Shape();
      s.moveTo(0, 0.2 - 0.2 * k);
      s.bezierCurveTo(0.09 * k, 0.2 - 0.13 * k, 0.135 * k, 0.2 - 0.03 * k, 0.13 * k, 0.2 + 0.165 * k);
      s.quadraticCurveTo(0.06 * k, 0.2 + 0.165 * k, 0, 0.2 + 0.2 * k);
      s.quadraticCurveTo(-0.06 * k, 0.2 + 0.165 * k, -0.13 * k, 0.2 + 0.165 * k);
      s.bezierCurveTo(-0.135 * k, 0.2 - 0.03 * k, -0.09 * k, 0.2 - 0.13 * k, 0, 0.2 - 0.2 * k);
      return s;
    };
    add(T, g, 'rim', slab(T, form(1), 0.034, 0.01, 24), M.metal);
    add(T, g, 'field', slab(T, form(0.84), 0.042, 0.004, 24), M.sapphire);
    add(T, g, 'pale', slab(T, [[-0.014, 0.05], [0.014, 0.05], [0.014, 0.35], [-0.014, 0.35]], 0.052, 0.004), M.metal);
    add(T, g, 'fess', slab(T, [[-0.1, 0.222], [0.1, 0.222], [0.1, 0.25], [-0.1, 0.25]], 0.052, 0.004), M.metal);
    add(T, g, 'boss', ball(T, 0.03).scale(1, 1, 0.6), M.metal, 0, 0.236, 0.026);
  },
  'rating-1600': (T, M, g) => {
    const geo = lathe(T, [[0, 0.004], [0.155, 0], [0.162, 0.008], [0.155, 0.016], [0.1, 0.02], ...soft(T, [[0.088, 0.035], [0.074, 0.12], [0.052, 0.22], [0.026, 0.33], [0.008, 0.4], [0, 0.405]], 40)], 64);
    const bend = (geom) => {
      const p = geom.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = Math.max(0, p.getY(i) - 0.12) / 0.285;
        p.setX(i, p.getX(i) + 0.085 * k * k);
        p.setY(i, p.getY(i) - 0.035 * k * k * k);
      }
      geom.computeVertexNormals();
      return geom;
    };
    add(T, g, 'hat', bend(geo), M.amethyst);
    add(T, g, 'band', lathe(T, [[0.088, 0.02], [0.103, 0.022], [0.0985, 0.056], [0.085, 0.056]], 64), M.metal);
    add(T, g, 'brim', new T.TorusGeometry(0.159, 0.006, 12, 72).rotateX(Math.PI / 2), M.metal, 0, 0.008);
    add(T, g, 'buckle', slab(T, [[-0.02, 0.018], [0.02, 0.018], [0.02, 0.06], [-0.02, 0.06]], 0.012, 0.003), M.glow, 0, 0, 0.101);
    for (const [x, y, z, r] of [[-0.03, 0.12, 0.07, 0.017], [0.035, 0.175, 0.053, 0.014], [0.012, 0.25, 0.049, 0.011]]) add(T, g, `star${y}`, slab(T, starPts(5, r, r * 0.42, 0), 0.008, 0.002), M.metal, x, y, z).rotation.x = -0.2;
    add(T, g, 'tip', ball(T, 0.014), M.metal, 0.088, 0.372);
  },
  'games-50': (T, M, g) => {
    add(T, g, 'stick', lathe(T, [[0, 0], [0.085, 0], [0.09, 0.012], [0.08, 0.024], [0.034, 0.034], [0.018, 0.05], [0.028, 0.068], [0.016, 0.086], [0.014, 0.12], [0.026, 0.138], [0.066, 0.146], [0.07, 0.156], [0.032, 0.154], [0.032, 0.175], [0, 0.175]]), M.metal);
    add(T, g, 'candle', lathe(T, [[0, 0.165], [0.026, 0.165], [0.026, 0.3], [0.021, 0.306], [0, 0.3]], 32), M.ivory);
    for (const [a, l] of [[0.5, 0.05], [2.4, 0.08], [4.2, 0.035]]) add(T, g, `drip${a}`, ball(T, 0.007).scale(1, l / 0.014, 1), M.ivory, Math.cos(a) * 0.0255, 0.3 - l / 2, Math.sin(a) * 0.0255);
    add(T, g, 'wick', new T.CylinderGeometry(0.002, 0.002, 0.024, 8), M.dark, 0, 0.312);
    add(T, g, 'flame', lathe(T, [[0, 0.315], [0.009, 0.322], [0.0135, 0.338], [0.009, 0.362], [0.003, 0.384], [0, 0.392]], 24), M.fire);
  },
  'puzzle-first': (T, M, g) => {
    const s = new T.Shape();
    const h = 0.105;
    const r = 0.034;
    const n = Math.asin(0.026 / r); // boynun açısı
    const w = Math.cos(n) * r;
    s.moveTo(-h, -h);
    s.lineTo(-w, -h);
    s.absarc(0, -h + 0.026, r, -Math.PI + n, -n, true); // altta girinti
    s.lineTo(h, -h);
    s.lineTo(h, -w);
    s.absarc(h + 0.026, 0, r, Math.PI * 1.5 - n, Math.PI * 0.5 + n, false); // sağda çıkıntı
    s.lineTo(h, h);
    s.lineTo(w, h);
    s.absarc(0, h + 0.026, r, -n, Math.PI + n, false); // üstte çıkıntı
    s.lineTo(-h, h);
    s.lineTo(-h, w);
    s.absarc(-h + 0.026, 0, r, Math.PI * 0.5 + n, -Math.PI * 0.5 - n, true); // solda girinti
    s.lineTo(-h, -h);
    const m = add(T, g, 'piece', slab(T, s, 0.05, 0.004, 20), M.metal, 0, 0.172);
    m.rotation.z = 0.2;
    add(T, g, 'foot', softBox(T, 0.16, 0.05, 0.09, 0.012), M.dark, 0, 0.025);
  },
  'puzzle-streak-7': (T, M, g) => {
    // Yedi alev: ortada büyük, çevresinde altı küçük
    const flame = (k) => lathe(T, soft(T, [[0, 0], [0.036, 0.018], [0.05, 0.055], [0.043, 0.105], [0.02, 0.17], [0.006, 0.22], [0, 0.235]], 30).map(([r, y]) => [r * k, y * k]), 32);
    add(T, g, 'bowl', lathe(T, [[0, 0], [0.06, 0], [0.065, 0.01], [0.03, 0.025], [0.028, 0.045], [0.1, 0.085], [0.13, 0.12], [0.126, 0.126], [0.09, 0.105], [0, 0.095]]), M.metal);
    add(T, g, 'flame-0', flame(1.2), M.fire, 0, 0.095);
    for (let i = 0; i < 6; i++) add(T, g, `flame-${i + 1}`, flame(0.62), M.ember, Math.cos((i / 6) * TAU) * 0.085, 0.1, Math.sin((i / 6) * TAU) * 0.085);
  },
  'duel-win': (T, M, g) => {
    const w = new T.Group();
    add(T, w, 'wand', lathe(T, [[0, 0], [0.015, 0.002], [0.018, 0.016], [0.013, 0.03], [0.015, 0.09], [0.0125, 0.1], [0.0085, 0.11], [0.0055, 0.33], [0, 0.332]], 24), M.leather);
    for (const [y, r] of [[0.03, 0.0145], [0.1, 0.0135], [0.31, 0.0075]]) add(T, w, `ring${y}`, new T.TorusGeometry(r, 0.004, 10, 32).rotateX(Math.PI / 2), M.metal, 0, y);
    add(T, w, 'star', slab(T, starPts(5, 0.058, 0.025, 0), 0.022, 0.006), M.metal, 0, 0.355);
    w.position.set(-0.085, 0.02, 0);
    w.rotation.z = -0.42;
    g.add(w);
    add(T, g, 'swirl', tube(T, Array.from({ length: 40 }, (_, i) => {
      const t = i / 39;
      const a = t * TAU * 2.4;
      const y = 0.05 + t * 0.25;
      return [-0.085 + (y - 0.02) * 0.447 + Math.cos(a) * 0.045 * (1 - t * 0.5), y, Math.sin(a) * 0.045 * (1 - t * 0.5)];
    }), 0.0045, 160), M.metalTwo);
    add(T, g, 'foot', lathe(T, [[0, 0], [0.045, 0], [0.048, 0.01], [0.03, 0.03], [0, 0.034]]), M.metal, -0.08);
  },
  'rush-10': (T, M, g) => {
    const link = (mat, y, turn) => {
      const pts = Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * TAU;
        return new T.Vector3(Math.cos(a) * 0.043, Math.sin(a) * 0.043 + Math.sign(Math.sin(a)) * 0.03 * Math.min(1, Math.abs(Math.sin(a)) * 4), 0);
      });
      const m = add(T, g, `link${y}`, new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 72, 0.0135, 14, true), mat, 0, y);
      m.rotation.y = turn;
    };
    link(M.metal, 0.105, 0.4);
    link(M.metalTwo, 0.215, 0.4 + Math.PI / 2);
    link(M.metal, 0.325, 0.4);
    add(T, g, 'foot', softBox(T, 0.17, 0.036, 0.12, 0.014), M.metal, 0, 0.018);
  },
  brilliant: (T, M, g) => {
    add(T, g, 'foot', lathe(T, [[0, 0], [0.075, 0], [0.08, 0.01], [0.07, 0.022], [0.026, 0.036], [0.016, 0.06], [0.026, 0.082], [0, 0.082]]), M.metal);
    const cut = facet(lathe(T, [[0, 0], [0.128, 0.145], [0.132, 0.152], [0.092, 0.2], [0, 0.2]], 10));
    add(T, g, 'gem', cut, M.diamond, 0, 0.098);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      const at = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      add(T, g, `prong-${i}`, tube(T, [at(0.018, 0.075), at(0.05, 0.13), at(0.1, 0.188), at(0.137, 0.236)], 0.0055, 24), M.metal);
      add(T, g, `prong-tip-${i}`, ball(T, 0.0105), M.metal, ...at(0.136, 0.243));
    }
  },
  'variant-win': (T, M, g) => {
    const arm = (o) => Array.from({ length: 60 }, (_, i) => {
      const t = i / 59;
      const a = o + t * TAU * 1.35;
      return [Math.cos(a) * (0.012 + 0.118 * t), 0.205 + Math.sin(a) * (0.012 + 0.118 * t), Math.sin(t * Math.PI) * 0.022];
    });
    for (let k = 0; k < 3; k++) {
      const pts = arm((k / 3) * TAU);
      add(T, g, `arm-${k}`, tube(T, pts, 0.0115, 140), k === 1 ? M.amethyst : M.metal);
      add(T, g, `arm-tip-${k}`, ball(T, 0.017), M.metal, ...pts[59]);
    }
    add(T, g, 'eye', ball(T, 0.028), M.metal, 0, 0.205);
    add(T, g, 'ring', new T.TorusGeometry(0.15, 0.0085, 12, 80), M.metal, 0, 0.205);
    add(T, g, 'foot', lathe(T, [[0, 0], [0.07, 0], [0.075, 0.012], [0.05, 0.03], [0.018, 0.058], [0, 0.058]]), M.metal);
  },
  'seal-run': (T, M, g) => {
    // Kırık mühür: iki yarım mum diski, altın çerçevede
    const zig = [[0.012, 0.13], [-0.016, 0.085], [0.018, 0.035], [-0.012, -0.02], [0.016, -0.075], [-0.006, -0.13]];
    for (const s of [1, -1]) {
      const rim = Array.from({ length: 49 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 48) * Math.PI;
        const r = 0.13 + 0.004 * Math.sin(i * 0.62 + s);
        return [s * Math.cos(a) * r, Math.sin(a) * r];
      }).slice(3, -3);
      const half = add(T, g, `half${s}`, slab(T, [...rim, ...zig], 0.034, 0.008), M.wax, s * 0.012, 0.2, 0);
      half.rotation.z = -s * 0.07;
      add(T, half, `groove${s}`, new T.TorusGeometry(0.092, 0.005, 10, 40, Math.PI * 0.8).rotateZ((s > 0 ? -0.4 : 0.6) * Math.PI), M.metal, 0, 0, 0.018);
    }
    add(T, g, 'rune', slab(T, [[-0.008, -0.055], [0.008, -0.055], [0.008, 0.055], [-0.008, 0.055]], 0.012, 0.003), M.metal, 0.05, 0.2, 0.02);
    for (const s of [1, -1]) add(T, g, `rune${s}`, slab(T, [[-0.006, -0.028], [0.006, -0.028], [0.006, 0.028], [-0.006, 0.028]], 0.012, 0.003), M.metal, -0.05, 0.2 + s * 0.018, 0.02).rotation.z = s * 0.75;
    for (const s of [1, -1]) add(T, g, `cradle${s}`, tube(T, [[s * 0.03, 0.03, 0], [s * 0.1, 0.05, 0], [s * 0.148, 0.11, 0], [s * 0.158, 0.19, 0]], 0.009), M.metal);
    add(T, g, 'foot', lathe(T, [[0, 0], [0.085, 0], [0.09, 0.012], [0.07, 0.028], [0.03, 0.045], [0, 0.066]]), M.metal);
  },
  'puzzle-50': (T, M, g) => {
    const sheet = new T.PlaneGeometry(0.19, 0.27, 1, 32);
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.02 * Math.sin((p.getY(i) / 0.27) * Math.PI * 1.6));
    sheet.computeVertexNormals();
    add(T, g, 'sheet', sheet, M.paper, 0, 0.205);
    for (const [y, z] of [[0.058, -0.012], [0.352, 0.012]]) {
      add(T, g, `roll${y}`, new T.CylinderGeometry(0.022, 0.022, 0.196, 28).rotateZ(Math.PI / 2), M.paper, 0, y, z);
      add(T, g, `rod${y}`, new T.CylinderGeometry(0.008, 0.008, 0.25, 18).rotateZ(Math.PI / 2), M.metal, 0, y, z);
      for (const s of [1, -1]) add(T, g, `knob${y}${s}`, ball(T, 0.017), M.metal, s * 0.128, y, z);
    }
    for (let i = 0; i < 4; i++) add(T, g, `line${i}`, new T.BoxGeometry(i === 3 ? 0.07 : 0.13, 0.006, 0.003), M.dark, i === 3 ? -0.03 : 0, 0.29 - i * 0.034, 0.02 * Math.sin(((0.085 - i * 0.034) / 0.27) * Math.PI * 1.6) + 0.002);
    add(T, g, 'seal', new T.CylinderGeometry(0.022, 0.024, 0.01, 24).rotateX(Math.PI / 2), M.wax, 0.05, 0.13, -0.011);
    for (const s of [1, -1]) add(T, g, `post${s}`, tube(T, [[s * 0.05, 0.0, -0.05], [s * 0.128, 0.03, -0.035], [s * 0.128, 0.058, -0.012]], 0.007, 20), M.metal);
    add(T, g, 'foot', softBox(T, 0.19, 0.024, 0.13, 0.01), M.metal, 0, 0.012, -0.01);
  }
};
export const TROPHY_IDS = Object.keys(FIGURES);

const METAL = { bronz: [0xb87340, 0.32], gumus: [0xd4d9df, 0.24], altin: [0xe6b34c, 0.22], efsane: [0xf0c050, 0.16] };

function palette(THREE, envMap) {
  // Bütün malzemeler aynı gölgelendirici türünü paylaşır (yansıma + iki yüz); her yeni tür açılışı saniyelerce uzatır
  const std = (o) => new THREE.MeshStandardMaterial({ envMap, envMapIntensity: o.metalness ? 1 : 0.35, ...o, side: THREE.DoubleSide });
  const base = materials(THREE);
  for (const [k, m] of Object.entries(base)) {
    m.envMap = envMap;
    m.side = THREE.DoubleSide;
    // Taş ve kumaş yalnızca katedralin kendi ışığını alır
    m.envMapIntensity = ['trim', 'gold', 'brass', 'glass', 'porcelain'].includes(k) ? 1 : 0;
  }
  base.plate.emissive.set(0x4a3208); // sağ sıra ışığa sırtını döner, yazı okunsun
  const metal = Object.fromEntries(Object.entries(METAL).map(([k, [color, roughness]]) => [k, std({ color, roughness, metalness: 1 })]));
  return {
    tiers: metal,
    parts: {
      ...base,
      metalTwo: std({ color: 0xd8a640, roughness: 0.28, metalness: 1 }),
      steel: std({ color: 0xc9d1da, roughness: 0.2, metalness: 1 }),
      leather: std({ color: 0x5a2d18, roughness: 0.6 }),
      dark: std({ color: 0x1b1712, roughness: 0.55 }),
      ruby: std({ color: 0xa30f22, roughness: 0.08 }),
      sapphire: std({ color: 0x16408f, roughness: 0.16 }),
      amethyst: std({ color: 0x5b2a9c, roughness: 0.24 }),
      diamond: std({ color: 0xcfeaff, roughness: 0.02, metalness: 0.35, envMapIntensity: 1.6 }),
      wax: std({ color: 0x9c1420, roughness: 0.34 }),
      paper: std({ color: 0xe8d8b0, roughness: 0.85 }),
      orb: std({ color: 0x7a35d8, roughness: 0.04, transparent: true, opacity: 0.55, depthWrite: false }),
      glow: std({ color: 0xc79bff, emissive: 0x9b4dff, emissiveIntensity: 1.6, roughness: 0.4 }),
      fire: std({ color: 0xffb040, emissive: 0xff8a1c, emissiveIntensity: 1.7, roughness: 0.5 }),
      ember: std({ color: 0xff7a2c, emissive: 0xf0480e, emissiveIntensity: 1.2, roughness: 0.5 })
    },
    raw: std({ color: 0x6b655d, roughness: 0.95, envMapIntensity: 0 }),
    rug: std({ color: 0x5a0f1c, roughness: 1, envMapIntensity: 0 })
  };
}

/** Kupa ve altındaki kademe halkası; won değilse tamamı ham taş */
function buildTrophy(THREE, pal, a, won) {
  const metal = pal.tiers[a.tier];
  const M = won ? { ...pal.parts, metal } : new Proxy({}, { get: () => pal.raw });
  const g = new THREE.Group();
  add(THREE, g, 'base', lathe(THREE, [[0, 0], [0.165, 0], [0.17, 0.008], [0.166, 0.03], [0.15, 0.036], [0, 0.036]]), won ? pal.parts.dark : pal.raw);
  add(THREE, g, 'base-ring', new THREE.TorusGeometry(0.1665, 0.0055, 12, 72).rotateX(Math.PI / 2), M.metal, 0, 0.02);
  const fig = new THREE.Group();
  FIGURES[a.id](THREE, M, fig);
  fig.position.y = 0.036;
  g.add(fig);
  return g;
}

/**
 * Yerleşim: efsaneler kapının önünde, yüksek kaidede; solda gümüşler, sağda bronz ve altınlar.
 * @returns id → [x, z, dönüş, kaide yüksekliği]
 */
export function treasuryLayout(list) {
  const of = (...t) => t.flatMap((k) => list.filter((a) => a.tier === k));
  const out = {};
  of('efsane').forEach((a, i, all) => (out[a.id] = [(i - (all.length - 1) / 2) * 1.15, -16.6, 0, PLINTH_H + 0.2]));
  for (const [side, row] of [[-1, of('gumus')], [1, of('bronz', 'altin')]]) {
    row.forEach((a, i) => (out[a.id] = [side * 2.65, -8.3 - i * 0.92, (-side * Math.PI) / 2, PLINTH_H]));
  }
  return out;
}
/** Gezinti sırası: sol sıra, efsaneler, sağ sıradan geri */
export function treasuryWalk(list) {
  const s = treasuryLayout(list);
  const side = (k) => list.map((a) => a.id).filter((id) => Math.sign(s[id][2]) === k);
  return [...side(1), ...side(0), ...side(-1).reverse()];
}

/** Bütün oda tek grupta; malzeme başına bir çizim. labels: id → levha yazısı */
export function buildTreasury(THREE, list, won, labels, envMap) {
  const pal = palette(THREE, envMap);
  const root = new THREE.Group();
  root.name = 'treasury';
  const spots = treasuryLayout(list);
  // Levha yazıları tek dokuda, alt alta
  const cv = document.createElement('canvas');
  const W = 512;
  const H = 80;
  cv.width = W;
  cv.height = H * list.length;
  const ctx = cv.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px Georgia, serif';
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const text = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 });
  list.forEach((a, i) => {
    const [x, z, ry, h] = spots[a.id];
    const s = new THREE.Group();
    const M = pal.parts;
    add(THREE, s, 'foot', softBox(THREE, 0.5, 0.1, 0.5, 0.02), M.stone, 0, 0.05);
    add(THREE, s, 'shaft', softBox(THREE, 0.38, h - 0.16, 0.38, 0.012), M.stone, 0, 0.09 + (h - 0.16) / 2);
    add(THREE, s, 'band', softBox(THREE, 0.4, 0.02, 0.4, 0.01), won[a.id] ? pal.tiers[a.tier] : pal.raw, 0, h - 0.1);
    add(THREE, s, 'cap', softBox(THREE, 0.48, 0.08, 0.48, 0.02), M.stone, 0, h - 0.04);
    add(THREE, s, 'plate', softBox(THREE, 0.34, 0.075, 0.012, 0.004), won[a.id] ? M.plate : pal.raw, 0, h - 0.22, 0.193);
    const label = new THREE.PlaneGeometry(0.33, (0.33 * H) / W);
    const uv = label.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / list.length);
    add(THREE, s, 'label', label, text, 0, h - 0.22, 0.2005);
    ctx.fillStyle = won[a.id] ? '#2a1c08' : '#d8d0c2';
    ctx.fillText(labels[a.id] || a.name, W / 2, H * (i + 0.5), W - 24);
    const t = buildTrophy(THREE, pal, a, won[a.id]);
    t.position.y = h;
    s.add(t);
    s.position.set(x, 0, z);
    s.rotation.y = ry;
    root.add(s);
  });
  add(THREE, root, 'rug', softBox(THREE, 1.7, 0.016, 8.6, 0.01), pal.rug, 0, 0.008, -11.6);
  for (const x of [1, -1]) add(THREE, root, `rug-edge${x}`, softBox(THREE, 0.07, 0.018, 8.5, 0.01), pal.parts.trim, x * 0.74, 0.0095, -11.6);
  // Sırasız geometriye düz sıra: köşeleri tek tek eşleştirmek odayı geç açardı
  root.traverse((o) => {
    if (o.isMesh && !o.geometry.index) o.geometry.setIndex(Array.from({ length: o.geometry.attributes.position.count }, (_, i) => i));
  });
  return flatten(THREE, root);
}
