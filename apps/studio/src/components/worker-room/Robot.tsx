// A humanoid factory robot, our own design: pearl-white panels over graphite joints, a glossy black face shield
// with a light bar for eyes. Its state shows on its body, not in words: hands work the console while it works, the
// eye bar, chest strip and status light glow, and it turns toward the next station while it hands work off. Waiting
// robots glow amber and look up; idle robots power down and breathe slowly. Motion is driven by classes in
// worker-room.css. Robots stand: legs reach from the hips down to `floor`.

import { memo, type CSSProperties } from "react";
import { iso, Z } from "./iso";
import { P } from "./palette";
import type { DeskStatus } from "./types";

export type Dir = "l" | "r" | "0";

const TORSO = "M-7.4,-17.4 Q-7.6,-19.6 -5.2,-20 L5.2,-20 Q7.6,-19.6 7.4,-17.4 L5.6,-6.2 Q5.2,-3.2 3.6,-2.6 L-3.6,-2.6 Q-5.2,-3.2 -5.6,-6.2 Z";
const TORSO_SHADE = "M1.4,-20 L5.2,-20 Q7.6,-19.6 7.4,-17.4 L5.6,-6.2 Q5.2,-3.2 3.6,-2.6 L1.4,-2.6 Z";

function Arm({ side }: { side: "l" | "r" }) {
  const k = side === "l" ? -1 : 1;
  return (
    <g className={`bot-arm ${side}`}>
      <circle cx={8 * k} cy={-16} r={2.4} fill={P.joint} />
      <path d={`M${8 * k},-16 L${9.4 * k},-10.6`} stroke={P.head} strokeWidth={3.4} strokeLinecap="round" />
      <circle cx={9.4 * k} cy={-10.4} r={1.5} fill={P.joint} />
      <path d={`M${9.4 * k},-10.4 L${7.2 * k},-6.6`} stroke={P.headShade} strokeWidth={2.9} strokeLinecap="round" />
      <circle className={`bot-hand ${side}`} cx={6.9 * k} cy={-6.2} r={1.9} fill={P.joint} />
    </g>
  );
}

function Legs({ len }: { len: number }) {
  if (len <= 0.5) return null;
  const knee = len * 0.52;
  return (
    <g className="bot-legs">
      {([-1, 1] as const).map((k) => (
        <g key={k} className={`bot-leg ${k < 0 ? "l" : "r"}`} style={{ transformOrigin: `${2.7 * k}px 0px` }}>
          <path d={`M${2.7 * k},-0.4 L${2.9 * k},${knee}`} stroke={P.head} strokeWidth={3.6} strokeLinecap="round" />
          <circle cx={2.9 * k} cy={knee} r={1.6} fill={P.joint} />
          <path d={`M${2.9 * k},${knee} L${2.8 * k},${len - 1.4}`} stroke={P.headShade} strokeWidth={3} strokeLinecap="round" />
          <path d={`M${2.8 * k - 1.9},${len} L${2.8 * k + 2.3},${len} L${2.8 * k + 2.1},${len - 1.8} L${2.8 * k - 1.6},${len - 1.8} Z`} fill={P.joint} />
        </g>
      ))}
      <path d="M-4.4,-2.8 L4.4,-2.8 L3.4,1 L-3.4,1 Z" fill={P.joint} />
    </g>
  );
}

function Face() {
  return (
    <g className="bot-face">
      <path d="M-6.2,-31.2 Q-6.4,-35.4 0,-35.6 Q6.4,-35.4 6.2,-31.2 L5.4,-26.6 Q0,-24.6 -5.4,-26.6 Z" fill={P.visor} />
      <path d="M-4.6,-34.6 Q0,-35.2 3.4,-34.4" stroke="#fff" strokeWidth={0.8} opacity={0.35} fill="none" strokeLinecap="round" />
      <g className="bot-eyes">
        <rect className="bot-eye" x={-4.6} y={-31.4} width={3.6} height={1.5} rx={0.75} />
        <rect className="bot-eye" x={1} y={-31.4} width={3.6} height={1.5} rx={0.75} />
      </g>
      <path className="bot-smile" d="M-3,-28.6 q3,1.6 6,0" fill="none" strokeWidth={1} strokeLinecap="round" />
    </g>
  );
}

function Head({ chief }: { chief: boolean }) {
  return (
    <g className="bot-head">
      <path d="M-1.6,-21.4 L1.6,-21.4 L1.3,-19.6 L-1.3,-19.6 Z" fill={P.joint} />
      <path d="M-7.2,-31 Q-7.4,-38.6 0,-38.8 Q7.4,-38.6 7.2,-31 L6.4,-25 Q0,-21.6 -6.4,-25 Z" fill={P.head} />
      <path d="M2.2,-38.6 Q7.4,-37.8 7.2,-31 L6.4,-25 Q4.6,-23.6 2.6,-22.9 Q5.6,-30.4 2.2,-38.6 Z" fill={P.headShade} opacity={0.7} />
      <rect x={-8.4} y={-32.2} width={1.8} height={4.4} rx={0.9} className="bot-ear" />
      <rect x={6.6} y={-32.2} width={1.8} height={4.4} rx={0.9} className="bot-ear" />
      <Face />
      <ellipse cx={-3.4} cy={-37.4} rx={2.6} ry={0.8} fill="#fff" opacity={0.85} />
      <circle className="bot-halo" cx={0} cy={-41.6} r={6} style={{ transformOrigin: "0px -41.6px" }} />
      <circle className="bot-orb" cx={0} cy={-40.4} r={1.3} />
      {chief && <ellipse className="bot-crown" cx={0} cy={-45} rx={9} ry={2.4} fill="none" stroke={P.pink} strokeWidth={1.3} />}
    </g>
  );
}

/** One humanoid robot drawn at the origin, hips at (0, 0), feet `legs` units below. Used at stations and walking. */
export function Humanoid({ body, shade, chief, legs }: { body: string; shade: string; chief: boolean; legs: number }) {
  return (
    <g className="bot-lean">
      <Legs len={legs} />
      <Arm side="l" />
      <path d={TORSO} fill={body} className="bot-torso" />
      <path d={TORSO_SHADE} fill={shade} opacity={0.75} />
      <path d="M-0.5,-19.4 L0.5,-19.4 L0.4,-3.6 L-0.4,-3.6 Z" fill={P.joint} opacity={0.55} />
      {chief && <path d="M-6.8,-16.4 L6.8,-12.6 L6.5,-10.2 L-6.5,-14 Z" fill={P.magenta} />}
      <rect x={-3.8} y={chief ? -8.6 : -14.4} width={7.6} height={2.6} rx={1.3} fill={P.visor} opacity={0.6} />
      <rect className="bot-chest" x={-3} y={chief ? -8 : -13.8} width={6} height={1.4} rx={0.7} />
      <Arm side="r" />
      <Head chief={chief} />
    </g>
  );
}

/** A robot standing at its station. (x, y, z) is the hip point; legs reach down to `floor` (z). */
export const Robot = memo(function Robot({
  x, y, z, scale, status, dir, tint, chief = false, breath = 0, floor,
}: { x: number; y: number; z: number; scale: number; status: DeskStatus; dir: Dir; tint: string; chief?: boolean; breath?: number; floor?: number }) {
  const [sx, sy] = iso(x, y, z);
  const legs = floor === undefined ? 0 : ((z - floor) * Z) / scale;
  return (
    <g transform={`translate(${sx.toFixed(2)} ${sy.toFixed(2)}) scale(${scale})`}>
      <g className={`bot st-${status} dir-${dir}${chief ? " is-chief" : ""}`} style={{ "--tint": tint, "--breath": `${-breath}s` } as CSSProperties}>
        <Humanoid body={chief ? "#fbf8ff" : P.body} shade={chief ? "#d9cdf7" : P.bodyShade} chief={chief} legs={legs} />
      </g>
    </g>
  );
});
