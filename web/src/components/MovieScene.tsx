import type { BackdropId } from "../types";

/** Each backdrop's land colors, so the scene matches the chosen theme (as the mountains do for albums). */
const PALETTE: Record<BackdropId, { ground: string; mid: string; light: string; accent: string }> = {
  sunset: { ground: "#1a1416", mid: "#6e3b25", light: "#e8b46c", accent: "#ffd27a" },
  night: { ground: "#15122a", mid: "#2f2570", light: "#9277e6", accent: "#fff3b0" },
  retro: { ground: "#1a0626", mid: "#2a0b38", light: "#ff4fd8", accent: "#29e6ff" },
  alpine: { ground: "#4c607d", mid: "#9fb6d0", light: "#ffffff", accent: "#ffd166" },
};

const BOX = { viewBox: "0 0 400 240", preserveAspectRatio: "xMidYMax meet", overflow: "visible" } as const;

/** String-light bulbs along a sagging wire from (x1,y) to (x2,y). */
function lights(x1: number, x2: number, y: number, sag: number, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return { x: x1 + (x2 - x1) * t, y: y + 4 * sag * t * (1 - t) + 3 };
  });
}

/**
 * Movies on the Profile screen: an outdoor screening. The two posters are the picture, lit by a projector's
 * beam on a hillside; string lights, trees and the far hills sit behind, all in the backdrop's colors.
 * Drawn behind the posters (the sky comes from the backdrop).
 */
export function MovieSceneBack({ backdrop }: { backdrop: BackdropId }) {
  const c = PALETTE[backdrop];
  const g = `ms-${backdrop}`; // gradient ids per backdrop (several scenes can be on screen at once)
  return (
    <svg className="scene scene-back movie-scene" {...BOX} aria-hidden="true">
      <defs>
        <linearGradient id={`${g}-beam`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={c.accent} stopOpacity="0.55" />
          <stop offset="1" stopColor={c.accent} stopOpacity="0.08" />
        </linearGradient>
        <radialGradient id={`${g}-glow`}>
          <stop offset="0" stopColor={c.accent} stopOpacity="0.35" />
          <stop offset="1" stopColor={c.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* far hills, then a darker middle ridge */}
      <path
        d="M-400 240V176Q-300 150 -200 168Q-100 184 0 166Q90 148 170 170Q260 190 330 160Q370 146 400 158Q520 150 800 176V240Z"
        fill={c.mid}
        opacity="0.55"
      />
      <path d="M-400 240V190Q-200 176 0 192Q60 180 120 188Q230 200 330 184Q420 176 800 192V240Z" fill={c.mid} />
      {/* trees on the right ridge */}
      <g fill={c.ground} opacity="0.85">
        <rect x="341" y="160" width="3" height="26" />
        <circle cx="342" cy="156" r="11" />
        <circle cx="352" cy="164" r="8" />
        <rect x="367" y="168" width="3" height="18" />
        <circle cx="368" cy="164" r="8" />
        <rect x="-36" y="168" width="3" height="22" />
        <circle cx="-35" cy="162" r="10" />
      </g>
      {/* string lights over the audience */}
      <path d="M-30 46Q140 86 200 58Q260 86 430 46" stroke={c.ground} strokeWidth="1" fill="none" opacity="0.7" />
      <g fill={c.accent}>
        {[...lights(-30, 200, 46, 26, 8), ...lights(200, 430, 46, 26, 8)].map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="1.8" />
        ))}
      </g>
      {/* glow on the picture, and the projector's beam */}
      <ellipse cx="200" cy="124" rx="130" ry="84" fill={`url(#${g}-glow)`} />
      <polygon points="60,172 114,66 290,66 290,186 114,186" fill={`url(#${g}-beam)`} />
      <g fill={c.light} opacity="0.6">
        <circle cx="84" cy="140" r="0.9" />
        <circle cx="96" cy="118" r="0.7" />
        <circle cx="76" cy="156" r="0.8" />
        <circle cx="104" cy="164" r="0.6" />
      </g>
      {/* the near hill the audience sits on */}
      <path d="M-400 240V214Q-150 200 0 206Q200 190 400 208Q600 198 800 214V240Z" fill={c.ground} />
    </svg>
  );
}

/** In front of the posters' feet: the projector on its tripod and the audience on the hill. */
export function MovieSceneFront({ backdrop }: { backdrop: BackdropId }) {
  const c = PALETTE[backdrop];
  return (
    <svg className="scene scene-front movie-scene" {...BOX} aria-hidden="true">
      <g className="ms-projector">
        <path d="M44 184L34 210M48 184V212M52 184L62 210" stroke={c.ground} strokeWidth="2" strokeLinecap="round" />
        <rect x="34" y="170" width="26" height="15" rx="2.5" fill={c.ground} />
        <rect x="58" y="173" width="6" height="7" rx="1" fill={c.ground} />
        <circle cx="40" cy="162" r="7" fill="none" stroke={c.ground} strokeWidth="2.5" />
        <circle cx="54" cy="163" r="6" fill="none" stroke={c.ground} strokeWidth="2.5" />
        <circle cx="63" cy="176.5" r="1.6" fill={c.accent} />
      </g>
      <g className="ms-audience" fill={c.ground} transform="translate(0 -20)">
        {/* a couple on a blanket, and two on their own, seen from behind */}
        <rect x="150" y="226" width="58" height="6" rx="2" fill={c.mid} />
        {[
          [164, 214],
          [180, 212],
          [238, 216],
          [318, 218],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="5.5" />
            <path d={`M${x - 10} ${y + 22}Q${x - 10} ${y + 6} ${x} ${y + 5}Q${x + 10} ${y + 6} ${x + 10} ${y + 22}Z`} />
          </g>
        ))}
      </g>
    </svg>
  );
}
