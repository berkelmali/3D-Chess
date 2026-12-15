// Berk Elmalı mührü: oyunun her yerinde kullanılan imza (mum mühür görünümlü SVG)
export function BerkSeal({ size = 96, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg
      className={`berk-seal ${spin ? 'spin' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Berk Elmalı mührü"
    >
      <defs>
        <radialGradient id="sealWax" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#c23a2b" />
          <stop offset="55%" stopColor="#8e1a14" />
          <stop offset="100%" stopColor="#4d0a08" />
        </radialGradient>
        <linearGradient id="sealGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="55%" stopColor="#d4af37" />
          <stop offset="100%" stopColor="#8a6a14" />
        </linearGradient>
        <path id="sealRing" d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" />
      </defs>
      {/* mumun düzensiz kenarı */}
      <path
        d="M100 6 C122 4 136 16 152 22 C172 30 188 46 192 70 C198 92 192 110 194 128 C192 152 176 170 156 182 C136 194 116 196 96 194 C74 196 52 188 36 174 C18 160 8 140 6 118 C4 96 8 76 18 58 C30 36 50 18 74 10 C82 8 90 6 100 6 Z"
        fill="url(#sealWax)"
      />
      <circle cx="100" cy="100" r="84" fill="none" stroke="#5a0d09" strokeWidth="3" opacity="0.6" />
      <circle cx="100" cy="100" r="58" fill="none" stroke="url(#sealGold)" strokeWidth="2.5" />
      <g className="seal-ring-text">
        <text fontSize="15" fontWeight="700" letterSpacing="3.2" fill="url(#sealGold)" fontFamily="Georgia, serif">
          <textPath href="#sealRing" textLength="446" lengthAdjust="spacing">BERK ELMALI ✦ CATHEDRAL MATE ✦ BERK ELMALI ✦ CATHEDRAL MATE ✦</textPath>
        </text>
      </g>
      <text
        x="100"
        y="96"
        textAnchor="middle"
        fontSize="46"
        fontWeight="800"
        fontFamily="Georgia, 'Times New Roman', serif"
        fill="url(#sealGold)"
        stroke="#3a0705"
        strokeWidth="1.2"
      >
        BE
      </text>
      <text x="100" y="126" textAnchor="middle" fontSize="26" fill="url(#sealGold)">
        ♔
      </text>
    </svg>
  );
}

export const AUTHOR = 'Berk Elmalı';
