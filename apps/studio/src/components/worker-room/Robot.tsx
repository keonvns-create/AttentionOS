// A factory robot, our own drawing: a boxy white head with a black screen for a face and two glowing eyes, a white
// body in black work overalls, gripper hands and chunky boots. Its state shows on its body, not in words: hands work
// the console while it works, the eyes, chest light and antenna light glow, and it turns toward the next station while
// it hands work off. Waiting robots glow amber and look up; idle robots power down and breathe slowly. Motion is
// driven by classes in worker-room.css. Robots stand: legs reach from the hips down to `floor`.

import { memo, type CSSProperties } from "react";
import { iso, Z } from "./iso";
import { P } from "./palette";
import type { DeskStatus } from "./types";

export type Dir = "l" | "r" | "0";

const TORSO = "M-7.2,-18.6 Q-7.2,-20.2 -5.4,-20.2 L5.4,-20.2 Q7.2,-20.2 7.2,-18.6 L6.6,-4.6 Q6.4,-2.6 4.6,-2.6 L-4.6,-2.6 Q-6.4,-2.6 -6.6,-4.6 Z";
const TORSO_SHADE = "M2.2,-20.2 L5.4,-20.2 Q7.2,-20.2 7.2,-18.6 L6.6,-4.6 Q6.4,-2.6 4.6,-2.6 L2.2,-2.6 Z";
/** The overalls: a bib over the belly and two straps up to the shoulders. */
const BIB = "M-5,-13.6 L5,-13.6 L5.6,-2.6 L-5.6,-2.6 Z";
const STRAPS = "M-5.6,-20 L-4.2,-13.6 M5.6,-20 L4.2,-13.6";

function Arm({ side }: { side: "l" | "r" }) {
  const k = side === "l" ? -1 : 1;
  return (
    <g className={`bot-arm ${side}`}>
      <circle cx={8 * k} cy={-16.8} r={2.5} fill={P.joint} />
      <path d={`M${8.2 * k},-16.6 L${9.4 * k},-11}`} stroke={P.head} strokeWidth={3.8} strokeLinecap="round" />
      <circle cx={9.4 * k} cy={-10.8} r={1.5} fill={P.joint} />
      <path d={`M${9.4 * k},-10.8 L${7.4 * k},-7}`} stroke={P.headShade} strokeWidth={3.2} strokeLinecap="round" />
      <circle className={`bot-hand ${side}`} cx={7 * k} cy={-6.4} r={1.8} fill={P.joint} />
      <path d={`M${5.9 * k},-5.6 l${-0.6 * k},2 M${7 * k},-5 l0,2.2 M${8.1 * k},-5.6 l${0.6 * k},2`} stroke={P.joint} strokeWidth={0.9} strokeLinecap="round" />
    </g>
  );
}

function Legs({ len }: { len: number }) {
  if (len <= 0.5) return null;
  const knee = len * 0.5;
  return (
    <g className="bot-legs">
      {([-1, 1] as const).map((k) => (
        <g key={k} className={`bot-leg ${k < 0 ? "l" : "r"}`} style={{ transformOrigin: `${2.8 * k}px 0px` }}>
          <path d={`M${2.8 * k},-0.4 L${2.9 * k},${knee}`} stroke={P.overalls} strokeWidth={4.2} strokeLinecap="round" />
          <circle cx={2.9 * k} cy={knee} r={1.7} fill={P.joint} />
          <path d={`M${2.9 * k},${knee} L${2.8 * k},${len - 2.4}`} stroke={P.head} strokeWidth={3.4} strokeLinecap="round" />
          <path d={`M${2.8 * k - 2.4},${len} L${2.8 * k + 3},${len} L${2.8 * k + 2.6},${len - 3} L${2.8 * k - 2},${len - 3} Z`} fill={P.boot} />
          <path d={`M${2.8 * k - 2.4},${len - 0.5} L${2.8 * k + 3},${len - 0.5}`} stroke={P.hazard} strokeWidth={0.8} opacity={0.8} />
        </g>
      ))}
      <path d="M-5.4,-2.8 L5.4,-2.8 L4.4,1.4 L-4.4,1.4 Z" fill={P.overalls} />
    </g>
  );
}

function Face() {
  return (
    <g className="bot-face">
      <rect x={-6.1} y={-35.6} width={12.2} height={9.8} rx={1.8} fill={P.visor} />
      <path d="M-5,-34.6 L3.6,-34.6" stroke="#fff" strokeWidth={0.7} opacity={0.3} strokeLinecap="round" />
      <g className="bot-eyes">
        <rect className="bot-eye" x={-4.4} y={-32.6} width={3} height={2.8} rx={1.2} />
        <rect className="bot-eye" x={1.4} y={-32.6} width={3} height={2.8} rx={1.2} />
      </g>
      <path className="bot-smile" d="M-2.4,-28.2 q2.4,1.3 4.8,0" fill="none" strokeWidth={0.9} strokeLinecap="round" />
    </g>
  );
}

function Head({ chief }: { chief: boolean }) {
  return (
    <g className="bot-head">
      <path d="M-1.8,-22.2 L1.8,-22.2 L1.5,-20 L-1.5,-20 Z" fill={P.joint} />
      <rect x={-7.8} y={-38} width={15.6} height={15.8} rx={2.6} fill={P.head} />
      <path d="M3.6,-38 L5.2,-38 Q7.8,-38 7.8,-35.4 L7.8,-24.8 Q7.8,-22.2 5.2,-22.2 L3.6,-22.2 Z" fill={P.headShade} opacity={0.7} />
      <rect x={-9} y={-33.2} width={1.6} height={5} rx={0.6} className="bot-ear" />
      <rect x={7.4} y={-33.2} width={1.6} height={5} rx={0.6} className="bot-ear" />
      <Face />
      <path d="M-5.6,-37 L-1,-37" stroke="#fff" strokeWidth={1.1} opacity={0.8} strokeLinecap="round" />
      <path d="M0,-38 L0,-39.6" stroke={P.joint} strokeWidth={1.1} />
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
      <path d={BIB} fill={P.overalls} />
      <path d={STRAPS} stroke={P.overalls} strokeWidth={1.8} strokeLinecap="round" />
      <circle cx={-4.2} cy={-13} r={0.8} fill={P.hazard} />
      <circle cx={4.2} cy={-13} r={0.8} fill={P.hazard} />
      {chief && <path d="M-6.8,-19 L6.8,-15.2 L6.6,-13.4 L-6.6,-17.2 Z" fill={P.magenta} />}
      <rect className="bot-chest" x={-2.6} y={-10.2} width={5.2} height={1.4} rx={0.7} />
      <path d="M-3.4,-6.4 L3.4,-6.4" stroke="#2c3038" strokeWidth={0.9} />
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
