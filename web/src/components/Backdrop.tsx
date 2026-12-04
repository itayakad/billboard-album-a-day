import type { BackdropId } from "../types";

const BOX = { viewBox: "0 0 400 240", preserveAspectRatio: "xMidYMax slice" } as const;
/**
 * `wide`: fit the scene to the box's height and let the ridges carry on past its sides (they repeat every
 * 400 units), so a scene wider than 400:240 extends to the edges instead of being cropped or scaled up.
 */
const box = (wide?: boolean) =>
  wide ? ({ viewBox: BOX.viewBox, preserveAspectRatio: "xMidYMax meet", overflow: "visible" } as const) : BOX;

/**
 * Sky, sun/moon and distant mountains: drawn behind the four covers. `layer` draws only part of it:
 * "sky" (gradient, sun/moon, stars, clouds) or "land" (the distant mountains), so the sky can stay put
 * while the land swipes.
 */
export function BackdropBack({ id, layer, wide }: { id: BackdropId; layer?: "sky" | "land"; wide?: boolean }) {
  return (
    <svg className={`scene scene-back${layer ? ` layer-${layer}` : ""}`} {...box(wide)} aria-hidden="true">
      {id === "sunset" && <SunsetBack />}
      {id === "night" && <NightBack />}
      {id === "retro" && <RetroBack />}
      {id === "alpine" && <AlpineBack />}
    </svg>
  );
}

/** The near ridge: drawn over the bottom of the covers so they look like they stand on the mountain. */
export function BackdropFront({ id, wide }: { id: BackdropId; wide?: boolean }) {
  return (
    <svg className="scene scene-front" {...box(wide)} aria-hidden="true">
      {id === "sunset" && <Range pts={FRONT} light="#e8b46c" shade="#a46a38" base="#1a1416" />}
      {id === "night" && <Range pts={FRONT} light="#9277e6" shade="#5b44a8" base="#15122a" />}
      {id === "retro" && <RetroFront />}
      {id === "alpine" && <AlpineFront />}
    </svg>
  );
}

type Pt = [number, number];
/** Near ridge: low peaks rise in the gaps between the four covers. */
const FRONT: Pt[] = [
  [0, 204],
  [44, 194],
  [70, 206],
  [106, 170],
  [150, 204],
  [200, 176],
  [244, 206],
  [294, 168],
  [336, 204],
  [372, 190],
  [400, 200],
];
/** Far range: tall peaks behind and between the covers. */
const BACK: Pt[] = [
  [0, 150],
  [36, 124],
  [74, 150],
  [128, 92],
  [178, 140],
  [226, 98],
  [272, 146],
  [322, 104],
  [364, 140],
  [400, 122],
];

/** A ridge repeated once on each side, for wide scenes. */
const wrap = (pts: Pt[]): Pt[] => [
  ...pts.map(([x, y]): Pt => [x - 400, y]),
  ...pts,
  ...pts.map(([x, y]): Pt => [x + 400, y]),
];

const line = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

/** Low-poly mountain range: a lit silhouette with the right-hand face of every peak in shadow. */
function Range({ pts: ridge, light, shade, base }: { pts: Pt[]; light: string; shade: string; base?: string }) {
  const pts = wrap(ridge);
  const shadows = pts.flatMap(([x, y], i) => {
    const next = pts[i + 1];
    const prev = pts[i - 1];
    const isPeak = next && (!prev || prev[1] > y) && next[1] > y;
    return isPeak ? [`M${x} ${y}L${next[0]} ${next[1]}L${next[0] - 6} 240L${x} 240Z`] : [];
  });
  return (
    <g>
      <path d={`${line(pts)}L800 240L-400 240Z`} fill={light} />
      <path d={shadows.join("")} fill={shade} />
      {base && <path d={`M-400 240V222q50-8 100 0${"t100 0".repeat(11)}V240Z`} fill={base} />}
    </g>
  );
}

function SunsetBack() {
  return (
    <>
      <defs>
        <linearGradient id="sun-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141012" />
          <stop offset="0.55" stopColor="#4a1d17" />
          <stop offset="1" stopColor="#c0522a" />
        </linearGradient>
        <radialGradient id="sun-disc" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#ffc37a" />
          <stop offset="1" stopColor="#ee8a3c" />
        </radialGradient>
      </defs>
      <rect className="sky-fill" width="400" height="240" fill="url(#sun-sky)" />
      <g className="sky-art">
        <circle cx="250" cy="128" r="58" fill="url(#sun-disc)" />
        <g fill="#7a2c22">
          <rect x="22" y="70" width="92" height="12" rx="6" />
          <rect x="46" y="62" width="44" height="12" rx="6" />
          <rect x="292" y="58" width="96" height="12" rx="6" />
          <rect x="318" y="50" width="42" height="12" rx="6" />
          <rect x="150" y="96" width="70" height="10" rx="5" />
        </g>
      </g>
      <g className="land-art" opacity="0.9">
        <Range pts={BACK} light="#a8653a" shade="#6e3b25" />
      </g>
    </>
  );
}

const STARS: [number, number, number][] = [
  [20, 30, 1.2],
  [62, 70, 0.8],
  [96, 22, 1],
  [140, 54, 0.7],
  [178, 18, 1.1],
  [214, 64, 0.8],
  [252, 30, 0.9],
  [292, 80, 0.7],
  [330, 20, 1],
  [372, 58, 1.2],
  [44, 108, 0.7],
  [120, 96, 0.9],
  [356, 100, 0.8],
  [230, 104, 0.6],
];

function NightBack() {
  return (
    <>
      <defs>
        <linearGradient id="night-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1130" />
          <stop offset="1" stopColor="#3b2c74" />
        </linearGradient>
        <mask id="moon-cut">
          <rect width="400" height="240" fill="#fff" />
          <circle cx="352" cy="44" r="24" fill="#000" />
        </mask>
      </defs>
      <rect className="sky-fill" width="400" height="240" fill="url(#night-sky)" />
      <g className="sky-art">
        {STARS.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" opacity="0.85" />
        ))}
        <circle cx="340" cy="52" r="26" fill="#f4e3b1" mask="url(#moon-cut)" />
      </g>
      <g className="land-art">
        <Range pts={BACK} light="#3f3184" shade="#2a2160" />
      </g>
    </>
  );
}

function RetroBack() {
  const lines = [-200, -120, -60, -20, 20, 60, 120, 200];
  return (
    <>
      <defs>
        <linearGradient id="retro-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#170a2c" />
          <stop offset="1" stopColor="#4c1559" />
        </linearGradient>
        <linearGradient id="retro-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff7aa8" />
          <stop offset="1" stopColor="#ff4f6e" />
        </linearGradient>
        <mask id="retro-stripes">
          <rect width="400" height="240" fill="#fff" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x="0" y={104 + i * 11} width="400" height={2 + i * 0.8} fill="#000" />
          ))}
        </mask>
      </defs>
      <rect className="sky-fill" width="400" height="240" fill="url(#retro-sky)" />
      <g className="sky-art">
        <circle cx="200" cy="120" r="64" fill="url(#retro-sun)" mask="url(#retro-stripes)" />
        <g fill="#5a1a63" opacity="0.8">
          <rect x="30" y="64" width="80" height="6" rx="3" />
          <rect x="290" y="54" width="90" height="6" rx="3" />
        </g>
      </g>
      <g className="land-art" stroke="#ff4fa3" strokeWidth="0.8" opacity="0.55">
        {lines.map((dx) => (
          <line key={dx} x1={200 + dx * 0.15} y1="186" x2={200 + dx * 2} y2="240" />
        ))}
        {[194, 204, 218, 236].map((y) => (
          <line key={y} x1="-400" y1={y} x2="800" y2={y} />
        ))}
      </g>
    </>
  );
}

function RetroFront() {
  return (
    <g>
      <Range pts={FRONT} light="#2a0b40" shade="#1c0730" base="#12041f" />
      <path d={line(wrap(FRONT))} fill="none" stroke="#ff4fa3" strokeWidth="2.5" strokeLinejoin="round" />
    </g>
  );
}

function AlpineBack() {
  return (
    <>
      <defs>
        <linearGradient id="alp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f6c9c" />
          <stop offset="1" stopColor="#a9c8e4" />
        </linearGradient>
      </defs>
      <rect className="sky-fill" width="400" height="240" fill="url(#alp-sky)" />
      <g className="sky-art" fill="#eef4fa" opacity="0.9">
        <rect x="28" y="40" width="70" height="12" rx="6" />
        <rect x="46" y="32" width="34" height="12" rx="6" />
        <rect x="300" y="52" width="80" height="12" rx="6" />
      </g>
      <g className="land-art">
        <path d="M40 210L150 70l46 50 44-68 120 158Z" fill="#c9d9ea" />
        <path d="M150 70l-30 38 18-6 12 14 14-16 18 18 14-8zM240 52l-28 44 16-6 12 12 14-14 16 10z" fill="#ffffff" />
        <path d="M150 70l46 50-18 4zM240 52l120 158-60-40z" fill="#9fb6d0" />
      </g>
    </>
  );
}

function AlpineFront() {
  const trees = [10, 30, 356, 378, 394];
  return (
    <g>
      <Range pts={FRONT} light="#f2f6fb" shade="#b9cbe0" base="#20344a" />
      <g fill="#1a2b3e">
        {trees.map((x) => (
          <path key={x} d={`M${x} 240l-10 0 10-32 10 32Z`} />
        ))}
      </g>
    </g>
  );
}
