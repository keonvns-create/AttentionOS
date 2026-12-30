// A sleek humanoid robot, our own design: smooth white shell panels over black joints, a narrow black waist, and a
// rounded helmet whose whole front is a glossy black face with a soft eye glow. Its state shows on its body, not in
// words: hands work the console while it works, the eyes, chest light and antenna light glow, and it turns toward the
// next station while it hands work off. Waiting robots glow amber and look up; idle robots power down and breathe
// slowly. Motion is driven by classes in worker-room.css. Robots stand: legs reach from the hips down to `floor`.

import { memo, type CSSProperties } from "react";
import { iso, Z } from "./iso";
import { P } from "./palette";
import type { DeskStatus } from "./types";

export type Dir = "l" | "r" | "0";

/** Chest shell: broad at the shoulders, tapering into the waist. */
const CHEST = "M-6.8,-18.8 Q-6.6,-20.6 -4.4,-20.8 L4.4,-20.8 Q6.6,-20.6 6.8,-18.8 L5.4,-11.4 Q4.8,-9.2 2.8,-8.8 L-2.8,-8.8 Q-4.8,-9.2 -5.4,-11.4 Z";
const CHEST_SHADE = "M1.8,-20.8 L4.4,-20.8 Q6.6,-20.6 6.8,-18.8 L5.4,-11.4 Q4.8,-9.2 2.8,-8.8 L1.8,-8.8 Z";
/** Black waist and hips under the chest. */
const WAIST = "M-3.2,-9.2 L3.2,-9.2 L3.6,-4.2 Q4.6,-3.4 4.8,-1.6 L4.4,0.8 L-4.4,0.8 L-4.8,-1.6 Q-4.6,-3.4 -3.6,-4.2 Z";

function Arm({ side }: { side: "l" | "r" }) {
  const k = side === "l" ? -1 : 1;
  return (
    <g className={`bot-arm ${side}`}>
      <circle cx={7.4 * k} cy={-18} r={2.6} fill={P.head} />
      <path d={`M${7.6 * k},-17.6 L${8.8 * k},-12.4`} stroke={P.head} strokeWidth={3.1} strokeLinecap="round" />
      <circle cx={8.8 * k} cy={-12} r={1.4} fill={P.joint} />
      <path d={`M${8.8 * k},-12 L${7.4 * k},-7.6`} stroke={P.headShade} strokeWidth={2.7} strokeLinecap="round" />
      <circle className={`bot-hand ${side}`} cx={7.1 * k} cy={-6.8} r={1.5} fill={P.joint} />
    </g>
  );
}

function Legs({ len }: { len: number }) {
  if (len <= 0.5) return null;
  const knee = len * 0.48;
  return (
    <g className="bot-legs">
      {([-1, 1] as const).map((k) => (
        <g key={k} className={`bot-leg ${k < 0 ? "l" : "r"}`} style={{ transformOrigin: `${2.5 * k}px 0px` }}>
          <path d={`M${2.5 * k},0 L${2.6 * k},${knee - 1}`} stroke={P.head} strokeWidth={3.6} strokeLinecap="round" />
          <circle cx={2.6 * k} cy={knee} r={1.5} fill={P.joint} />
          <path d={`M${2.6 * k},${knee + 0.6} L${2.5 * k},${len - 1.8}`} stroke={P.headShade} strokeWidth={2.9} strokeLinecap="round" />
          <path d={`M${2.5 * k - 1.6},${len} L${2.5 * k + 2.4},${len} L${2.5 * k + 1.8},${len - 1.6} L${2.5 * k - 1.2},${len - 1.6} Z`} fill={P.joint} />
        </g>
      ))}
    </g>
  );
}

function Face() {
  return (
    <g className="bot-face">
      <path d="M-5.4,-33.2 Q-5.6,-37.4 0,-37.6 Q5.6,-37.4 5.4,-33.2 L4.8,-27.6 Q0,-25.2 -4.8,-27.6 Z" fill={P.visor} />
      <path d="M-4,-36.2 Q0,-37 3,-36.2" stroke="#fff" strokeWidth={0.8} opacity={0.4} fill="none" strokeLinecap="round" />
      <g className="bot-eyes">
        <rect className="bot-eye" x={-3.8} y={-32.8} width={2.8} height={1.3} rx={0.65} />
        <rect className="bot-eye" x={1} y={-32.8} width={2.8} height={1.3} rx={0.65} />
      </g>
      <path className="bot-smile" d="M-1.8,-29.6 q1.8,0.9 3.6,0" fill="none" strokeWidth={0.8} strokeLinecap="round" />
    </g>
  );
}

function Head({ chief }: { chief: boolean }) {
  return (
    <g className="bot-head">
      <path d="M-1.6,-22.8 L1.6,-22.8 L1.3,-20.4 L-1.3,-20.4 Z" fill={P.joint} />
      <path d="M-6.4,-32.6 Q-6.8,-40 0,-40.2 Q6.8,-40 6.4,-32.6 L5.8,-26.8 Q0,-22.6 -5.8,-26.8 Z" fill={P.head} />
      <path d="M2.4,-40 Q6.8,-39.2 6.4,-32.6 L5.8,-26.8 Q4.2,-25.6 2.6,-24.9 Q5,-32 2.4,-40 Z" fill={P.headShade} opacity={0.7} />
      <rect x={-7.4} y={-33.6} width={1.4} height={4} rx={0.7} className="bot-ear" />
      <rect x={6} y={-33.6} width={1.4} height={4} rx={0.7} className="bot-ear" />
      <Face />
      <ellipse cx={-2.8} cy={-38.8} rx={2.2} ry={0.7} fill="#fff" opacity={0.85} />
      <circle className="bot-halo" cx={0} cy={-43} r={6} style={{ transformOrigin: "0px -43px" }} />
      <circle className="bot-orb" cx={0} cy={-42} r={1.2} />
      <g className="bot-globe">
        <circle cx={0} cy={-52} r={6.5} fill="url(#wr-orb-glow)" />
        <circle cx={0} cy={-52} r={3.6} fill="url(#wr-orb)" />
        <path d="M-2.4,-53 Q0,-55.6 2.6,-52.2" stroke="#fff" strokeWidth={0.7} fill="none" opacity={0.7} strokeLinecap="round" />
      </g>
      {chief && <ellipse className="bot-crown" cx={0} cy={-46.4} rx={9} ry={2.4} fill="none" stroke={P.pink} strokeWidth={1.3} />}
    </g>
  );
}

/** One humanoid robot drawn at the origin, hips at (0, 0), feet `legs` units below. Used at stations and walking. */
export function Humanoid({ body, shade, chief, legs }: { body: string; shade: string; chief: boolean; legs: number }) {
  return (
    <g className="bot-lean">
      <Legs len={legs} />
      <Arm side="l" />
      <path d={WAIST} fill={P.joint} />
      <path d="M-3.4,-6.4 L3.4,-6.4 M-3.6,-4.4 L3.6,-4.4" stroke="#3a3f4a" strokeWidth={0.7} />
      <path d={CHEST} fill={body} className="bot-torso" />
      <path d={CHEST_SHADE} fill={shade} opacity={0.75} />
      <path d="M0,-20.4 L0,-9.4" stroke={P.joint} strokeWidth={0.6} opacity={0.35} />
      {chief && <path d="M-6.6,-18.4 L6.6,-14.6 L6.3,-12.6 L-6.3,-16.4 Z" fill={P.magenta} />}
      <rect className="bot-chest" x={-2.6} y={-14.6} width={5.2} height={1.3} rx={0.65} />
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
