// Decorations drawn behind the dashboard banner and at the foot of the sidebar,
// one set per theme. Original motifs only (no logos or characters). The motion
// lives in main.css (.art-*), so it can pause when the window is hidden and stop
// when macOS "Reduce motion" is on. Themes without an entry show nothing.

const ART_BAT = 'M0 3 C-2 0 -5 -1 -8 1 C-9 -2 -12 -3 -16 -2 C-13 0 -12 2 -12 5 C-10 3 -7 3 -5 5 C-3 3 -1 4 0 6 C1 4 3 3 5 5 C7 3 10 3 12 5 C12 2 13 0 16 -2 C12 -3 9 -2 8 1 C5 -1 2 0 0 3 Z';
const ART_LEAF = 'M0 -9 C7 -5 7 5 0 9 C-7 5 -7 -5 0 -9 Z';
const ART_SPIRAL = 'M4.0 0.0 L4.7 1.1 L5.1 2.4 L5.0 4.0 L4.5 5.6 L3.5 7.2 L2.0 8.6 L0.1 9.6 L-2.2 10.2 L-4.8 10.2 L-7.4 9.5 L-10.0 8.1 L-12.2 6.1 L-14.0 3.4 L-15.3 0.2 L-15.7 -3.3 L-15.3 -7.1 L-14.0 -10.8 L-11.8 -14.2 L-8.7 -17.2 L-4.9 -19.5 L-0.4 -20.9 L4.4 -21.3 L9.3 -20.5 L14.1 -18.6 L18.5 -15.5 L22.2 -11.4 L24.9 -6.4 L26.5 -0.7 L26.8 5.3 L25.7 11.4 L23.2 17.3 L19.3 22.6 L14.1 27.1 L8.0 30.3 L1.1 32.1 L-6.2 32.4 L-13.5 30.9 L-20.5 27.8 L-26.8 23.1 L-31.9 17.0 L-35.7 9.7 L-37.7 1.6 L-37.9 -7.0 L-36.2 -15.5 L-32.5 -23.6 L-27.0 -30.8 L-19.9 -36.8 L-11.5 -41.0 L-2.1 -43.4 L7.7 -43.5 L17.4 -41.5 L26.7 -37.3 L34.9 -31.0 L41.6 -22.8 L46.4 -13.3 L49.0 -2.7 L49.1 8.3 L46.8 19.3 L42.0 29.7 L35.0 38.8 L25.9 46.3 L15.2 51.7 L3.4 54.6 L-8.9 54.8 L-21.1 52.2 L-32.6 46.9 L-42.7 39.0 L-51.0 29.0 L-57.0 17.2 L-60.2 4.2 L-60.4 -9.3 L-57.6 -22.8 L-51.7 -35.4 L-43.2 -46.6 L-32.2 -55.7 L-19.3 -62.2 L-5.1 -65.7 L9.7 -66.0 L24.4 -63.0 L38.2 -56.7 L50.4 -47.3 L60.3 -35.4 L67.4 -21.4 L71.3 -6.0 L71.7 10.1 L68.4 26.0 L61.6 40.9 L51.6 54.1 L38.7 64.9 L23.6 72.6';

// A bat at (x, y) flapping on its own path; n picks the flight speed and delay.
const artBat = (x, y, n) =>
  `<g transform="translate(${x} ${y})"><g class="art-fly f${n}"><g class="art-flap"><path d="${ART_BAT}" transform="scale(1.6)"/></g></g></g>`;

// A leaf starting at (x, y) that drifts down; n picks the speed and delay.
const artLeaf = (x, y, n) =>
  `<g transform="translate(${x} ${y})"><g class="art-fall f${n}"><path d="${ART_LEAF}"/><path d="M0 -9 V9" class="art-vein"/></g></g>`;

// A pointy-top hexagon of radius r centred on (x, y), as path data.
const artHex = (x, y, r) => `M${[0, 1, 2, 3, 4, 5].map((i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2;
  return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
}).join(' L')} Z`;

// Hexagons of radius r tiling the box from (x0, y0) to (x1, y1), as path data.
const artHoneycomb = (x0, y0, x1, y1, r) => {
  const w = r * Math.sqrt(3);
  let d = '';
  for (let row = 0, y = y0; y <= y1 + r; row++, y += r * 1.5) {
    for (let x = x0 + (row % 2) * (w / 2); x <= x1 + w; x += w) d += artHex(x, y, r);
  }
  return d;
};

// A small block of hexagons that light up column by column.
const artHexGlow = (x0, y0, cols, rows, r) => {
  const w = r * Math.sqrt(3);
  let s = '';
  for (let row = 0; row < rows; row++) {
    for (let c = 0; c < cols; c++) s += `<path class="art-glow g${(c % 5) + 1}" d="${artHex(x0 + c * w + (row % 2) * (w / 2), y0 + row * r * 1.5, r)}"/>`;
  }
  return s;
};

// A spider web hanging from (cx, cy): n spokes from angle a0 to a1 (degrees), sagging rings every 24 units.
const artWeb = (cx, cy, r, a0, a1, n) => {
  const pt = (a, d) => `${(cx + d * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(cy + d * Math.sin((a * Math.PI) / 180)).toFixed(1)}`;
  const angles = Array.from({ length: n }, (_, i) => a0 + ((a1 - a0) * i) / (n - 1));
  let d = angles.map((a) => `M${cx} ${cy} L${pt(a, r)}`).join('');
  for (let ring = 24; ring < r; ring += 24) {
    angles.slice(1).forEach((a, i) => { d += `M${pt(angles[i], ring)} Q${pt((a + angles[i]) / 2, ring * 0.86)} ${pt(a, ring)}`; });
  }
  return d;
};

// A wave of wavelength 200 along height y, wide enough to slide one wavelength; closed fills it down to the bottom.
const artWave = (y, h, closed) => {
  let d = `M-200 ${y}`;
  for (let x = -200; x < 1000; x += 200) d += ` c30 ${-h} 70 ${-h} 100 0 s70 ${h} 100 0`;
  return closed ? `${d} V260 H-200 Z` : d;
};

// Diagonal hazard stripes in a band of height h at y, wide enough to slide one period.
const artStripes = (y, h, width) => {
  let d = '';
  for (let x = -56; x < width + 56; x += 28) d += `M${x} ${y + h} L${x + 14} ${y + h} L${x + 14 + h} ${y} L${x + h} ${y} Z`;
  return d;
};

// A small spider hanging on its thread, swaying.
const ART_SPIDER = '<line x1="0" y1="-200" x2="0" y2="66" stroke-width="1"/><g stroke-width="1.4" fill="none">'
  + '<path d="M-3 74 L-11 66 L-14 58 M-3 77 L-13 74 L-17 68 M-3 80 L-13 84 L-16 92 M-3 82 L-10 90 L-11 98"/>'
  + '<path d="M3 74 L11 66 L14 58 M3 77 L13 74 L17 68 M3 80 L13 84 L16 92 M3 82 L10 90 L11 98"/></g>'
  + '<circle cx="0" cy="70" r="3.5" stroke="none"/><ellipse cx="0" cy="80" rx="5" ry="7.5" stroke="none"/>';

// A war hammer with the centre of its head at (0, 0), handle pointing down.
const ART_HAMMER = '<path d="M-30 -16 H30 L35 -11 V11 L30 16 H-30 L-35 11 V-11 Z" fill="#9fb4d8" fill-opacity=".2" stroke="#cfe0ff" stroke-opacity=".4" stroke-width="1.5"/>'
  + '<path d="M-22 -16 V16 M22 -16 V16" stroke="#cfe0ff" stroke-opacity=".25" stroke-width="1.2"/>'
  + '<rect x="-4" y="16" width="8" height="56" fill="#8b6a4a" fill-opacity=".45"/>'
  + '<path d="M-4 40 L4 44 M-4 48 L4 52 M-4 56 L4 60 M-4 64 L4 68" stroke="#d9c3a5" stroke-opacity=".35" stroke-width="1.2"/>'
  + '<rect x="-6.5" y="72" width="13" height="7" rx="2" fill="#9fb4d8" fill-opacity=".3"/>'
  + '<path d="M0 79 Q-9 92 0 100 Q9 92 0 79" fill="none" stroke="#8b6a4a" stroke-opacity=".45" stroke-width="1.5"/>';

// A small sailing boat whose waterline sits at y = 0.
const ART_BOAT = '<path d="M-26 -8 H26 L18 4 H-18 Z" fill="#c9a27a" fill-opacity=".55"/>'
  + '<path d="M0 -8 V-54" stroke="#e8dcc0" stroke-opacity=".6" stroke-width="2"/>'
  + '<path d="M2 -50 Q24 -34 2 -14 Z" fill="#f1e9d2" fill-opacity=".55"/>'
  + '<path d="M0 -54 L-12 -50 L0 -46 Z" fill="#e63946" fill-opacity=".7"/>';

// Geometric glyphs for the rune theme (centred, about 24 units across).
const ART_RUNES = [
  'M0 -12 V12 M-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0',
  'M0 -12 L12 0 L0 12 L-12 0 Z M-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0',
  'M-12 6 Q0 -14 12 6 M-6 -2 V6 M0 -4 V8 M6 -2 V6',
  'M-12 -8 H12 M-12 8 H12 M-5 -12 V12 M5 -12 V12',
  'M-12 4 a12 12 0 0 1 24 0 M-6 4 a6 6 0 0 1 12 0 M-12 4 H12'
];

const THEME_ART = {
  batman: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="art-beam" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#f5c518" stop-opacity=".22"/><stop offset="1" stop-color="#f5c518" stop-opacity="0"/>
      </linearGradient></defs>
      <polygon class="art-sweep" points="560,170 505,-40 615,-40" fill="url(#art-beam)"/>
      <g fill="#d8d2b8" fill-opacity=".38">${artBat(0, 46, 1)}${artBat(0, 24, 2)}${artBat(0, 70, 3)}</g>
      <path fill="#000" fill-opacity=".45" d="M0 160 V137 H26 V142 H44 V123 H62 V117 H96 V124 H126 V143 H156 V132 H174 V143 H208 V143 H238 V138 H256 V139 H278 V116 H312 V134 H352 V142 H386 V133 H420 V119 H454 V117 H484 V135 H506 V141 H528 V115 H562 V118 H602 V139 H620 V108 H642 V144 H672 V126 H690 V115 H716 V142 H746 V116 H772 V143 H790 V118 H800 V160 Z"/>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <circle cx="150" cy="60" r="26" fill="#f5c518" fill-opacity=".10"/>
      <circle class="art-moon-cut" cx="162" cy="52" r="24"/>
      <g fill="#f5c518" fill-opacity=".22">${artBat(0, 90, 2)}${artBat(0, 130, 3)}</g>
    </svg>`
  },

  naruto: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <g transform="translate(440 80)"><path class="art-spin" d="${ART_SPIRAL}" fill="none" stroke="#ff7a1a" stroke-opacity=".12" stroke-width="7" stroke-linecap="round"/></g>
      <g fill="#6fbf4a" fill-opacity=".45" stroke="#2f6b25" stroke-opacity=".5" stroke-width="1">
        ${artLeaf(180, 0, 1)}${artLeaf(380, 0, 2)}${artLeaf(520, 0, 3)}${artLeaf(760, 0, 4)}
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <g transform="translate(150 70) scale(.45)"><path class="art-spin" d="${ART_SPIRAL}" fill="none" stroke="#ff7a1a" stroke-opacity=".12" stroke-width="6" stroke-linecap="round"/></g>
      <g fill="#6fbf4a" fill-opacity=".35" stroke="#2f6b25" stroke-opacity=".4" stroke-width="1">${artLeaf(60, 0, 2)}${artLeaf(170, 0, 4)}</g>
    </svg>`
  },

  fallout: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="art-scan" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3dff6e" stop-opacity="0"/><stop offset=".8" stop-color="#3dff6e" stop-opacity=".10"/><stop offset="1" stop-color="#3dff6e" stop-opacity="0"/>
      </linearGradient></defs>
      <rect class="art-scanbar" x="0" y="-40" width="800" height="40" fill="url(#art-scan)"/>
      <text x="786" y="138" text-anchor="end" font-family="Menlo, monospace" font-size="10" fill="#6dff8f" fill-opacity=".45">AUTOPILOT TERMINAL v1.0 &gt; READY</text>
      <rect class="art-cursor" x="789" y="129" width="6" height="11" fill="#6dff8f" fill-opacity=".6"/>
    </svg>`,
    sidebar: ''
  },

  deadpool: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="art-dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1.7" fill="#e11d2e" fill-opacity=".22"/></pattern>
        <linearGradient id="art-dots-fade" x1="0" y1="0" x2="1" y2="0"><stop offset=".38" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff"/></linearGradient>
        <mask id="art-dots-mask"><rect width="800" height="160" fill="url(#art-dots-fade)"/></mask>
      </defs>
      <rect width="800" height="160" fill="url(#art-dots)" mask="url(#art-dots-mask)"/>
      <g fill="#ffd6da" fill-opacity=".55">
        <g transform="translate(350 120) rotate(-20)"><path class="art-slash s1" d="M0 0 L250 -2.5 L262 0 L250 2.5 Z"/></g>
        <g transform="translate(400 40) rotate(14)"><path class="art-slash s2" d="M0 0 L200 -2 L210 0 L200 2 Z"/></g>
        <g transform="translate(330 80) rotate(-4)"><path class="art-slash s3" d="M0 0 L300 -2 L312 0 L300 2 Z"/></g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs>
        <pattern id="art-dots-s" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1.5" fill="#e11d2e" fill-opacity=".2"/></pattern>
        <linearGradient id="art-dots-s-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
        <mask id="art-dots-s-mask"><rect width="200" height="220" fill="url(#art-dots-s-fade)"/></mask>
      </defs>
      <rect width="200" height="220" fill="url(#art-dots-s)" mask="url(#art-dots-s-mask)"/>
      <g transform="translate(20 150) rotate(-24)" fill="#ffd6da" fill-opacity=".45"><path class="art-slash s2" d="M0 0 L170 -2 L180 0 L170 2 Z"/></g>
    </svg>`
  },

  thor: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id="art-charge"><stop offset="0" stop-color="#cfe4ff" stop-opacity=".5"/><stop offset="1" stop-color="#4f94f0" stop-opacity="0"/></radialGradient></defs>
      <rect class="art-bolt b1" width="800" height="160" fill="#4f94f0" fill-opacity=".05"/>
      <g transform="translate(440 62) rotate(-10) scale(.85)">
        <ellipse class="art-bolt b1" rx="60" ry="38" fill="url(#art-charge)"/>
        <g class="art-bob">${ART_HAMMER}</g>
      </g>
      <g fill="none" stroke-linejoin="round">
        <g class="art-bolt b1" transform="translate(448 0)"><path d="M0 0 L-10 18 L3 20 L-7 46" stroke="#4f94f0" stroke-opacity=".35" stroke-width="7"/><path d="M0 0 L-10 18 L3 20 L-7 46" stroke="#e4f0ff" stroke-opacity=".85" stroke-width="2"/></g>
        <g class="art-bolt b2" transform="translate(700 14)"><path d="M0 0 L10 30 L-4 34 L8 70 L-6 72 L2 100" stroke="#4f94f0" stroke-opacity=".3" stroke-width="7"/><path d="M0 0 L10 30 L-4 34 L8 70 L-6 72 L2 100" stroke="#e4f0ff" stroke-opacity=".7" stroke-width="1.8"/></g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs><radialGradient id="art-charge-s"><stop offset="0" stop-color="#cfe4ff" stop-opacity=".45"/><stop offset="1" stop-color="#4f94f0" stop-opacity="0"/></radialGradient></defs>
      <g transform="translate(140 72) rotate(-10) scale(.65)">
        <ellipse class="art-bolt b2" rx="60" ry="38" fill="url(#art-charge-s)"/>
        <g class="art-bob">${ART_HAMMER}</g>
      </g>
      <g class="art-bolt b2" transform="translate(144 30)" fill="none" stroke-linejoin="round"><path d="M0 0 L-7 11 L3 13 L-4 28" stroke="#4f94f0" stroke-opacity=".35" stroke-width="5"/><path d="M0 0 L-7 11 L3 13 L-4 28" stroke="#e4f0ff" stroke-opacity=".8" stroke-width="1.6"/></g>
    </svg>`
  },

  ironman: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id="art-core"><stop offset="0" stop-color="#bff8ff" stop-opacity=".55"/><stop offset="1" stop-color="#5fd4ff" stop-opacity="0"/></radialGradient></defs>
      <g transform="translate(440 80)" fill="none">
        <g class="art-spin rev"><circle r="66" stroke="#f5b301" stroke-opacity=".14" stroke-width="2" stroke-dasharray="40 18 4 18"/></g>
        <circle r="52" stroke="#f5b301" stroke-opacity=".16" stroke-width="3"/>
        <g class="art-spin fast"><circle r="40" stroke="#9fefff" stroke-opacity=".22" stroke-width="5" stroke-dasharray="6 8"/></g>
        <g class="art-pulse"><circle r="30" fill="url(#art-core)"/><circle r="11" fill="#dffcff" fill-opacity=".35"/></g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs><radialGradient id="art-core-s"><stop offset="0" stop-color="#bff8ff" stop-opacity=".5"/><stop offset="1" stop-color="#5fd4ff" stop-opacity="0"/></radialGradient></defs>
      <g transform="translate(150 90) scale(.6)" fill="none">
        <g class="art-spin rev"><circle r="66" stroke="#f5b301" stroke-opacity=".14" stroke-width="2" stroke-dasharray="40 18 4 18"/></g>
        <circle r="52" stroke="#f5b301" stroke-opacity=".16" stroke-width="3"/>
        <g class="art-spin fast"><circle r="40" stroke="#9fefff" stroke-opacity=".2" stroke-width="5" stroke-dasharray="6 8"/></g>
        <g class="art-pulse"><circle r="30" fill="url(#art-core-s)"/><circle r="11" fill="#dffcff" fill-opacity=".3"/></g>
      </g>
    </svg>`
  },

  spiderman: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <path d="${artWeb(470, -6, 170, 8, 172, 9)}" fill="none" stroke="#e6e9f5" stroke-opacity=".13" stroke-width="1"/>
      <g transform="translate(370 0)"><g class="art-bob" fill="#e23240" fill-opacity=".55" stroke="#e6e9f5" stroke-opacity=".35">${ART_SPIDER}</g></g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <path d="${artWeb(204, 20, 150, 92, 182, 6)}" fill="none" stroke="#e6e9f5" stroke-opacity=".12" stroke-width="1"/>
    </svg>`
  },

  jjk: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id="art-void"><stop offset="0" stop-color="#b9e2ff" stop-opacity=".45"/><stop offset="1" stop-color="#7cc4ff" stop-opacity="0"/></radialGradient></defs>
      <g transform="translate(440 80)">
        <path d="M-64 0 C-64 -28 -22 -28 0 0 C22 28 64 28 64 0 C64 -28 22 -28 0 0 C-22 28 -64 28 -64 0 Z" fill="none" stroke="#7cc4ff" stroke-opacity=".1" stroke-width="2"/>
        <g fill="none" stroke="#7cc4ff" stroke-opacity=".4" stroke-width="1.5"><circle class="art-ripple r1" r="78"/><circle class="art-ripple r2" r="78"/><circle class="art-ripple r3" r="78"/></g>
        <circle r="22" fill="url(#art-void)"/><circle r="4" fill="#e8f6ff" fill-opacity=".7"/>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <g transform="translate(140 100)">
        <g fill="none" stroke="#7cc4ff" stroke-opacity=".35" stroke-width="1.5"><circle class="art-ripple r1" r="54"/><circle class="art-ripple r2" r="54"/><circle class="art-ripple r3" r="54"/></g>
        <circle r="3" fill="#e8f6ff" fill-opacity=".6"/>
      </g>
    </svg>`
  },

  evangelion: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <g fill="#9cf03a" fill-opacity=".06" stroke="#9cf03a" stroke-opacity=".4" stroke-width="1.2">${artHexGlow(380, 38, 6, 4, 14)}</g>
      <g fill="#ff9f1c" fill-opacity=".14"><path class="art-stripes" d="${artStripes(141, 12, 800)}"/></g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <g fill="#9cf03a" fill-opacity=".05" stroke="#9cf03a" stroke-opacity=".35" stroke-width="1.2">${artHexGlow(110, 110, 4, 3, 12)}</g>
      <g fill="#ff9f1c" fill-opacity=".14"><path class="art-stripes" d="${artStripes(206, 14, 200)}"/></g>
    </svg>`
  },

  demonslayer: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="art-check" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#34d399" fill-opacity=".07"/><rect x="12" y="12" width="12" height="12" fill="#34d399" fill-opacity=".07"/></pattern>
        <linearGradient id="art-check-fade" x1="0" y1="0" x2="1" y2="0"><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
        <mask id="art-check-mask"><rect width="800" height="160" fill="url(#art-check-fade)"/></mask>
      </defs>
      <rect y="0" width="800" height="33" fill="url(#art-check)" mask="url(#art-check-mask)"/>
      <g fill="none" stroke-linecap="round">
        <path class="art-wave" d="${artWave(122, 16)}" stroke="#34d399" stroke-opacity=".28" stroke-width="3"/>
        <path class="art-wave w2" d="${artWave(136, 12)}" stroke="#9ffcff" stroke-opacity=".18" stroke-width="1.5"/>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs><pattern id="art-check-s" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#34d399" fill-opacity=".07"/><rect x="10" y="10" width="10" height="10" fill="#34d399" fill-opacity=".07"/></pattern></defs>
      <rect y="120" width="200" height="40" fill="url(#art-check-s)"/>
      <g fill="none" stroke-linecap="round">
        <path class="art-wave" d="${artWave(188, 12)}" stroke="#34d399" stroke-opacity=".28" stroke-width="2.5"/>
        <path class="art-wave w2" d="${artWave(202, 9)}" stroke="#9ffcff" stroke-opacity=".18" stroke-width="1.5"/>
      </g>
    </svg>`
  },

  onepiece: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <path class="art-wave w2" d="${artWave(128, 6, true)}" fill="#3a86c8" fill-opacity=".12"/>
      <g transform="translate(450 132)"><g class="art-bob">${ART_BOAT}</g></g>
      <path class="art-wave" d="${artWave(138, 7, true)}" fill="#61a5c2" fill-opacity=".14"/>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <path class="art-wave w2" d="${artWave(186, 6, true)}" fill="#3a86c8" fill-opacity=".12"/>
      <g transform="translate(120 192) scale(.8)"><g class="art-bob">${ART_BOAT}</g></g>
      <path class="art-wave" d="${artWave(196, 7, true)}" fill="#61a5c2" fill-opacity=".14"/>
    </svg>`
  },

  pacman: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <path d="M340 24 H520 V58 M380 56 H470 V82 M340 124 H440 M480 96 V140 H560 M600 22 H790 M620 60 H700 V92 M740 50 V132 H680" fill="none" stroke="#3b5bff" stroke-opacity=".22" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="#ffe2a8" fill-opacity=".8">
        <circle class="art-glow g1" cx="352" cy="100" r="2.5"/><circle class="art-glow g2" cx="374" cy="100" r="2.5"/><circle class="art-glow g3" cx="396" cy="100" r="2.5"/>
        <circle class="art-glow g4" cx="418" cy="100" r="2.5"/><circle class="art-glow g5" cx="440" cy="100" r="2.5"/><circle class="art-glow g6" cx="462" cy="100" r="2.5"/>
      </g>
      <circle class="art-pulse" cx="500" cy="60" r="6" fill="#ffd400" fill-opacity=".7"/>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <path d="M20 60 H120 V85 M60 135 H180 M180 40 V110" fill="none" stroke="#3b5bff" stroke-opacity=".2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="#ffe2a8" fill-opacity=".7"><circle class="art-glow g1" cx="40" cy="110" r="2.2"/><circle class="art-glow g2" cx="60" cy="110" r="2.2"/><circle class="art-glow g3" cx="80" cy="110" r="2.2"/><circle class="art-glow g4" cx="100" cy="110" r="2.2"/><circle class="art-glow g5" cx="120" cy="110" r="2.2"/></g>
      <circle class="art-pulse" cx="150" cy="88" r="5" fill="#ffd400" fill-opacity=".6"/>
    </svg>`
  },

  portal: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="art-tiles" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0 H0 V40" fill="none" stroke="#000" stroke-opacity=".05"/></pattern>
        <radialGradient id="art-orange"><stop offset=".55" stop-color="#ff7a1a" stop-opacity="0"/><stop offset="1" stop-color="#ff7a1a" stop-opacity=".25"/></radialGradient>
        <radialGradient id="art-blue"><stop offset=".55" stop-color="#2f8fff" stop-opacity="0"/><stop offset="1" stop-color="#2f8fff" stop-opacity=".25"/></radialGradient>
      </defs>
      <rect width="800" height="160" fill="url(#art-tiles)"/>
      <g transform="translate(385 80) scale(.38 .9)" fill="none">
        <g class="art-pulse"><circle r="62" fill="url(#art-orange)" stroke="#ff7a1a" stroke-opacity=".4" stroke-width="7"/></g>
        <g class="art-spin fast"><circle r="50" stroke="#ff7a1a" stroke-opacity=".35" stroke-width="3" stroke-dasharray="10 9"/></g>
      </g>
      <g transform="translate(505 80) scale(.38 .9)" fill="none">
        <g class="art-pulse"><circle r="62" fill="url(#art-blue)" stroke="#2f8fff" stroke-opacity=".35" stroke-width="7"/></g>
        <g class="art-spin fast rev"><circle r="50" stroke="#2f8fff" stroke-opacity=".3" stroke-width="3" stroke-dasharray="10 9"/></g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs><pattern id="art-tiles-s" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0 H0 V40" fill="none" stroke="#000" stroke-opacity=".05"/></pattern></defs>
      <rect width="200" height="220" fill="url(#art-tiles-s)"/>
      <g transform="translate(70 95) scale(.26 .6)" fill="none"><g class="art-pulse"><circle r="62" stroke="#ff7a1a" stroke-opacity=".5" stroke-width="7"/></g></g>
      <g transform="translate(150 95) scale(.26 .6)" fill="none"><g class="art-pulse"><circle r="62" stroke="#2f8fff" stroke-opacity=".45" stroke-width="7"/></g></g>
    </svg>`
  },

  zelda: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <g fill="none" stroke="#38d6f0" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round">
        ${ART_RUNES.map((d, i) => `<g transform="translate(${360 + i * 42} ${i % 2 ? 58 : 98})"><path class="art-glow g${i + 1}" d="${d}"/></g>`).join('')}
      </g>
      <g fill="#9ff3ff" fill-opacity=".6">
        <g transform="translate(350 170)"><circle class="art-rise f1" r="1.6"/></g><g transform="translate(430 170)"><circle class="art-rise f2" r="1.2"/></g>
        <g transform="translate(500 170)"><circle class="art-rise f3" r="1.8"/></g><g transform="translate(610 170)"><circle class="art-rise f4" r="1.3"/></g>
        <g transform="translate(730 170)"><circle class="art-rise f2" r="1.6"/></g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <g transform="translate(140 120) scale(1.6)" fill="none" stroke="#38d6f0" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round"><path class="art-glow g3" d="${ART_RUNES[0]}"/></g>
      <g fill="#9ff3ff" fill-opacity=".55">
        <g transform="translate(40 230)"><circle class="art-rise f1" r="1.4"/></g><g transform="translate(110 230)"><circle class="art-rise f3" r="1.6"/></g><g transform="translate(170 230)"><circle class="art-rise f4" r="1.2"/></g>
      </g>
    </svg>`
  },

  halo: {
    banner: `<svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="art-hex-fade" x1="0" y1="0" x2="1" y2="0"><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".75" stop-color="#fff"/></linearGradient>
        <mask id="art-hex-mask"><rect width="800" height="160" fill="url(#art-hex-fade)"/></mask>
        <mask id="art-hex-lines"><path d="${artHoneycomb(300, 0, 800, 160, 13)}" fill="none" stroke="#fff" stroke-width="1.2"/></mask>
        <linearGradient id="art-shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd58a" stop-opacity="0"/><stop offset=".5" stop-color="#ffd58a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></linearGradient>
      </defs>
      <g mask="url(#art-hex-mask)">
        <g mask="url(#art-hex-lines)">
          <rect width="800" height="160" fill="#f5a623" fill-opacity=".1"/>
          <rect class="art-shimmer" width="160" height="160" fill="url(#art-shine)"/>
        </g>
      </g>
    </svg>`,
    sidebar: `<svg viewBox="0 0 200 220" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="art-hex-s-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
        <mask id="art-hex-s-mask"><rect width="200" height="220" fill="url(#art-hex-s-fade)"/></mask>
        <mask id="art-hex-s-lines"><path d="${artHoneycomb(0, 0, 200, 220, 12)}" fill="none" stroke="#fff" stroke-width="1.2"/></mask>
        <linearGradient id="art-shine-s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd58a" stop-opacity="0"/><stop offset=".5" stop-color="#ffd58a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></linearGradient>
      </defs>
      <g mask="url(#art-hex-s-mask)">
        <g mask="url(#art-hex-s-lines)">
          <rect width="200" height="220" fill="#f5a623" fill-opacity=".1"/>
          <rect class="art-shimmer" width="100" height="220" fill="url(#art-shine-s)"/>
        </g>
      </g>
    </svg>`
  }
};
