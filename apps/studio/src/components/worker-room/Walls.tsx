// The two back walls: dark slatted panels with a neon cap, and one line of the workspace's real totals along the top.

import { memo } from "react";
import { iso, line, planeX, planeY, poly, S, Z } from "./iso";
import { D, H, PHONE, W } from "./layout";
import { P } from "./palette";

const T = 0.34;
const TICK_V = (H - PHONE.z1) * Z - 7;

function Panel({ length }: { length: number }) {
  const slats = Array.from({ length: Math.floor(length / 2) - 1 }, (_, i) => (i + 1) * 2 * S);
  return (
    <g>
      <rect x={0} y={0} width={length * S} height={H * Z} fill="url(#wr-wall-fill)" />
      {slats.map((u) => (
        <path key={u} d={`M${u},0 V${H * Z}`} stroke="#262a33" strokeWidth={1} />
      ))}
      <rect x={0} y={H * Z - 5} width={length * S} height={5} fill={P.amber} opacity={0.35} />
    </g>
  );
}

function Ticker({ u, text }: { u: number; text: string }) {
  return (
    <text x={u} y={TICK_V} fontFamily="var(--font-mono)" fontSize={8.4} fontWeight={500} letterSpacing={1.1} fill={P.lilac}>
      {text}
    </text>
  );
}

/** A tall factory window of small panes, with night sky behind it, on a wall plane from u0 to u1 tiles. */
function Window({ u0, u1, z0, z1 }: { u0: number; u1: number; z0: number; z1: number }) {
  const x = u0 * S;
  const w = (u1 - u0) * S;
  const y = (H - z1) * Z;
  const h = (z1 - z0) * Z;
  const cols = Math.max(2, Math.round((u1 - u0) / 1.1));
  const rows = Math.max(3, Math.round((z1 - z0) / 1.1));
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="url(#wr-window-sky)" />
      {Array.from({ length: cols - 1 }, (_, i) => (
        <path key={`c${i}`} d={`M${x + ((i + 1) * w) / cols},${y} V${y + h}`} stroke="#0d0f13" strokeWidth={2} />
      ))}
      {Array.from({ length: rows - 1 }, (_, i) => (
        <path key={`r${i}`} d={`M${x},${y + ((i + 1) * h) / rows} H${x + w}`} stroke="#0d0f13" strokeWidth={2} />
      ))}
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#3a3f4a" strokeWidth={3} />
      <rect x={x - 2} y={y + h} width={w + 4} height={4} fill="#3a3f4a" />
    </g>
  );
}

export const Walls = memo(function Walls({ right, left }: { right: string; left: string }) {
  return (
    <g>
      <path d={poly([iso(0, 0, H), iso(W, 0, H), iso(W, -T, H), iso(-T, -T, H), iso(-T, D, H), iso(0, D, H)])} fill={P.wallCap} />
      <g transform={planeY(0, H)}>
        <Panel length={W} />
        <Window u0={33.4} u1={38.6} z0={1.8} z1={8.0} />
        <Window u0={39.2} u1={44.4} z0={1.8} z1={8.0} />
        <Window u0={45.0} u1={50.2} z0={1.8} z1={8.0} />
        {right ? <Ticker u={PHONE.first * S} text={right} /> : null}
      </g>
      <g transform={planeX(0, D, H)}>
        <Panel length={D} />
        <Window u0={0.6} u1={5.4} z0={1.8} z1={8.0} />
        {left ? <Ticker u={(D - PHONE.first) * S - left.length * 6.2} text={left} /> : null}
      </g>
      <path d={line([iso(0, 0, 0), iso(0, 0, H)])} stroke="#2c1c44" strokeWidth={1.2} />
      <path d={line([iso(0, D, H), iso(0, 0, H), iso(W, 0, H)])} fill="none" stroke={P.pink} strokeWidth={4.5} opacity={0.22} strokeLinejoin="round" />
      <path d={line([iso(0, D, H), iso(0, 0, H), iso(W, 0, H)])} fill="none" stroke={P.pink} strokeWidth={1.5} strokeLinejoin="round" />
    </g>
  );
});
