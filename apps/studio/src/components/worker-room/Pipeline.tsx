// The content pipeline: one raised conveyor that runs past the content stations in order (01 Research, 02 Planning,
// 03 Scripting, 04 Editing, 05 Publishing) and ends at the schedule board. Each piece of content rides it as a phone
// card that takes the colour of the last station it passed. The belt sits on steel legs above the floor belts, so the
// team belts run underneath it to the Brand Brain.

import { memo, useEffect, useRef } from "react";
import { TEAMS, type TeamId } from "./cast";
import type { Clock } from "./clock";
import { iso, line, planeY, poly, type Pt } from "./iso";
import { alongPath, pathLength } from "./layout";
import { P } from "./palette";

type Floor = readonly [number, number];

/** The belt's centre line, in floor tiles, from the idea hopper to the schedule board. */
export const PIPE: readonly Floor[] = [
  [9.6, 8.9],
  [34.6, 8.9],
  [34.6, 29.6],
  [29.2, 35.0],
  [9.8, 35.0],
  [9.8, 36.8],
];

/** The content stations in belt order, each with the belt point it serves. */
export const PIPE_STAGES: readonly { team: TeamId; n: string; at: Floor }[] = [
  { team: "research", n: "01", at: [14.8, 8.9] },
  { team: "planning", n: "02", at: [27.8, 8.9] },
  { team: "scripting", n: "03", at: [34.6, 15.7] },
  { team: "editing", n: "04", at: [32.4, 31.8] },
  { team: "publishing", n: "05", at: [17, 35.0] },
];

/** The pipeline number painted on a content station's bay, or undefined for a side bay. */
export const stageNumber = (team: TeamId): string | undefined => PIPE_STAGES.find((s) => s.team === team)?.n;

const BZ = 1.2;
const HALF = 0.68;
const SKIRT = 0.36;
const RAIL = 0.24;
const LEN = pathLength(PIPE);
const CARDS = 22;
const GAP = LEN / CARDS;
/** Tiles per second. */
const SPEED = 0.55;

/** How far along the belt a floor point is: the distance to the nearest point of the path. */
function distanceAt(p: Floor): number {
  let best = 0;
  let bestD = Infinity;
  let run = 0;
  for (let i = 1; i < PIPE.length; i++) {
    const a = PIPE[i - 1]!;
    const b = PIPE[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (seg * seg)));
    const d = Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
    if (d < bestD) {
      bestD = d;
      best = run + seg * t;
    }
    run += seg;
  }
  return best;
}

const STAGE_AT = PIPE_STAGES.map((s) => ({ ...s, d: distanceAt(s.at), tint: TEAMS.find((t) => t.id === s.team)?.tint ?? P.lilac }));

const tintAt = (d: number): string => {
  let tint = "#e8eaf0";
  for (const s of STAGE_AT) if (d >= s.d) tint = s.tint;
  return tint;
};

/** The segment's side that faces the viewer, as a unit floor vector. */
function facing(a: Floor, b: Floor): Floor {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (nx + ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

function Segment({ a, b }: { a: Floor; b: Floor }) {
  const [nx, ny] = facing(a, b);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  // Run each piece half a belt past its ends so the corners close.
  const ex = (dx / len) * HALF;
  const ey = (dy / len) * HALF;
  const a0: Floor = [a[0] - ex, a[1] - ey];
  const b0: Floor = [b[0] + ex, b[1] + ey];
  const off = (p: Floor, k: number, z: number): Pt => iso(p[0] + nx * HALF * k, p[1] + ny * HALF * k, z);
  const legs = Array.from({ length: Math.floor(len / 3) + 1 }, (_, i) => {
    const t = Math.min(1, (i * 3) / len);
    return [a[0] + dx * t, a[1] + dy * t] as Floor;
  });
  return (
    <g>
      {legs.map((p, i) => (
        <g key={i}>
          <path d={line([off(p, -0.8, 0), off(p, -0.8, BZ - SKIRT)])} stroke={P.rail} strokeWidth={2.2} />
          <path d={line([off(p, 0.8, 0), off(p, 0.8, BZ - SKIRT)])} stroke={P.rail} strokeWidth={2.2} />
          <path d={line([off(p, 0.8, BZ - SKIRT - 0.35), off(p, -0.8, BZ - SKIRT - 0.35)])} stroke={P.rail} strokeWidth={1.2} opacity={0.7} />
        </g>
      ))}
      <path d={poly([off(a0, 1, BZ), off(b0, 1, BZ), off(b0, 1, BZ - SKIRT), off(a0, 1, BZ - SKIRT)])} fill="#3a3f4a" />
      <path d={line([off(a0, 1, BZ - 0.02), off(b0, 1, BZ - 0.02)])} stroke={P.hazard} strokeWidth={2.4} strokeDasharray="7 6" opacity={0.9} />
      <path d={poly([off(a0, -1, BZ), off(b0, -1, BZ), off(b0, 1, BZ), off(a0, 1, BZ)])} fill="#2a2e37" stroke="#4b515e" strokeWidth={1} />
      <path d={line([off(a0, 0, BZ), off(b0, 0, BZ)])} stroke="#454b57" strokeWidth={13} strokeDasharray="2 6" className="wr-pipe-rollers" />
      <path d={line([off(a0, -1, BZ + RAIL), off(b0, -1, BZ + RAIL)])} stroke="#8a909c" strokeWidth={1.2} />
    </g>
  );
}

function FrontRails() {
  return (
    <g>
      {PIPE.slice(1).map((b, i) => {
        const a = PIPE[i]!;
        const [nx, ny] = facing(a, b);
        const p = (q: Floor): Pt => iso(q[0] + nx * HALF, q[1] + ny * HALF, BZ + RAIL);
        return <path key={i} d={line([p(a), p(b)])} stroke="#a4aab6" strokeWidth={1.3} />;
      })}
    </g>
  );
}

/** A number plate on the belt's side at each station. */
function Plates() {
  return (
    <g>
      {STAGE_AT.map((s) => {
        const [x, y] = iso(s.at[0], s.at[1], BZ);
        return (
          <g key={s.n} transform={`translate(${x.toFixed(1)} ${(y - 44).toFixed(1)}) scale(1.5)`}>
            <rect x={-11} y={-7} width={22} height={13} rx={2} fill="#0c0d10" stroke={s.tint} strokeWidth={1.2} />
            <text x={0} y={3} fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={700} fill={P.hazard} textAnchor="middle">
              {s.n}
            </text>
            <path d="M0,6 L0,22" stroke={P.rail} strokeWidth={1} />
          </g>
        );
      })}
    </g>
  );
}

/** The hopper where new ideas drop onto the belt. */
function Hopper() {
  const [x, y] = PIPE[0]!;
  const top = [iso(x - 1.1, y - 1.1, BZ + 1.5), iso(x + 0.9, y - 1.1, BZ + 1.5), iso(x + 0.9, y + 0.9, BZ + 1.5), iso(x - 1.1, y + 0.9, BZ + 1.5)];
  const low = [iso(x - 0.6, y - 0.6, BZ + 0.3), iso(x + 0.4, y - 0.6, BZ + 0.3), iso(x + 0.4, y + 0.4, BZ + 0.3), iso(x - 0.6, y + 0.4, BZ + 0.3)];
  return (
    <g>
      <path d={poly([top[1]!, top[2]!, low[2]!, low[1]!])} fill="#2a2e37" />
      <path d={poly([top[2]!, top[3]!, low[3]!, low[2]!])} fill="#353a45" />
      <path d={poly(top)} fill="#17191e" stroke={P.hazard} strokeWidth={1.2} />
      <text x={top[3]![0] + 2} y={top[3]![1] + 20} fontFamily="var(--font-mono)" fontSize={7.5} fontWeight={700} letterSpacing={1.4} fill={P.hazard}>
        IDEAS IN
      </text>
    </g>
  );
}

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The schedule board at the end of the line, where approved content waits for its posting slot. */
function ScheduleBoard({ filled }: { filled: number }) {
  const x0 = 3.6;
  const w = 7.6;
  const y = 38.9;
  const top = 4.6;
  const legs = [x0 + 0.6, x0 + w - 0.6];
  const cell = (w * 24 - 24) / 7;
  return (
    <g>
      {legs.map((lx) => (
        <path key={lx} d={line([iso(lx, y, 0), iso(lx, y, 1.2)])} stroke={P.rail} strokeWidth={3} />
      ))}
      <g transform={planeY(y, top)}>
        <rect x={x0 * 24} y={0} width={w * 24} height={3.4 * 27.7} rx={3} fill="#111318" stroke={P.rail} strokeWidth={2} />
        <rect x={x0 * 24} y={0} width={w * 24} height={14} rx={3} fill={P.hazard} />
        <text x={x0 * 24 + 8} y={10.4} fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={800} letterSpacing={2} fill="#111318">
          06 · SCHEDULE
        </text>
        {DAYS.map((d, i) => (
          <text key={i} x={x0 * 24 + 12 + i * cell + cell / 2} y={25} fontFamily="var(--font-mono)" fontSize={7} fill="#9aa0ac" textAnchor="middle">
            {d}
          </text>
        ))}
        {Array.from({ length: 21 }, (_, k) => {
          const col = k % 7;
          const row = Math.floor(k / 7);
          const on = k < filled;
          const tint = TEAMS[(k * 3) % TEAMS.length]!.tint;
          return (
            <rect
              key={k}
              x={x0 * 24 + 12 + col * cell + 2}
              y={30 + row * 20}
              width={cell - 4}
              height={16}
              rx={2}
              fill={on ? tint : "#1c1f26"}
              opacity={on ? 0.85 : 1}
              stroke="#2a2e37"
              strokeWidth={0.8}
            />
          );
        })}
      </g>
    </g>
  );
}

/** The belt's moving phone cards, placed every frame from the shared clock. */
const Cards = memo(function Cards({ clock, still }: { clock: Clock; still: boolean }) {
  const refs = useRef<(SVGGElement | null)[]>([]);
  const screens = useRef<(SVGRectElement | null)[]>([]);
  const place = (t: number) => {
    const shift = still ? 0 : ((t / 1000) * SPEED) % LEN;
    for (let i = 0; i < CARDS; i++) {
      const d = (i * GAP + shift) % LEN;
      const { at } = alongPath(PIPE, d);
      const [x, y] = iso(at[0], at[1], BZ);
      refs.current[i]?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      screens.current[i]?.setAttribute("fill", tintAt(d));
      const g = refs.current[i];
      if (g) g.style.opacity = String(Math.min(1, d / 1.2, (LEN - d) / 1.2));
    }
  };
  useEffect(() => {
    place(clock.now());
    if (still) return;
    return clock.subscribe(place);
    // The clock and stillness are fixed for the room's life.
  }, []);
  return (
    <g pointerEvents="none">
      {Array.from({ length: CARDS }, (_, i) => {
        const d = i * GAP;
        const { at } = alongPath(PIPE, d);
        const [x, y] = iso(at[0], at[1], BZ);
        return (
          <g key={i} ref={(el) => void (refs.current[i] = el)} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <g transform="scale(1.6)">
            <ellipse cx={0} cy={0} rx={6} ry={2.2} fill="#000" opacity={0.35} />
            <rect x={-4.6} y={-15.6} width={9.2} height={15} rx={1.6} fill="#0c0d10" stroke="#3b404b" strokeWidth={0.6} />
            <rect ref={(el) => void (screens.current[i] = el)} x={-3.6} y={-14.4} width={7.2} height={10.4} rx={0.8} fill={tintAt(d)} opacity={0.9} />
            <path d="M-2.4,-11.8 L1.2,-11.8 M-2.4,-9.8 L2.2,-9.8" stroke="#0c0d10" strokeWidth={0.8} opacity={0.5} />
            <path d="M-1,-9 L1.6,-7.6 L-1,-6.2 Z" fill="#fff" opacity={0.85} />
            </g>
          </g>
        );
      })}
    </g>
  );
});

/** The whole line: legs, belt, cards, rails, number plates, hopper and schedule board. */
export const Pipeline = memo(function Pipeline({ clock, still, scheduled = 9 }: { clock: Clock; still: boolean; scheduled?: number }) {
  return (
    <g className="wr-pipeline">
      <ScheduleBoard filled={scheduled} />
      {PIPE.slice(1).map((b, i) => (
        <Segment key={i} a={PIPE[i]!} b={b} />
      ))}
      <Hopper />
      <Cards clock={clock} still={still} />
      <FrontRails />
      <Plates />
    </g>
  );
});
