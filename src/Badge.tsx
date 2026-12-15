// Başarım rozeti: kademesine göre renkli, tırtıklı kenarlı madalyon (SVG)
import { useId } from 'react';
import { TIER_INFO, type Achievement } from './game/achievements';

function scallopPath(cx: number, cy: number, rOuter: number, rInner: number, n: number) {
  let d = '';
  for (let i = 0; i <= n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    d += `${i === 0 ? 'M' : 'L'}${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)} `;
  }
  return d + 'Z';
}
const EDGE = scallopPath(50, 50, 48, 43, 16);

export function AchievementBadge({ a, size = 56, locked = false }: { a: Achievement; size?: number; locked?: boolean }) {
  const t = TIER_INFO[a.tier];
  // Aynı rozet sayfada birden çok kez çizilebilir (vitrin + liste): degrade id'leri benzersiz olmalı
  const gid = `bdg-${a.id}-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={`ach-badge tier-${a.tier} ${locked ? 'locked' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${a.name} rozeti (${t.label})`}
      style={locked ? undefined : { filter: `drop-shadow(0 0 ${Math.round(size / 9)}px ${t.glow})` }}
    >
      <defs>
        <linearGradient id={`${gid}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={locked ? '#777' : t.ring[0]} />
          <stop offset="100%" stopColor={locked ? '#333' : t.ring[1]} />
        </linearGradient>
        <radialGradient id={`${gid}-core`} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor={locked ? '#2a2a2a' : '#2b2433'} />
          <stop offset="100%" stopColor="#0d0b10" />
        </radialGradient>
      </defs>
      <path d={EDGE} fill={`url(#${gid}-ring)`} />
      <circle cx="50" cy="50" r="35" fill={`url(#${gid}-core)`} stroke={`url(#${gid}-ring)`} strokeWidth="2" />
      <circle cx="50" cy="50" r="30" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <text x="50" y="52" textAnchor="middle" dominantBaseline="middle" fontSize="30" opacity={locked ? 0.35 : 1}>
        {locked ? '🔒' : a.icon}
      </text>
    </svg>
  );
}
