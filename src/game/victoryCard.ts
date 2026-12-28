// Berk Elmalı mühürlü, paylaşılabilir zafer kartı (1200×630 PNG). Tamamen çevrimdışı, canvas ile çizilir.

export type VictoryCardInfo = {
  playerName: string;
  opponent: string;
  opponentElo?: number;
  opponentAvatar?: string;
  reason: string;
  moves: number;
  rating?: number;
  ratingDelta?: number;
  title?: string;
  note?: string;
  date?: Date;
  /** Oyuncunun vitrinindeki rozetler */
  badges?: { icon: string; ring: [string, string] }[];
};

const W = 1200;
const H = 630;
const GOLD = '#d4af37';

function goldGradient(ctx: CanvasRenderingContext2D, y0: number, y1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.55, GOLD);
  g.addColorStop(1, '#8a6a14');
  return g;
}

/** Mum mühür (Seal.tsx'teki SVG'nin canvas karşılığı) */
function drawSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = r / 100;
  ctx.scale(s, s);
  ctx.translate(-100, -100);
  const wax = ctx.createRadialGradient(80, 70, 4, 100, 100, 120);
  wax.addColorStop(0, '#c23a2b');
  wax.addColorStop(0.55, '#8e1a14');
  wax.addColorStop(1, '#4d0a08');
  ctx.fillStyle = wax;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fill(
    new Path2D(
      'M100 6 C122 4 136 16 152 22 C172 30 188 46 192 70 C198 92 192 110 194 128 C192 152 176 170 156 182 C136 194 116 196 96 194 C74 196 52 188 36 174 C18 160 8 140 6 118 C4 96 8 76 18 58 C30 36 50 18 74 10 C82 8 90 6 100 6 Z'
    )
  );
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(90,13,9,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(100, 100, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = goldGradient(ctx, 40, 160);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(100, 100, 58, 0, Math.PI * 2);
  ctx.stroke();
  // halka yazısı
  const text = 'BERK ELMALI ✦ CATHEDRAL MATE ✦ BERK ELMALI ✦ CATHEDRAL MATE ✦ ';
  ctx.fillStyle = goldGradient(ctx, 20, 180);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = Array.from(text);
  const ringR = 71;
  const circ = Math.PI * 2 * ringR;
  // Yazı halkaya tam otursun: harf genişliklerine göre yerleştir, sığmazsa yazıyı küçült
  let fontPx = 15;
  ctx.font = `700 ${fontPx}px Georgia, serif`;
  const natural = chars.reduce((n, ch) => n + ctx.measureText(ch).width, 0);
  if (natural > circ * 0.98) {
    fontPx = (fontPx * circ * 0.98) / natural;
    ctx.font = `700 ${fontPx.toFixed(2)}px Georgia, serif`;
  }
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((n, w) => n + w, 0);
  const gap = (circ - total) / chars.length;
  let along = 0;
  for (let i = 0; i < chars.length; i++) {
    const a = -Math.PI / 2 + (along + widths[i] / 2) / ringR;
    along += widths[i] + gap;
    ctx.save();
    ctx.translate(100 + Math.cos(a) * ringR, 100 + Math.sin(a) * ringR);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.font = "800 46px Georgia, 'Times New Roman', serif";
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#3a0705';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('BE', 100, 96);
  ctx.strokeText('BE', 100, 96);
  ctx.font = '26px serif';
  ctx.fillText('♔', 100, 126);
  ctx.restore();
}

export function drawVictoryCard(canvas: HTMLCanvasElement, info: VictoryCardInfo) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // arka plan: katedral karanlığı + sıcak ışık
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#120d0a');
  bg.addColorStop(1, '#050407');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.34, H * 0.42, 10, W * 0.34, H * 0.42, 560);
  glow.addColorStop(0, 'rgba(255,170,70,0.28)');
  glow.addColorStop(0.5, 'rgba(160,70,20,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // satranç tahtası deseni (silik)
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#f5deb3';
  const sq = 45;
  for (let y = 0; y < H / sq + 1; y++) for (let x = 0; x < W / sq + 1; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * sq, y * sq, sq, sq);
  ctx.restore();

  // çift altın çerçeve
  ctx.strokeStyle = goldGradient(ctx, 0, H);
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(232,212,170,0.75)';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText('3D CHESS: CATHEDRAL MATE  ·  ZAFER KARTI', 80, 100);

  ctx.fillStyle = goldGradient(ctx, 120, 220);
  ctx.font = "800 96px Georgia, 'Times New Roman', serif";
  ctx.fillText(info.title || 'ZAFER', 76, 205);

  ctx.fillStyle = '#f3e6c8';
  ctx.font = '600 40px Georgia, serif';
  ctx.fillText(info.playerName, 80, 270);
  // vitrin rozetleri: ismin yanında küçük madalyonlar
  const nameW = ctx.measureText(info.playerName).width;
  (info.badges || []).slice(0, 3).forEach((b, i) => {
    const bx = 80 + nameW + 36 + i * 50;
    const by = 256;
    const ring = ctx.createLinearGradient(bx - 20, by - 20, bx + 20, by + 20);
    ring.addColorStop(0, b.ring[0]);
    ring.addColorStop(1, b.ring[1]);
    ctx.beginPath();
    ctx.arc(bx, by, 21, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, by, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#16121a';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '18px serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(b.icon, bx, by + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  });

  ctx.fillStyle = 'rgba(243,230,200,0.85)';
  ctx.font = '28px Georgia, serif';
  const opp = `${info.opponentAvatar ? info.opponentAvatar + ' ' : ''}${info.opponent}${info.opponentElo ? ` (${info.opponentElo})` : ''}`;
  ctx.fillText(`karşısında: ${opp}`, 80, 318);

  // istatistik kutuları
  const stats: [string, string][] = [
    ['Sonuç', info.reason],
    ['Hamle', String(info.moves)]
  ];
  if (typeof info.rating === 'number') {
    const d = info.ratingDelta || 0;
    stats.push(['Puan', `${info.rating} (${d >= 0 ? '+' : ''}${d})`]);
  }
  let x = 80;
  for (const [k, v] of stats) {
    ctx.font = '700 30px Georgia, serif';
    const wv = Math.max(150, ctx.measureText(v).width + 48);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.strokeStyle = 'rgba(212,175,55,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, 360, wv, 100, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(232,212,170,0.7)';
    ctx.font = '20px Georgia, serif';
    ctx.fillText(k, x + 24, 395);
    ctx.fillStyle = '#f7e9c4';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText(v, x + 24, 437);
    x += wv + 20;
  }

  if (info.note) {
    ctx.fillStyle = 'rgba(243,230,200,0.8)';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText(info.note.length > 70 ? info.note.slice(0, 68) + '…' : info.note, 80, 510);
  }

  const date = info.date || new Date();
  ctx.fillStyle = 'rgba(232,212,170,0.6)';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }), 80, 565);

  // mühür ve imza
  drawSeal(ctx, 960, 270, 165);
  ctx.textAlign = 'center';
  ctx.fillStyle = goldGradient(ctx, 470, 520);
  ctx.font = 'italic 600 34px Georgia, serif';
  ctx.fillText('Berk Elmalı', 960, 510);
  ctx.fillStyle = 'rgba(232,212,170,0.55)';
  ctx.font = '18px Georgia, serif';
  ctx.fillText('mühürlü zafer', 960, 540);
}

export function cardBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

export async function saveCard(canvas: HTMLCanvasElement, fileName: string) {
  const blob = await cardBlob(canvas);
  if (!blob) return false;
  saveBlob(blob, fileName);
  return true;
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function copyCard(canvas: HTMLCanvasElement) {
  try {
    const blob = await cardBlob(canvas);
    if (!blob || typeof ClipboardItem === 'undefined') return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch (e) {
    return false;
  }
}
