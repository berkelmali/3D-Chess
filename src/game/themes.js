// Tematik skinler: taşlar için yüzeye işlenen desen (shader), tahta için elle çizilmiş kare dokuları.
// Taş modellerinde UV yok, bu yüzden desen modelin kendi koordinatlarından (yükseklik + çevre açısı) hesaplanır;
// taş hareket edip animasyon oynarken desen yüzeye yapışık kalır.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// TAŞ DESENLERİ
// ---------------------------------------------------------------------------
export const PATTERN_IDS = { none: 0, egypt: 1, viking: 2, japan: 3, maya: 4 };

const PATTERN_GLSL = /* glsl */ `
uniform int uPat;
uniform vec3 uPA;
uniform vec3 uPB;
uniform vec3 uPC;
uniform vec3 uPM;
uniform vec3 uPR;
uniform vec3 uPE;
uniform float uPS;
varying vec3 vObjPos;
float patMetal = -1.0;
float patRough = -1.0;
vec3 patEmis = vec3(0.0);
float ph21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float pnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph21(i), ph21(i + vec2(1.0, 0.0)), f.x), mix(ph21(i + vec2(0.0, 1.0)), ph21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float pfbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * pnoise(p); p *= 2.03; a *= 0.5; } return s; }
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a; vec2 ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
`;

const PATTERN_APPLY = /* glsl */ `
if (uPat > 0) {
  vec3 pp = vObjPos;
  float ang = atan(pp.z, pp.x) / 6.2831853 + 0.5;
  float yy = pp.y;
  float n = pfbm(vec2(ang * 24.0, yy * 14.0));
  vec3 w = vec3(1.0, 0.0, 0.0); // A, B, C ağırlıkları
  vec3 emis = vec3(0.0);
  if (uPat == 1) {
    // MISIR: firavun başlığı gibi yatay altın-lacivert şeritler, tabanda boncuklu yaka
    float bands = yy * uPS;
    float bf = fract(bands);
    float bi = floor(bands);
    if (mod(bi, 2.0) < 1.0) w = vec3(0.0, 1.0, 0.0);
    float edge = min(bf, 1.0 - bf);
    if (edge < 0.08) w = vec3(0.0, 0.0, 1.0);
    if (yy < 0.17) {
      float cell = floor(ang * 60.0);
      float row = floor(yy / 0.055);
      float m = mod(cell + row, 3.0);
      w = m < 1.0 ? vec3(0.0, 0.0, 1.0) : (m < 2.0 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0));
      float cy = fract(yy / 0.055);
      if (cy < 0.12) w = vec3(0.0, 0.0, 1.0);
    }
  } else if (uPat == 2) {
    // VİKİNG: aşınmış taş, ortada parlayan rün kuşağı
    w = vec3(1.0 - smoothstep(0.35, 0.75, n), smoothstep(0.35, 0.75, n), 0.0);
    float lo = 0.30; float hi = 0.62;
    if (yy > lo - 0.03 && yy < hi + 0.03) {
      if (abs(yy - lo + 0.015) < 0.012 || abs(yy - hi - 0.015) < 0.012) w = vec3(0.0, 0.0, 1.0);
    }
    if (yy > lo && yy < hi) {
      vec2 g = vec2(ang * 14.0, (yy - lo) / (hi - lo));
      vec2 cid = vec2(floor(g.x), 0.0);
      vec2 q = vec2(fract(g.x), g.y);
      float h = ph21(cid + 3.7);
      float d = segD(q, vec2(0.5, 0.12), vec2(0.5, 0.88));
      if (h < 0.25) { d = min(d, segD(q, vec2(0.5, 0.35), vec2(0.82, 0.15))); d = min(d, segD(q, vec2(0.5, 0.55), vec2(0.82, 0.35))); }
      else if (h < 0.5) { d = min(d, segD(q, vec2(0.5, 0.5), vec2(0.18, 0.18))); d = min(d, segD(q, vec2(0.5, 0.5), vec2(0.82, 0.18))); }
      else if (h < 0.75) { d = min(d, segD(q, vec2(0.5, 0.12), vec2(0.8, 0.32))); d = min(d, segD(q, vec2(0.8, 0.32), vec2(0.5, 0.52))); d = min(d, segD(q, vec2(0.5, 0.52), vec2(0.8, 0.88))); }
      else { d = segD(q, vec2(0.2, 0.15), vec2(0.8, 0.85)); d = min(d, segD(q, vec2(0.8, 0.15), vec2(0.2, 0.85))); }
      float rune = 1.0 - smoothstep(0.045, 0.075, d);
      w = mix(w, vec3(0.0, 0.0, 1.0), rune);
      emis = uPE * rune;
    }
  } else if (uPat == 3) {
    // JAPON: parlak lake, alt kısımda altın seigaiha dalgaları, üstte altın varak pulları
    w = vec3(1.0, 0.0, 0.0);
    float waveTop = 0.42;
    if (yy < waveTop) {
      vec2 g = vec2(ang * 10.0, yy * 7.5);
      float row = floor(g.y);
      vec2 cc = vec2(g.x + (mod(row, 2.0) < 1.0 ? 0.0 : 0.5), g.y);
      vec2 q = fract(cc) - vec2(0.5, 0.0);
      float r = length(q);
      float ring = fract(r * 3.0);
      float line = 1.0 - smoothstep(0.14, 0.24, abs(ring - 0.5));
      w = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), line * step(r, 0.98));
      if (abs(yy - waveTop) < 0.012) w = vec3(0.0, 1.0, 0.0);
    } else {
      vec2 g = vec2(ang * 40.0, yy * 26.0);
      float f = ph21(floor(g));
      vec2 q = fract(g) - 0.5;
      if (f > 0.9 && max(abs(q.x), abs(q.y)) < 0.3) w = vec3(0.0, 0.0, 1.0);
    }
    if (yy < 0.05) w = vec3(0.0, 1.0, 0.0);
  } else if (uPat == 4) {
    // MAYA: damarlı yeşim, altın basamaklı meander kuşağı
    float v = abs(sin(pfbm(vec2(ang * 10.0, yy * 7.0)) * 14.0));
    w = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0), 1.0 - smoothstep(0.02, 0.12, v));
    float lo = 0.10; float hi = 0.25;
    if (yy > lo && yy < hi) {
      vec2 q = vec2(fract(ang * 26.0), (yy - lo) / (hi - lo));
      float d = 1.0;
      d = min(d, segD(q, vec2(0.0, 0.08), vec2(1.0, 0.08)));
      d = min(d, segD(q, vec2(0.0, 0.92), vec2(1.0, 0.92)));
      d = min(d, segD(q, vec2(0.2, 0.08), vec2(0.2, 0.72)));
      d = min(d, segD(q, vec2(0.2, 0.72), vec2(0.8, 0.72)));
      d = min(d, segD(q, vec2(0.8, 0.72), vec2(0.8, 0.32)));
      d = min(d, segD(q, vec2(0.8, 0.32), vec2(0.45, 0.32)));
      float fret = 1.0 - smoothstep(0.06, 0.1, d);
      w = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), fret);
    }
    if (abs(yy - 0.55) < 0.015) w = vec3(0.0, 0.0, 1.0);
  }
  float shade = 0.86 + 0.28 * n;
  diffuseColor.rgb = (uPA * w.x * shade + uPB * w.y * (0.9 + 0.2 * n) + uPC * w.z);
  patMetal = dot(w, uPM);
  patRough = dot(w, uPR);
  patEmis = emis;
}
`;

/** Bir taş malzemesine desen desteği ekler (bir kez, malzeme oluşturulunca). */
export function installPiecePattern(mat) {
  const u = {
    uPat: { value: 0 },
    uPA: { value: new THREE.Color(1, 1, 1) },
    uPB: { value: new THREE.Color(1, 1, 1) },
    uPC: { value: new THREE.Color(1, 1, 1) },
    uPM: { value: new THREE.Vector3(0, 0, 1) },
    uPR: { value: new THREE.Vector3(0.4, 0.4, 0.25) },
    uPE: { value: new THREE.Color(0, 0, 0) },
    uPS: { value: 10 }
  };
  mat.userData.patternUniforms = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PATTERN_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PATTERN_APPLY)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (patRough >= 0.0) roughnessFactor = patRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (patMetal >= 0.0) metalnessFactor = patMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += patEmis;');
  };
  mat.customProgramCacheKey = () => 'wc-piece-pattern-v1';
  mat.needsUpdate = true;
}

/** pattern: { type, a, b, c, metal:[a,b,c], rough:[a,b,c], glow, scale } ya da undefined (desensiz) */
export function setPiecePattern(mat, pattern) {
  const u = mat?.userData?.patternUniforms;
  if (!u) return;
  if (!pattern) {
    u.uPat.value = 0;
    return;
  }
  u.uPat.value = PATTERN_IDS[pattern.type] || 0;
  u.uPA.value.set(pattern.a);
  u.uPB.value.set(pattern.b);
  u.uPC.value.set(pattern.c);
  const m = pattern.metal || [0, 0, 1];
  const r = pattern.rough || [0.4, 0.4, 0.25];
  u.uPM.value.set(m[0], m[1], m[2]);
  u.uPR.value.set(r[0], r[1], r[2]);
  u.uPE.value.set(pattern.glow || '#000000');
  u.uPS.value = pattern.scale || 10;
}

// ---------------------------------------------------------------------------
// TAHTA DOKULARI (canvas ile çizilir, internet ya da dosya gerekmez)
// ---------------------------------------------------------------------------
const TILE = 512;

function rngFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function layer(w = TILE, h = TILE) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') };
}

function speckle(g, rnd, count, colors, rMin, rMax, alpha, w = TILE, h = TILE) {
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const r = rMin + rnd() * (rMax - rMin);
    g.beginPath();
    g.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function blotches(g, rnd, count, colors, rMin, rMax, alpha, w = TILE, h = TILE) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = rMin + rnd() * (rMax - rMin);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = colors[Math.floor(rnd() * colors.length)];
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = alpha;
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
}

/** Oyulmuş çizgi: renk katmanında koyu iz + açık kenar, yükseklik katmanında çukur */
function carve(L, draw, { dark, light, width, glow }) {
  const { col, hgt, emi } = L;
  col.g.save();
  col.g.lineCap = 'round';
  col.g.lineJoin = 'round';
  col.g.translate(2.5, 2.5);
  col.g.strokeStyle = light;
  col.g.lineWidth = width;
  draw(col.g);
  col.g.stroke();
  col.g.restore();
  col.g.save();
  col.g.lineCap = 'round';
  col.g.lineJoin = 'round';
  col.g.strokeStyle = dark;
  col.g.lineWidth = width;
  draw(col.g);
  col.g.stroke();
  col.g.restore();
  hgt.g.save();
  hgt.g.lineCap = 'round';
  hgt.g.lineJoin = 'round';
  hgt.g.strokeStyle = '#000';
  hgt.g.lineWidth = width;
  draw(hgt.g);
  hgt.g.stroke();
  hgt.g.restore();
  if (glow && emi) {
    emi.g.save();
    emi.g.lineCap = 'round';
    emi.g.lineJoin = 'round';
    emi.g.shadowColor = glow;
    emi.g.shadowBlur = 18;
    emi.g.strokeStyle = glow;
    emi.g.lineWidth = width * 0.8;
    draw(emi.g);
    emi.g.stroke();
    emi.g.restore();
  }
}

/** Metal (altın) kakma: renk + metallik katmanına dolu şekil */
function inlay(L, draw, color, { fill = true, width = 6 } = {}) {
  for (const [ctx, c] of [
    [L.col.g, color],
    [L.met.g, '#fff']
  ]) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    ctx.lineWidth = width;
    draw(ctx);
    if (fill) ctx.fill();
    else ctx.stroke();
    ctx.restore();
  }
}

// --- Mısır hiyeroglifleri (100 birimlik kutu, merkez 50,50) ---
const GLYPHS_EGYPT = [
  // Ankh
  (g) => {
    g.beginPath();
    g.ellipse(50, 28, 13, 17, 0, 0, Math.PI * 2);
    g.moveTo(50, 45);
    g.lineTo(50, 88);
    g.moveTo(28, 52);
    g.lineTo(72, 52);
  },
  // Horus'un gözü
  (g) => {
    g.beginPath();
    g.moveTo(18, 45);
    g.quadraticCurveTo(50, 22, 82, 45);
    g.quadraticCurveTo(50, 62, 18, 45);
    g.moveTo(56, 45);
    g.arc(50, 45, 6, 0, Math.PI * 2);
    g.moveTo(20, 32);
    g.quadraticCurveTo(50, 12, 84, 34);
    g.moveTo(44, 57);
    g.lineTo(40, 82);
    g.moveTo(58, 56);
    g.quadraticCurveTo(66, 74, 80, 70);
    g.quadraticCurveTo(84, 62, 76, 62);
  },
  // Bok böceği (skarabe)
  (g) => {
    g.beginPath();
    g.ellipse(50, 56, 17, 24, 0, 0, Math.PI * 2);
    g.moveTo(50, 32);
    g.lineTo(50, 80);
    g.moveTo(40, 30);
    g.quadraticCurveTo(50, 14, 60, 30);
    g.moveTo(34, 46);
    g.lineTo(18, 38);
    g.moveTo(66, 46);
    g.lineTo(82, 38);
    g.moveTo(34, 66);
    g.lineTo(18, 76);
    g.moveTo(66, 66);
    g.lineTo(82, 76);
    g.moveTo(32, 18);
    g.arc(50, 18, 10, Math.PI, 0);
  },
  // Djed sütunu
  (g) => {
    g.beginPath();
    g.moveTo(40, 88);
    g.lineTo(40, 30);
    g.moveTo(60, 88);
    g.lineTo(60, 30);
    for (const y of [16, 24, 32]) {
      g.moveTo(30, y);
      g.lineTo(70, y);
    }
    g.moveTo(34, 88);
    g.lineTo(66, 88);
  },
  // Su (zikzak)
  (g) => {
    g.beginPath();
    for (const y of [36, 52, 68]) {
      g.moveTo(16, y);
      for (let i = 0; i < 8; i++) g.lineTo(16 + (i + 1) * 8.5, y + (i % 2 === 0 ? -7 : 0));
    }
  },
  // Sazlık tüyü (Maat)
  (g) => {
    g.beginPath();
    g.moveTo(50, 88);
    g.lineTo(50, 18);
    g.moveTo(50, 18);
    g.quadraticCurveTo(70, 26, 62, 58);
    g.quadraticCurveTo(56, 74, 50, 80);
    for (const y of [32, 44, 56]) {
      g.moveTo(50, y);
      g.lineTo(62, y - 4);
    }
  },
  // Kuş (ibis, sade)
  (g) => {
    g.beginPath();
    g.moveTo(26, 40);
    g.quadraticCurveTo(22, 30, 32, 26);
    g.quadraticCurveTo(14, 46, 12, 54);
    g.moveTo(32, 26);
    g.quadraticCurveTo(46, 34, 66, 40);
    g.quadraticCurveTo(84, 48, 86, 60);
    g.quadraticCurveTo(60, 66, 40, 58);
    g.quadraticCurveTo(30, 52, 32, 26);
    g.moveTo(48, 62);
    g.lineTo(44, 88);
    g.moveTo(58, 62);
    g.lineTo(60, 88);
  },
  // Güneş diski ve kanatlar
  (g) => {
    g.beginPath();
    g.arc(50, 46, 13, 0, Math.PI * 2);
    g.moveTo(37, 50);
    g.quadraticCurveTo(22, 46, 10, 56);
    g.moveTo(37, 56);
    g.quadraticCurveTo(24, 56, 14, 64);
    g.moveTo(63, 50);
    g.quadraticCurveTo(78, 46, 90, 56);
    g.moveTo(63, 56);
    g.quadraticCurveTo(76, 56, 86, 64);
  }
];

// Elder Futhark rünleri (0..1 kutu)
const RUNES = [
  [[0.35, 0.1, 0.35, 0.9], [0.35, 0.45, 0.72, 0.18], [0.35, 0.68, 0.72, 0.42]],
  [[0.3, 0.9, 0.3, 0.1], [0.3, 0.1, 0.72, 0.35], [0.72, 0.35, 0.72, 0.9]],
  [[0.35, 0.1, 0.35, 0.9], [0.35, 0.3, 0.68, 0.5], [0.68, 0.5, 0.35, 0.7]],
  [[0.35, 0.1, 0.35, 0.9], [0.35, 0.1, 0.68, 0.32], [0.35, 0.32, 0.68, 0.54]],
  [[0.35, 0.1, 0.35, 0.9], [0.35, 0.1, 0.68, 0.3], [0.68, 0.3, 0.35, 0.5], [0.35, 0.5, 0.7, 0.9]],
  [[0.22, 0.15, 0.78, 0.85], [0.78, 0.15, 0.22, 0.85]],
  [[0.5, 0.1, 0.5, 0.9], [0.5, 0.5, 0.2, 0.15], [0.5, 0.5, 0.8, 0.15]],
  [[0.5, 0.1, 0.5, 0.9], [0.5, 0.1, 0.24, 0.36], [0.5, 0.1, 0.76, 0.36]],
  [[0.5, 0.1, 0.8, 0.45], [0.8, 0.45, 0.5, 0.78], [0.5, 0.78, 0.2, 0.45], [0.2, 0.45, 0.5, 0.1], [0.36, 0.62, 0.2, 0.92], [0.64, 0.62, 0.8, 0.92]]
];

function runePath(idx, x, y, s) {
  const segs = RUNES[idx % RUNES.length];
  return (g) => {
    g.beginPath();
    for (const [a, b, c, d] of segs) {
      g.moveTo(x + a * s, y + b * s);
      g.lineTo(x + c * s, y + d * s);
    }
  };
}

function starPath(cx, cy, R, r) {
  return (g) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? R : r;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  };
}

function sakuraPath(cx, cy, R) {
  return (g) => {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const px = cx + Math.cos(a) * R * 0.55;
      const py = cy + Math.sin(a) * R * 0.55;
      g.moveTo(cx, cy);
      g.ellipse(px, py, R * 0.42, R * 0.3, a, 0, Math.PI * 2);
    }
  };
}

function seigaiha(L, x0, y0, w, h, r, color, rnd) {
  // üst üste binen yarım daire dalgalar
  const g = L.col.g;
  const m = L.met.g;
  const rows = Math.ceil(h / (r * 0.5)) + 1;
  for (let row = rows; row >= 0; row--) {
    const y = y0 + row * r * 0.5;
    const off = row % 2 === 0 ? 0 : r;
    for (let x = x0 - r + off; x < x0 + w + r; x += r * 2) {
      for (const ctx of [g, m]) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, w, h);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = ctx === g ? L.bg : '#000';
        ctx.fill();
        for (let k = 1; k <= 3; k++) {
          ctx.beginPath();
          ctx.arc(x, y, (r * k) / 3.4, Math.PI, 0);
          ctx.strokeStyle = ctx === g ? color : '#fff';
          ctx.lineWidth = 3;
          ctx.globalAlpha = ctx === g ? 0.85 + rnd() * 0.15 : 1;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
}

function meander(ctx, x0, y0, w, h, cells) {
  const cw = w / cells;
  ctx.beginPath();
  for (let i = 0; i < cells; i++) {
    const x = x0 + i * cw;
    ctx.moveTo(x + cw * 0.2, y0 + h * 0.92);
    ctx.lineTo(x + cw * 0.2, y0 + h * 0.15);
    ctx.lineTo(x + cw * 0.8, y0 + h * 0.15);
    ctx.lineTo(x + cw * 0.8, y0 + h * 0.62);
    ctx.lineTo(x + cw * 0.45, y0 + h * 0.62);
    ctx.lineTo(x + cw * 0.45, y0 + h * 0.4);
  }
  ctx.moveTo(x0, y0 + h * 0.92);
  ctx.lineTo(x0 + w, y0 + h * 0.92);
}

function newLayers(bg, w = TILE, h = TILE) {
  const L = { col: layer(w, h), hgt: layer(w, h), met: layer(w, h), emi: layer(w, h), bg };
  L.col.g.fillStyle = bg;
  L.col.g.fillRect(0, 0, w, h);
  L.hgt.g.fillStyle = '#9a9a9a';
  L.hgt.g.fillRect(0, 0, w, h);
  L.met.g.fillStyle = '#000';
  L.met.g.fillRect(0, 0, w, h);
  L.emi.g.fillStyle = '#000';
  L.emi.g.fillRect(0, 0, w, h);
  L.hasMetal = false;
  L.hasGlow = false;
  return L;
}

function insetFrame(L, inset, dark, light, width) {
  carve(
    L,
    (g) => {
      g.beginPath();
      g.rect(inset, inset, TILE - inset * 2, TILE - inset * 2);
    },
    { dark, light, width }
  );
}

const TILE_PAINTERS = {
  egypt: {
    light(L, v, rnd) {
      // kumtaşı + oyulmuş hiyeroglif
      blotches(L.col.g, rnd, 26, ['#e7cfa3', '#c9a36b', '#d8b680'], 60, 180, 0.35);
      for (let i = 0; i < 7; i++) {
        L.col.g.globalAlpha = 0.12;
        L.col.g.fillStyle = rnd() > 0.5 ? '#b48a52' : '#f0dcb4';
        L.col.g.fillRect(0, rnd() * TILE, TILE, 3 + rnd() * 10);
      }
      L.col.g.globalAlpha = 1;
      speckle(L.col.g, rnd, 2200, ['#8d6a3c', '#f6e6c4', '#a37f4b'], 0.6, 2.2, 0.55);
      insetFrame(L, 26, 'rgba(110,78,38,0.75)', 'rgba(255,240,205,0.55)', 5);
      const glyph = GLYPHS_EGYPT[v % GLYPHS_EGYPT.length];
      carve(
        L,
        (g) => {
          g.save();
          g.translate(TILE * 0.18, TILE * 0.18);
          g.scale(TILE * 0.0064, TILE * 0.0064);
          glyph(g);
          g.restore();
        },
        { dark: 'rgba(98,66,30,0.85)', light: 'rgba(255,240,210,0.6)', width: 11 }
      );
      // hiyeroglifte kalmış eski boya izleri
      L.col.g.save();
      L.col.g.globalAlpha = 0.28;
      L.col.g.strokeStyle = v % 2 ? '#1f5fa8' : '#b23a1e';
      L.col.g.lineWidth = 6;
      L.col.g.translate(TILE * 0.18, TILE * 0.18);
      L.col.g.scale(TILE * 0.0064, TILE * 0.0064);
      glyph(L.col.g);
      L.col.g.stroke();
      L.col.g.restore();
    },
    dark(L, v, rnd) {
      // lacivert taşı (lapis lazuli) + mezar tavanı yıldızları
      blotches(L.col.g, rnd, 40, ['#0f2466', '#2a4fb5', '#1a3488', '#3c63c8'], 40, 160, 0.55);
      for (let i = 0; i < 5; i++) {
        L.col.g.save();
        L.col.g.globalAlpha = 0.18;
        L.col.g.strokeStyle = '#d9e2f2';
        L.col.g.lineWidth = 1 + rnd() * 2;
        L.col.g.beginPath();
        let x = rnd() * TILE;
        let y = 0;
        L.col.g.moveTo(x, y);
        while (y < TILE) {
          x += (rnd() - 0.5) * 60;
          y += 20 + rnd() * 40;
          L.col.g.lineTo(x, y);
        }
        L.col.g.stroke();
        L.col.g.restore();
      }
      L.hasMetal = true;
      for (let i = 0; i < 140; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const r = 0.8 + rnd() * 2.4;
        inlay(
          L,
          (g) => {
            g.beginPath();
            g.arc(x, y, r, 0, Math.PI * 2);
          },
          '#e8c35a'
        );
      }
      const stars = v % 3 === 0 ? [[0.5, 0.5, 0.2]] : [[0.3, 0.32, 0.12], [0.7, 0.68, 0.12]];
      if (v % 4 === 1) stars.push([0.72, 0.28, 0.08]);
      for (const [sx, sy, sr] of stars) inlay(L, starPath(TILE * sx, TILE * sy, TILE * sr, TILE * sr * 0.42), '#f1cf63');
      inlay(
        L,
        (g) => {
          g.beginPath();
          g.rect(14, 14, TILE - 28, TILE - 28);
        },
        '#d9ae44',
        { fill: false, width: 7 }
      );
    }
  },
  viking: {
    light(L, v, rnd) {
      // açık granit + liken
      speckle(L.col.g, rnd, 5200, ['#3b3a38', '#e9e6df', '#8c8780', '#f7f4ee', '#5d5a55'], 0.6, 2.4, 0.6);
      blotches(L.col.g, rnd, 8, ['#a3b06a', '#c7c27a', '#8c9a5c'], 18, 60, 0.35);
      insetFrame(L, 22, 'rgba(60,58,55,0.6)', 'rgba(255,255,255,0.4)', 4);
      if (v % 3 === 0) {
        carve(L, runePath(v, TILE * 0.3, TILE * 0.25, TILE * 0.45), { dark: 'rgba(50,50,48,0.7)', light: 'rgba(255,255,255,0.35)', width: 10 });
      }
    },
    dark(L, v, rnd) {
      // kayağan taşı + parlayan oyma rün
      for (let i = 0; i < 30; i++) {
        L.col.g.globalAlpha = 0.14;
        L.col.g.fillStyle = rnd() > 0.5 ? '#1b1f24' : '#4a525b';
        const y = rnd() * TILE;
        L.col.g.fillRect(0, y, TILE, 2 + rnd() * 16);
      }
      L.col.g.globalAlpha = 1;
      speckle(L.col.g, rnd, 1800, ['#15181c', '#59626c', '#7d8790'], 0.6, 1.8, 0.45);
      insetFrame(L, 22, 'rgba(10,12,14,0.8)', 'rgba(150,165,180,0.3)', 4);
      L.hasGlow = true;
      carve(L, runePath(v, TILE * 0.28, TILE * 0.22, TILE * 0.5), {
        dark: 'rgba(8,10,12,0.95)',
        light: 'rgba(160,190,210,0.35)',
        width: 13,
        glow: '#6fd8ff'
      });
    }
  },
  japan: {
    light(L, v, rnd) {
      // hinoki ağacı damarı + altın varak
      const g = L.col.g;
      for (let i = 0; i < 70; i++) {
        const y0 = rnd() * TILE;
        g.save();
        g.globalAlpha = 0.1 + rnd() * 0.14;
        g.strokeStyle = rnd() > 0.4 ? '#a8763f' : '#f6e0b4';
        g.lineWidth = 1 + rnd() * 4;
        g.beginPath();
        const amp = 4 + rnd() * 14;
        const fq = 0.006 + rnd() * 0.01;
        const ph = rnd() * 6;
        for (let x = 0; x <= TILE; x += 8) {
          const y = y0 + Math.sin(x * fq + ph) * amp;
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();
      }
      L.hasMetal = true;
      const n = v % 2 === 0 ? 26 : 12;
      for (let i = 0; i < n; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE;
        const s = 3 + rnd() * 8;
        const a = rnd() * Math.PI;
        inlay(
          L,
          (g2) => {
            g2.beginPath();
            g2.save();
            g2.translate(x, y);
            g2.rotate(a);
            g2.rect(-s / 2, -s / 2, s, s);
            g2.restore();
          },
          '#e6c165'
        );
      }
      insetFrame(L, 10, 'rgba(120,80,40,0.35)', 'rgba(255,245,220,0.3)', 3);
    },
    dark(L, v, rnd) {
      // siyah lake + altın maki-e
      blotches(L.col.g, rnd, 10, ['#2a1416', '#0a0607'], 80, 220, 0.6);
      L.hasMetal = true;
      const corner = v % 4;
      const wx = corner % 2 === 0 ? 0 : TILE * 0.45;
      const wy = corner < 2 ? TILE * 0.55 : TILE * 0.55;
      seigaiha(L, wx, wy, TILE * 0.55, TILE * 0.45, 42, '#d8b25a', rnd);
      if (v % 2 === 0) {
        inlay(L, sakuraPath(TILE * (corner % 2 === 0 ? 0.7 : 0.28), TILE * 0.28, 52), '#e9c46a');
        inlay(
          L,
          (g) => {
            g.beginPath();
            g.arc(TILE * (corner % 2 === 0 ? 0.7 : 0.28), TILE * 0.28, 9, 0, Math.PI * 2);
          },
          '#b5121b'
        );
      } else {
        inlay(L, sakuraPath(TILE * 0.3, TILE * 0.3, 30), '#e9c46a');
        inlay(L, sakuraPath(TILE * 0.62, TILE * 0.18, 22), '#e9c46a');
      }
      for (let i = 0; i < 60; i++) {
        const x = rnd() * TILE;
        const y = rnd() * TILE * 0.55;
        inlay(
          L,
          (g) => {
            g.beginPath();
            g.arc(x, y, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
          },
          '#f0d27a'
        );
      }
      inlay(
        L,
        (g) => {
          g.beginPath();
          g.rect(8, 8, TILE - 16, TILE - 16);
        },
        '#9a1c1c',
        { fill: false, width: 6 }
      );
    }
  },
  maya: {
    light(L, v, rnd) {
      // kireçtaşı + basamaklı meander kabartması
      blotches(L.col.g, rnd, 20, ['#ddd3b4', '#b9ad8b', '#e9e1c8'], 50, 160, 0.4);
      speckle(L.col.g, rnd, 900, ['#6f6650', '#8e846a'], 1, 4, 0.45);
      const g = L.col.g;
      const drawM = (ctx) => {
        meander(ctx, TILE * 0.08, TILE * 0.06, TILE * 0.84, TILE * 0.16, 5);
        meander(ctx, TILE * 0.08, TILE * 0.78, TILE * 0.84, TILE * 0.16, 5);
      };
      carve(L, drawM, { dark: 'rgba(90,80,58,0.8)', light: 'rgba(255,250,230,0.55)', width: 9 });
      if (v % 2 === 1) {
        carve(
          L,
          (ctx) => {
            ctx.beginPath();
            ctx.arc(TILE / 2, TILE / 2, TILE * 0.14, 0, Math.PI * 2);
            ctx.moveTo(TILE / 2 + TILE * 0.06, TILE / 2);
            ctx.arc(TILE / 2, TILE / 2, TILE * 0.06, 0, Math.PI * 2);
          },
          { dark: 'rgba(90,80,58,0.8)', light: 'rgba(255,250,230,0.55)', width: 8 }
        );
      }
      g.globalAlpha = 1;
    },
    dark(L, v, rnd) {
      // damarlı yeşim + altın kakma
      blotches(L.col.g, rnd, 34, ['#1f6b4a', '#3f9a6e', '#0f4a33', '#5ab489'], 40, 150, 0.5);
      const g = L.col.g;
      for (let i = 0; i < 9; i++) {
        g.save();
        g.globalAlpha = 0.22;
        g.strokeStyle = rnd() > 0.5 ? '#c8f0d8' : '#0a2e20';
        g.lineWidth = 1 + rnd() * 3;
        g.beginPath();
        let x = 0;
        let y = rnd() * TILE;
        g.moveTo(x, y);
        while (x < TILE) {
          x += 30 + rnd() * 40;
          y += (rnd() - 0.5) * 70;
          g.quadraticCurveTo(x - 20, y + (rnd() - 0.5) * 40, x, y);
        }
        g.stroke();
        g.restore();
      }
      L.hasMetal = true;
      const s = TILE * 0.22;
      const cx = TILE / 2;
      const cy = TILE / 2;
      if (v % 2 === 0) {
        inlay(
          L,
          (ctx) => {
            ctx.beginPath();
            ctx.moveTo(cx, cy - s);
            ctx.lineTo(cx + s, cy);
            ctx.lineTo(cx, cy + s);
            ctx.lineTo(cx - s, cy);
            ctx.closePath();
            ctx.moveTo(cx, cy - s * 0.5);
            ctx.lineTo(cx + s * 0.5, cy);
            ctx.lineTo(cx, cy + s * 0.5);
            ctx.lineTo(cx - s * 0.5, cy);
            ctx.closePath();
          },
          '#e0b84f',
          { fill: false, width: 8 }
        );
      }
      inlay(
        L,
        (ctx) => {
          ctx.beginPath();
          for (const [x, y] of [
            [0.12, 0.12],
            [0.88, 0.12],
            [0.12, 0.88],
            [0.88, 0.88]
          ]) {
            ctx.moveTo(TILE * x + 10, TILE * y);
            ctx.arc(TILE * x, TILE * y, 10, 0, Math.PI * 2);
          }
        },
        '#e0b84f'
      );
    }
  }
};

const BOARD_BASE = {
  egypt: { light: '#d8b882', dark: '#1d3a8c', lightRough: 0.82, darkRough: 0.32 },
  viking: { light: '#b9b6ae', dark: '#30363d', lightRough: 0.85, darkRough: 0.55 },
  japan: { light: '#e2c596', dark: '#120b0c', lightRough: 0.6, darkRough: 0.14 },
  maya: { light: '#d2c8a6', dark: '#2a7a55', lightRough: 0.8, darkRough: 0.25 }
};

function canvasTex(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const tileCache = {};

function paintTile(theme, isLight, variant) {
  const base = BOARD_BASE[theme];
  const L = newLayers(isLight ? base.light : base.dark);
  const rnd = rngFrom((isLight ? 1000 : 2000) + variant * 7919 + theme.length * 31);
  TILE_PAINTERS[theme][isLight ? 'light' : 'dark'](L, variant, rnd);
  return L;
}

/** Bir tema için 8 açık + 8 koyu kare malzemesi (önbellekli) */
export function getBoardThemeMaterials(theme) {
  if (!TILE_PAINTERS[theme]) return null;
  if (tileCache[theme]) return tileCache[theme];
  const base = BOARD_BASE[theme];
  const make = (isLight, v) => {
    const L = paintTile(theme, isLight, v);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: canvasTex(L.col.c, true),
      bumpMap: canvasTex(L.hgt.c, false),
      bumpScale: 1.6,
      roughness: isLight ? base.lightRough : base.darkRough,
      metalness: L.hasMetal ? 1 : 0.05
    });
    if (L.hasMetal) {
      mat.metalnessMap = canvasTex(L.met.c, false);
    }
    if (L.hasGlow) {
      mat.emissive = new THREE.Color(0xffffff);
      mat.emissiveMap = canvasTex(L.emi.c, true);
      mat.emissiveIntensity = 1.4;
    }
    return mat;
  };
  const res = {
    light: Array.from({ length: 8 }, (_, i) => make(true, i)),
    dark: Array.from({ length: 8 }, (_, i) => make(false, i)),
    frame: makeFrameMaterial(theme)
  };
  tileCache[theme] = res;
  return res;
}

// --- Tahta çevresi (kenar şeridi) ---
function makeFrameMaterial(theme) {
  const W = 1024;
  const H = 128;
  const bg = { egypt: '#c99a2e', viking: '#3a2a1c', japan: '#7d1414', maya: '#1f6b4a' }[theme];
  const L = newLayers(bg, W, H);
  const rnd = rngFrom(4242 + theme.length);
  const g = L.col.g;
  L.hasMetal = true;
  if (theme === 'egypt') {
    // boncuklu firavun yakası: doku 8 kareyi kaplar, her kareye 5 boncuk düşer.
    // Ortadaki akik boncuk karenin tam ortasına gelir, koordinat rakamı onun üstünde durur.
    const cols = ['#1d3f9a', '#e2b23c', '#b2361e', '#e2b23c', '#2fb3a6'];
    const n = 40;
    const bw = W / n;
    for (let i = 0; i < n; i++) {
      const c = cols[i % cols.length];
      const isGold = c === '#e2b23c';
      g.fillStyle = c;
      g.fillRect(i * bw + 3, 22, bw - 6, H - 44);
      L.met.g.fillStyle = isGold ? '#fff' : '#000';
      L.met.g.fillRect(i * bw + 3, 22, bw - 6, H - 44);
      if (!isGold) {
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(i * bw + 6, 26, bw - 12, 8);
      }
      L.hgt.g.fillStyle = '#000';
      L.hgt.g.fillRect(i * bw, 22, 3, H - 44);
    }
    for (const y of [0, H - 18]) {
      g.fillStyle = '#e8c35a';
      g.fillRect(0, y, W, 18);
      L.met.g.fillStyle = '#fff';
      L.met.g.fillRect(0, y, W, 18);
    }
  } else if (theme === 'viking') {
    // koyu meşe + bronz örgü
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = 0.18;
      g.fillStyle = rnd() > 0.5 ? '#21170f' : '#5a4330';
      g.fillRect(0, rnd() * H, W, 2 + rnd() * 6);
    }
    g.globalAlpha = 1;
    for (const ph of [0, Math.PI]) {
      for (const ctx of [g, L.met.g]) {
        ctx.save();
        ctx.strokeStyle = ctx === g ? '#b98a46' : '#fff';
        ctx.lineWidth = 12;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 4) {
          const y = H / 2 + Math.sin((x / W) * Math.PI * 16 + ph) * (H * 0.28);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
    for (const y of [6, H - 14]) {
      g.fillStyle = '#8f6a36';
      g.fillRect(0, y, W, 8);
      L.met.g.fillStyle = '#fff';
      L.met.g.fillRect(0, y, W, 8);
    }
  } else if (theme === 'japan') {
    // kırmızı lake + altın seigaiha
    seigaiha(L, 0, 14, W, H - 28, 30, '#d8b25a', rnd);
    for (const y of [0, H - 12]) {
      g.fillStyle = '#1a0d0d';
      g.fillRect(0, y, W, 12);
    }
  } else if (theme === 'maya') {
    // yeşim + altın meander
    blotches(g, rnd, 30, ['#3f9a6e', '#0f4a33'], 20, 60, 0.5, W, H);
    for (const ctx of [g, L.met.g]) {
      ctx.save();
      ctx.strokeStyle = ctx === g ? '#e0b84f' : '#fff';
      ctx.lineWidth = 9;
      ctx.lineJoin = 'miter';
      meander(ctx, 0, 14, W, H - 28, 12);
      ctx.stroke();
      ctx.restore();
    }
  }
  const map = canvasTex(L.col.c, true);
  const met = canvasTex(L.met.c, false);
  for (const t of [map, met]) {
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(2, 1);
  }
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    metalnessMap: met,
    metalness: 1,
    roughness: theme === 'japan' ? 0.2 : 0.4
  });
  // Desenin bir tekrarı kaç kare boyu: motor dokuyu buna göre kareye hizalar
  mat.userData.periodSquares = theme === 'egypt' ? 8 : 4;
  return mat;
}

/** Mağaza kartı için küçük tahta önizlemesi (2x2 kare) */
const thumbCache = {};
export function boardThumbnail(theme) {
  if (!TILE_PAINTERS[theme]) return null;
  if (thumbCache[theme]) return thumbCache[theme];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const tiles = [paintTile(theme, true, 0), paintTile(theme, false, 1), paintTile(theme, false, 2), paintTile(theme, true, 3)];
  tiles.forEach((L, i) => g.drawImage(L.col.c, (i % 2) * 64, Math.floor(i / 2) * 64, 64, 64));
  thumbCache[theme] = c.toDataURL('image/png');
  return thumbCache[theme];
}
