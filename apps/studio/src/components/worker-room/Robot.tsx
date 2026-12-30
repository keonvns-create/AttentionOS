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

/** Outline ink, so each shell panel reads on its own. */
const INK = "#0b0c10";

/** Chest shell: broad at the shoulders, tapering into the waist. */
const CHEST = "M-6.8,-18.8 Q-6.6,-20.6 -4.4,-20.8 L4.4,-20.8 Q6.6,-20.6 6.8,-18.8 L5.4,-11.4 Q4.8,-9.2 2.8,-8.8 L-2.8,-8.8 Q-4.8,-9.2 -5.4,-11.4 Z";
const CHEST_SHADE = "M1.8,-20.8 L4.4,-20.8 Q6.6,-20.6 6.8,-18.8 L5.4,-11.4 Q4.8,-9.2 2.8,-8.8 L1.8,-8.8 Z";
/** Black waist and hips under the chest. */
const WAIST = "M-3.2,-9.2 L3.2,-9.2 L3.6,-4.2 Q4.6,-3.4 4.8,-1.6 L4.4,0.8 L-4.4,0.8 L-4.8,-1.6 Q-4.6,-3.4 -3.6,-4.2 Z";

function Arm({ side }: { side: "l" | "r" }) {
  const k = side === "l" ? -1 : 1;
  const upper = `M${7.6 * k},-17.6 L${8.8 * k},-12.4`;
  const fore = `M${8.8 * k},-12 L${7.4 * k},-7.6`;
  return (
    <g className={`bot-arm ${side}`}>
      <path d={upper} stroke={INK} strokeWidth={4.1} strokeLinecap="round" />
      <path d={upper} stroke={P.head} strokeWidth={3.1} strokeLinecap="round" />
      <path d={`M${8.1 * k},-16.6 L${8.9 * k},-13.2`} stroke={P.headShade} strokeWidth={1} strokeLinecap="round" opacity={0.8} />
      <ellipse cx={7.4 * k} cy={-18.2} rx={2.9} ry={2.5} fill={P.head} stroke={INK} strokeWidth={0.5} />
      <path d={`M${6 * k},-18.9 Q${7.4 * k},-20.2 ${8.9 * k},-18.6`} stroke={P.headShade} strokeWidth={0.6} fill="none" />
      <circle cx={8.8 * k} cy={-12} r={1.5} fill={P.joint} />
      <path d={fore} stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
      <path d={fore} stroke={P.headShade} strokeWidth={2.6} strokeLinecap="round" />
      <circle className={`bot-hand ${side}`} cx={7.1 * k} cy={-6.8} r={1.6} fill={P.joint} />
      <path d={`M${6.3 * k},-5.6 l${-0.3 * k},1.4 M${7.1 * k},-5.3 l0,1.5 M${7.9 * k},-5.6 l${0.3 * k},1.4`} stroke={P.joint} strokeWidth={0.7} strokeLinecap="round" />
    </g>
  );
}

function Legs({ len }: { len: number }) {
  if (len <= 0.5) return null;
  const knee = len * 0.48;
  return (
    <g className="bot-legs">
      {([-1, 1] as const).map((k) => {
        const thigh = `M${2.5 * k},0 L${2.6 * k},${knee - 1}`;
        const shin = `M${2.6 * k},${knee + 0.6} L${2.5 * k},${len - 1.8}`;
        return (
          <g key={k} className={`bot-leg ${k < 0 ? "l" : "r"}`} style={{ transformOrigin: `${2.5 * k}px 0px` }}>
            <path d={thigh} stroke={INK} strokeWidth={4.6} strokeLinecap="round" />
            <path d={thigh} stroke={P.head} strokeWidth={3.6} strokeLinecap="round" />
            <path d={`M${2.9 * k},0.8 L${3 * k},${knee - 2}`} stroke={P.headShade} strokeWidth={1} opacity={0.8} />
            <circle cx={2.6 * k} cy={knee} r={1.7} fill={P.joint} stroke="#3a3f4a" strokeWidth={0.4} />
            <path d={shin} stroke={INK} strokeWidth={3.9} strokeLinecap="round" />
            <path d={shin} stroke={P.headShade} strokeWidth={2.9} strokeLinecap="round" />
            <path d={`M${2.5 * k - 0.6},${knee + 1.6} L${2.5 * k - 0.6},${len - 3}`} stroke="#fff" strokeWidth={0.5} opacity={0.6} />
            <path d={`M${2.5 * k - 1.8},${len} L${2.5 * k + 2.6},${len} L${2.5 * k + 2},${len - 1.8} L${2.5 * k - 1.3},${len - 1.8} Z`} fill={P.joint} stroke="#3a3f4a" strokeWidth={0.4} />
          </g>
        );
      })}
    </g>
  );
}

/** The floating video timeline a robot holds while it works: clips on two tracks over a sound wave. */
function Timeline() {
  const wave = Array.from({ length: 17 }, (_, i) => {
    const x = -7.6 + i * 0.95;
    const h = 0.4 + Math.abs(Math.sin(i * 1.7)) * 1.1;
    return `M${x.toFixed(2)},${(-3.9 - h).toFixed(2)} L${x.toFixed(2)},${(-3.9 + h).toFixed(2)}`;
  }).join(" ");
  return (
    <g className="bot-timeline" transform="translate(0 6) skewY(-8)">
      <rect x={-9.4} y={-10.4} width={18.8} height={9.2} rx={1.2} fill="#0b1020" fillOpacity={0.82} stroke="#7fd3ff" strokeWidth={0.6} />
      <path d="M-8.4,-9.4 L8.4,-9.4" stroke="#7fd3ff" strokeWidth={0.4} strokeDasharray="0.4 0.9" opacity={0.7} />
      <rect x={-8.2} y={-8.6} width={4.4} height={1.3} rx={0.4} fill="#8b6cff" />
      <rect x={1.6} y={-8.6} width={3.2} height={1.3} rx={0.4} fill="#ff9a4a" />
      <rect x={5.2} y={-8.6} width={3} height={1.3} rx={0.4} fill="#ff9a4a" />
      <rect x={-8.2} y={-6.9} width={5.6} height={1.6} rx={0.4} fill="#4f8dff" />
      <rect x={-2.3} y={-6.9} width={5} height={1.6} rx={0.4} fill="#6aa8ff" />
      <rect x={3} y={-6.9} width={5.2} height={1.6} rx={0.4} fill="#8b6cff" />
      <path d={wave} stroke="#5fe3b0" strokeWidth={0.5} strokeLinecap="round" />
      <path className="bot-playhead" d="M-3,-10 L-3,-1.6" stroke="#fff" strokeWidth={0.5} />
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
      <path d="M-1.8,-23 L1.8,-23 L1.5,-20.4 L-1.5,-20.4 Z" fill={P.joint} />
      <path d="M-1.4,-22.2 L1.4,-22.2 M-1.4,-21.2 L1.4,-21.2" stroke="#3a3f4a" strokeWidth={0.4} />
      <path d="M-6.4,-32.6 Q-6.8,-40 0,-40.2 Q6.8,-40 6.4,-32.6 L5.8,-26.8 Q0,-22.6 -5.8,-26.8 Z" fill={P.head} stroke={INK} strokeWidth={0.6} />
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
      <path d={WAIST} fill={P.joint} stroke="#3a3f4a" strokeWidth={0.4} />
      <path d="M-3.4,-6.4 L3.4,-6.4 M-3.6,-4.4 L3.6,-4.4" stroke="#3a3f4a" strokeWidth={0.7} />
      <path d={CHEST} fill={body} className="bot-torso" stroke={INK} strokeWidth={0.6} />
      <path d={CHEST_SHADE} fill={shade} opacity={0.75} />
      <path d="M-5.2,-16.2 Q0,-14.6 5.2,-16.2" stroke={P.headShade} strokeWidth={0.6} fill="none" />
      <path d="M-4.2,-12.4 Q0,-11.2 4.2,-12.4" stroke={P.headShade} strokeWidth={0.5} fill="none" opacity={0.8} />
      <path d="M-4.4,-20.2 Q-5.6,-15 -4,-9.6 M4.4,-20.2 Q5.6,-15 4,-9.6" stroke="#fff" strokeWidth={0.5} fill="none" opacity={0.5} />
      {chief && <path d="M-6.6,-18.4 L6.6,-14.6 L6.3,-12.6 L-6.3,-16.4 Z" fill={P.magenta} />}
      <rect className="bot-chest" x={-2.6} y={-14.6} width={5.2} height={1.3} rx={0.65} />
      <Arm side="r" />
      {!chief && <Timeline />}
      <Head chief={chief} />
    </g>
  );
}

/** Where the robot art lives: sprite sheets rendered from the 3D robot (scripts/robot-sprites), 12 frames each. */
export const ROBOT_ART = "/robots";
export type Sheet = "idle" | "work" | "walk-down" | "walk-up";
const FRAMES = 12;
/** One frame, in drawing units; the art is rendered at twice this. Feet sit at (FEET_X, FEET_Y). */
const FRAME_W = 100;
const FRAME_H = 150;
const FEET_X = 50;
const FEET_Y = 135;
/** Height of the robot's head top and hands above its feet, in drawing units at scale 1. */
export const SPRITE_HEAD = 104;
export const SPRITE_HANDS = 52;

/** One looping animation of the 3D robot, feet at the origin. */
export function Sprite({ sheet, scale = 1, flip = false, dur }: { sheet: Sheet; scale?: number; flip?: boolean; dur: number }) {
  return (
    <g transform={`scale(${flip ? -scale : scale} ${scale}) translate(${-FEET_X} ${-FEET_Y})`}>
      <svg x={0} y={0} width={FRAME_W} height={FRAME_H} viewBox={`0 0 ${FRAME_W * 2} ${FRAME_H * 2}`} overflow="hidden">
        <image href={`${ROBOT_ART}/${sheet}.png`} x={0} y={0} width={FRAME_W * 2 * FRAMES} height={FRAME_H * 2} className="bot-sprite" style={{ animationDuration: `${dur}s` }} />
      </svg>
    </g>
  );
}

/** A robot standing at its station. (x, y, z) is the hip point; legs reach down to `floor` (z). */
export const Robot = memo(function Robot({
  x, y, z, scale, status, dir, tint, chief = false, breath = 0, floor,
}: { x: number; y: number; z: number; scale: number; status: DeskStatus; dir: Dir; tint: string; chief?: boolean; breath?: number; floor?: number }) {
  const [fx, fy] = iso(x, y, floor ?? z - 1);
  const k = (scale / 2.05) * 1.1;
  const working = status === "work" || status === "send";
  return (
    <g transform={`translate(${fx.toFixed(2)} ${fy.toFixed(2)})`}>
      <g className={`bot st-${status} dir-${dir}${chief ? " is-chief" : ""}`} style={{ "--tint": tint, "--breath": `${-breath}s` } as CSSProperties}>
        <g className="bot-body" style={{ animationDelay: `${-breath}s` }}>
          <Sprite sheet={working ? "work" : "idle"} scale={k} dur={working ? 1.6 : 4.2} />
        </g>
        <g transform={`translate(0 ${(-SPRITE_HANDS * k).toFixed(1)}) scale(${(k * 1.3).toFixed(2)})`}>{!chief && <Timeline />}</g>
        <g transform={`translate(0 ${(-SPRITE_HEAD * k).toFixed(1)}) scale(${(k * 1.6).toFixed(2)})`}>
          <g className="bot-globe">
            <circle cx={0} cy={-6} r={6.5} fill="url(#wr-orb-glow)" />
            <circle cx={0} cy={-6} r={3.6} fill="url(#wr-orb)" />
            <path d="M-2.4,-7 Q0,-9.6 2.6,-6.2" stroke="#fff" strokeWidth={0.7} fill="none" opacity={0.7} strokeLinecap="round" />
          </g>
          {chief && <ellipse className="bot-crown" cx={0} cy={-2} rx={9} ry={2.4} fill="none" stroke={P.pink} strokeWidth={1.3} />}
        </g>
      </g>
    </g>
  );
});
