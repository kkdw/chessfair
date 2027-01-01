import React from 'react';

const FERRIS_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

const STARS = [
  { x: 95, y: 78, r: 1.8, delay: '0s' },
  { x: 210, y: 52, r: 1.3, delay: '0.7s' },
  { x: 345, y: 94, r: 2.1, delay: '1.4s' },
  { x: 470, y: 46, r: 1.5, delay: '0.4s' },
  { x: 610, y: 82, r: 1.8, delay: '1.9s' },
  { x: 745, y: 40, r: 2.2, delay: '1.1s' },
  { x: 890, y: 74, r: 1.4, delay: '0.2s' },
  { x: 1030, y: 56, r: 2.0, delay: '1.6s' },
  { x: 1175, y: 88, r: 1.5, delay: '0.9s' },
  { x: 1315, y: 48, r: 2.1, delay: '1.3s' },
  { x: 1460, y: 76, r: 1.4, delay: '0.5s' },
  { x: 1545, y: 118, r: 1.9, delay: '1.8s' },
];

const BUNTING_FLAGS = Array.from({ length: 18 }, (_, i) => {
  const x1 = i * 90;
  const x2 = x1 + 90;
  const xm = x1 + 45;
  // Gentle catenary drape across the width
  const sag = (x: number) => 12 + Math.sin((x / 1600) * Math.PI) * 34;
  const y1 = sag(x1);
  const y2 = sag(x2);
  const ym = sag(xm) + 34;
  const palette = ['#ef476f', '#ffd166', '#2a1d4f', '#06d6a0'];
  return {
    id: i,
    points: `${x1},${y1.toFixed(1)} ${x2},${y2.toFixed(1)} ${xm},${ym.toFixed(1)}`,
    fill: palette[i % palette.length],
    bulbX: x1,
    bulbY: y1 + 4,
    isCheckered: i % 3 === 1,
  };
});

/**
 * Full-bleed twilight carnival panorama featuring chess-themed fairground silhouettes:
 * - Checkered pennant bunting & warm carnival string lights overhead
 * - Slowly rotating Chess-Crown Ferris Wheel on the left skyline
 * - Striped Big-Top circus tents with Rook castle turrets & King/Queen finials
 * - Distant perspective chessboard midway boardwalk along the horizon
 */
export const FairgroundBackdrop: React.FC = () => {
  return (
    <div className="cf-backdrop" aria-hidden="true">
      {/* Overhead string lights & checkered pennant bunting */}
      <svg
        className="cf-backdrop-bunting"
        viewBox="0 0 1600 110"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern
            id="cf-checker-flag"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <rect width="14" height="14" fill="#ffd166" />
            <rect width="7" height="7" fill="#231445" />
            <rect x="7" y="7" width="7" height="7" fill="#231445" />
          </pattern>
          <radialGradient id="cf-bulb-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff3b0" stopOpacity="1" />
            <stop offset="45%" stopColor="#ffd166" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#ffd166" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path
          d="M 0 12 Q 800 58 1600 12"
          fill="none"
          stroke="rgba(255, 229, 153, 0.45)"
          strokeWidth="2.5"
        />

        {BUNTING_FLAGS.map((flag) => (
          <g key={flag.id}>
            <polygon
              points={flag.points}
              fill={flag.isCheckered ? 'url(#cf-checker-flag)' : flag.fill}
              opacity="0.72"
            />
            <circle
              cx={flag.bulbX}
              cy={flag.bulbY}
              r="11"
              fill="url(#cf-bulb-glow)"
              className={flag.id % 2 === 0 ? 'cf-bulb-a' : 'cf-bulb-b'}
            />
            <circle
              cx={flag.bulbX}
              cy={flag.bulbY}
              r="3.2"
              fill="#fff8d6"
            />
          </g>
        ))}
      </svg>

      {/* Main twilight skyline & perspective chess midway */}
      <svg
        className="cf-backdrop-scene"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMax slice"
      >
        <defs>
          <linearGradient id="cf-sky-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d071b" />
            <stop offset="42%" stopColor="#1b1138" />
            <stop offset="74%" stopColor="#2e1848" />
            <stop offset="100%" stopColor="#180d2d" />
          </linearGradient>

          <radialGradient id="cf-horizon-glow" cx="50%" cy="72%" r="52%">
            <stop offset="0%" stopColor="#f77f00" stopOpacity="0.28" />
            <stop offset="45%" stopColor="#ef476f" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1b1138" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="cf-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffe599" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#ffd166" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#ffd166" stopOpacity="0" />
          </radialGradient>

          <pattern
            id="cf-tent-stripes"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <rect width="14" height="28" fill="#5e1d44" />
            <rect x="14" width="14" height="28" fill="#2b1647" />
          </pattern>

          <linearGradient id="cf-board-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffd166" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#9d4edd" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0d071b" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Sky & Warm Midway Glow */}
        <rect width="1600" height="900" fill="url(#cf-sky-grad)" />
        <rect width="1600" height="900" fill="url(#cf-horizon-glow)" />

        {/* Moon halo & Crescent */}
        <circle cx="1360" cy="175" r="145" fill="url(#cf-moon-glow)" />
        <path
          d="M 1368 134 A 42 42 0 1 0 1396 208 A 33 33 0 1 1 1368 134 Z"
          fill="#ffe599"
          opacity="0.78"
        />

        {/* Twinkling Stars */}
        {STARS.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="#fff4c4"
            className="cf-star"
            style={{ animationDelay: s.delay }}
          />
        ))}

        {/* Soft Chess-Piece Watermark Emblems in the Twilight Sky */}
        <g fill="#ffd166" opacity="0.055" fontFamily="serif" textAnchor="middle">
          <text x="530" y="255" fontSize="118">♞</text>
          <text x="1085" y="235" fontSize="106">♛</text>
          <text x="815" y="185" fontSize="82">♚</text>
        </g>

        {/* Left Skyline: Slowly Rotating Chess Ferris Wheel */}
        <g transform="translate(225, 515)" opacity="0.62">
          {/* Support A-frame */}
          <line x1="0" y1="0" x2="-82" y2="215" stroke="#36225c" strokeWidth="10" strokeLinecap="round" />
          <line x1="0" y1="0" x2="82" y2="215" stroke="#36225c" strokeWidth="10" strokeLinecap="round" />
          <line x1="-54" y1="145" x2="54" y2="145" stroke="#36225c" strokeWidth="6" />

          {/* Rotating Wheel */}
          <g className="cf-ferris-wheel">
            <circle cx="0" cy="0" r="158" fill="none" stroke="#ffd166" strokeWidth="3.5" opacity="0.55" />
            <circle cx="0" cy="0" r="126" fill="none" stroke="#9d4edd" strokeWidth="2.5" opacity="0.6" />
            <circle cx="0" cy="0" r="34" fill="#231445" stroke="#ffd166" strokeWidth="3" />

            {FERRIS_ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x = Math.cos(rad) * 158;
              const y = Math.sin(rad) * 158;
              return (
                <g key={deg}>
                  <line x1="0" y1="0" x2={x} y2={y} stroke="rgba(255, 209, 102, 0.35)" strokeWidth="2" />
                  <circle cx={x} cy={y} r="7" fill="#ef476f" stroke="#ffe599" strokeWidth="1.5" />
                </g>
              );
            })}

            {/* Chess Knight Hub Emblem */}
            <text
              x="0"
              y="13"
              textAnchor="middle"
              fontSize="36"
              fill="#ffd166"
              fontFamily="serif"
            >
              ♞
            </text>
          </g>
        </g>

        {/* Right Skyline: Grand Chess Rook Watchtower & Rollercoaster Arc */}
        <g opacity="0.56">
          {/* Sweeping rollercoaster track silhouette */}
          <path
            d="M 1020 715 Q 1160 510 1280 615 T 1560 560 L 1600 715 Z"
            fill="none"
            stroke="#5a3488"
            strokeWidth="4"
          />
          <path
            d="M 1020 715 Q 1160 510 1280 615 T 1560 560"
            fill="none"
            stroke="#ffd166"
            strokeWidth="2"
            strokeDasharray="6 10"
            opacity="0.7"
          />

          {/* Rook Castle Tower */}
          <g transform="translate(1375, 485)" fill="#20133d" stroke="#ffd166" strokeOpacity="0.28" strokeWidth="2">
            {/* Battlements */}
            <rect x="0" y="0" width="22" height="28" />
            <rect x="34" y="0" width="24" height="28" />
            <rect x="70" y="0" width="22" height="28" />
            <rect x="0" y="26" width="92" height="22" />
            {/* Tower Shaft */}
            <polygon points="10,48 82,48 94,230 -2,230" />
            {/* Glowing Arched Windows */}
            <rect x="36" y="78" width="20" height="32" rx="10" fill="#ffd166" opacity="0.55" stroke="none" />
            <rect x="36" y="138" width="20" height="32" rx="10" fill="#ffd166" opacity="0.4" stroke="none" />
          </g>
        </g>

        {/* Center-Left & Center-Right Striped Carnival Big-Top Tents with Chess Finials */}
        <g opacity="0.65">
          {/* Main Big-Top Tent (Right-Center) */}
          <g transform="translate(970, 520)">
            {/* King's Cross Finial */}
            <line x1="150" y1="-44" x2="150" y2="2" stroke="#ffd166" strokeWidth="3.5" />
            <line x1="138" y1="-30" x2="162" y2="-30" stroke="#ffd166" strokeWidth="3.5" />
            <polygon points="150,-42 184,-33 150,-24" fill="#ef476f" />
            {/* Tent Canopy */}
            <path
              d="M 150 0 Q 70 68 0 110 L 300 110 Q 230 68 150 0 Z"
              fill="url(#cf-tent-stripes)"
              stroke="#ffd166"
              strokeOpacity="0.35"
              strokeWidth="2"
            />
            {/* Tent Base */}
            <rect x="14" y="110" width="272" height="90" fill="#1e123b" />
            {/* Warm Entrance Glow */}
            <path d="M 122 200 L 150 132 L 178 200 Z" fill="#ffd166" opacity="0.32" />
          </g>

          {/* Secondary Carousel Tent (Left-Center) */}
          <g transform="translate(425, 565)">
            {/* Flagpole */}
            <line x1="115" y1="-34" x2="115" y2="0" stroke="#ffd166" strokeWidth="3" />
            <polygon points="115,-34 146,-25 115,-16" fill="#06d6a0" />
            {/* Roof */}
            <path
              d="M 115 0 Q 52 50 0 78 L 230 78 Q 178 50 115 0 Z"
              fill="url(#cf-tent-stripes)"
              stroke="#ffd166"
              strokeOpacity="0.32"
              strokeWidth="2"
            />
            {/* Scalloped Valance */}
            <rect x="12" y="78" width="206" height="78" fill="#1d1138" />
            {/* Carousel Chess Knights Silhouette */}
            <text x="64" y="135" fontSize="34" fill="#ffd166" opacity="0.45" fontFamily="serif">♞</text>
            <text x="112" y="128" fontSize="34" fill="#ffd166" opacity="0.55" fontFamily="serif">♞</text>
            <text x="158" y="135" fontSize="34" fill="#ffd166" opacity="0.45" fontFamily="serif">♞</text>
          </g>
        </g>

        {/* Distant Silhouetted Queen & Bishop Statues on the Midway */}
        <g fill="#221542" opacity="0.72" fontFamily="serif" textAnchor="middle">
          <text x="800" y="706" fontSize="134">♛</text>
          <text x="695" y="714" fontSize="92">♝</text>
          <text x="905" y="714" fontSize="92">♝</text>
        </g>

        {/* Perspective Twilight Chessboard Midway Promenade */}
        <g>
          {/* Ground Plane */}
          <rect x="0" y="710" width="1600" height="190" fill="#140b29" />
          <line x1="0" y1="710" x2="1600" y2="710" stroke="#ffd166" strokeOpacity="0.28" strokeWidth="2" />

          {/* Perspective Chessboard Tiles */}
          <g fill="url(#cf-board-fade)">
            {/* Row 1 (Horizon) */}
            <polygon points="360,710 470,710 430,748 295,748" />
            <polygon points="580,710 690,710 675,748 548,748" />
            <polygon points="800,710 910,710 932,748 800,748" />
            <polygon points="1020,710 1130,710 1185,748 1060,748" />

            {/* Row 2 (Mid) */}
            <polygon points="180,748 295,748 210,805 65,805" />
            <polygon points="430,748 548,748 510,805 365,805" />
            <polygon points="675,748 800,748 800,805 655,805" />
            <polygon points="932,748 1060,748 1100,805 955,805" />
            <polygon points="1185,748 1315,748 1395,805 1255,805" />

            {/* Row 3 (Foreground) */}
            <polygon points="210,805 365,805 290,900 105,900" />
            <polygon points="510,805 655,805 630,900 455,900" />
            <polygon points="800,805 955,805 995,900 800,900" />
            <polygon points="1100,805 1255,805 1350,900 1170,900" />
          </g>
        </g>
      </svg>
    </div>
  );
};
