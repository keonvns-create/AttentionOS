// The two production lines' raised conveyors. The content line runs past the content bays in order (01 Research,
// 02 Planning, 03 Scripting, 04 Editing, 05 Publishing) and ends at the schedule board; each piece of content rides it
// as a phone card that takes the colour of the last bay it passed. The business line runs past Inbox, Stores,
// Marketing and Sports and carries parcels. The belts sit on steel legs above the floor belts, so the team belts run
// underneath them to the Brand Brain.

import { memo, useEffect, useRef } from "react";
import { TEAMS, type TeamId } from "./cast";
import type { Clock } from "./clock";
import { box, iso, line, planeX, poly, type Pt } from "./iso";
import { alongPath, BAY_W, LINE_A, LINE_B, pathLength, W } from "./layout";
import { P } from "./palette";

type Floor = readonly [number, number];

/** The content line's centre, in floor tiles, from the idea hopper to the schedule board. */
export const PIPE: readonly Floor[] = [
  [LINE_A.x0 - 0.6, LINE_A.belt],
  [W - 3, LINE_A.belt],
  [W - 3, LINE_A.belt + 4.4],
];

/** The business line's centre. */
export const PIPE_B: readonly Floor[] = [
  [LINE_B.x0 - 0.6, LINE_B.belt],
  [W - 3, LINE_B.belt],
];

const midA = (i: number): Floor => [LINE_A.x0 + i * BAY_W + BAY_W / 2, LINE_A.belt];

/** The content stations in belt order, each with the belt point it serves. */
export const PIPE_STAGES: readonly { team: TeamId; n: string; at: Floor }[] = [
  { team: "research", n: "01", at: midA(0) },
  { team: "planning", n: "02", at: midA(1) },
  { team: "scripting", n: "03", at: midA(2) },
  { team: "editing", n: "04", at: midA(3) },
  { team: "publishing", n: "05", at: midA(4) },
];

const B_TEAMS: readonly TeamId[] = ["inbox", "stores", "marketing", "sports"];

/** The pipeline number painted on a content station's bay, or undefined for a side bay. */
export const stageNumber = (team: TeamId): string | undefined => PIPE_STAGES.find((s) => s.team === team)?.n;

const BZ = 1.2;
const HALF = 0.68;
const SKIRT = 0.36;
const RAIL = 0.24;
/** Tiles per second. */
const SPEED = 0.55;

/** How far along the belt a floor point is: the distance to the nearest point of the path. */
function distanceAt(p: Floor, path: readonly Floor[] = PIPE): number {
  let best = 0;
  let bestD = Infinity;
  let run = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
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

const STAGE_B = B_TEAMS.map((team, i) => ({
  d: distanceAt([LINE_B.x0 + i * BAY_W + 0.5, LINE_B.belt], PIPE_B),
  tint: TEAMS.find((t) => t.id === team)?.tint ?? P.lilac,
}));

const tintB = (d: number): string => {
  let tint = "#c9a27a";
  for (const s of STAGE_B) if (d >= s.d) tint = s.tint;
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

function FrontRails({ path }: { path: readonly Floor[] }) {
  return (
    <g>
      {path.slice(1).map((b, i) => {
        const a = path[i]!;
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

/** The schedule board at the end of the content line, where approved content waits for its posting slot. */
function ScheduleBoard({ filled }: { filled: number }) {
  const x = W - 1.2;
  const y0 = LINE_A.belt + 1.4;
  const y1 = LINE_A.belt + 8.8;
  const top = 4.8;
  const w = (y1 - y0) * 24;
  const cell = (w - 24) / 7;
  return (
    <g>
      {[y0 + 0.6, y1 - 0.6].map((ly) => (
        <path key={ly} d={line([iso(x, ly, 0), iso(x, ly, 1.3)])} stroke={P.rail} strokeWidth={3} />
      ))}
      <g transform={planeX(x, y1, top)}>
        <rect x={0} y={0} width={w} height={3.4 * 27.7} rx={3} fill="#111318" stroke={P.rail} strokeWidth={2} />
        <rect x={0} y={0} width={w} height={14} rx={3} fill={P.hazard} />
        <text x={8} y={10.4} fontFamily="var(--font-mono)" fontSize={8.5} fontWeight={800} letterSpacing={2} fill="#111318">
          06 · SCHEDULE
        </text>
        {DAYS.map((d, i) => (
          <text key={i} x={12 + i * cell + cell / 2} y={25} fontFamily="var(--font-mono)" fontSize={7} fill="#9aa0ac" textAnchor="middle">
            {d}
          </text>
        ))}
        {Array.from({ length: 21 }, (_, k) => {
          const col = k % 7;
          const row = Math.floor(k / 7);
          const on = k < filled;
          const tint = TEAMS[(k * 3) % TEAMS.length]!.tint;
          return (
            <rect key={k} x={12 + col * cell + 2} y={30 + row * 20} width={cell - 4} height={16} rx={2} fill={on ? tint : "#1c1f26"} opacity={on ? 0.85 : 1} stroke="#2a2e37" strokeWidth={0.8} />
          );
        })}
      </g>
    </g>
  );
}

/** Where the business line ends: a loading dock that takes the parcels away. */
function Dock() {
  const [x, y] = PIPE_B[PIPE_B.length - 1]!;
  const b = box(x + 0.7, y - 1.2, 0, 1.6, 2.4, BZ + 0.9);
  return (
    <g>
      <path d={b.left} fill="#2a2e37" />
      <path d={b.right} fill="#1d2027" />
      <path d={b.top} fill="#353a45" stroke={P.hazard} strokeWidth={1.2} />
      <text x={iso(x + 0.8, y + 1.2, BZ + 0.9)[0] + 4} y={iso(x + 0.8, y + 1.2, BZ + 0.9)[1] + 18} fontFamily="var(--font-mono)" fontSize={7.5} fontWeight={700} letterSpacing={1.4} fill={P.hazard}>
        OUT
      </text>
    </g>
  );
}

/** The belt's moving phone cards, placed every frame from the shared clock. */
const Cards = memo(function Cards({ clock, still, path, tint, parcel = false }: { clock: Clock; still: boolean; path: readonly Floor[]; tint: (d: number) => string; parcel?: boolean }) {
  const LEN = pathLength(path);
  const CARDS = Math.round(LEN / 3.2);
  const GAP = LEN / CARDS;
  const refs = useRef<(SVGGElement | null)[]>([]);
  const screens = useRef<(SVGRectElement | null)[]>([]);
  const place = (t: number) => {
    const shift = still ? 0 : ((t / 1000) * SPEED) % LEN;
    for (let i = 0; i < CARDS; i++) {
      const d = (i * GAP + shift) % LEN;
      const { at } = alongPath(path, d);
      const [x, y] = iso(at[0], at[1], BZ);
      refs.current[i]?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      screens.current[i]?.setAttribute("fill", tint(d));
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
        const { at } = alongPath(path, d);
        const [x, y] = iso(at[0], at[1], BZ);
        return (
          <g key={i} ref={(el) => void (refs.current[i] = el)} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <g transform="scale(1.6)">
              <ellipse cx={0} cy={0} rx={6} ry={2.2} fill="#000" opacity={0.35} />
              {parcel ? (
                <g>
                  <path d="M-5,-2 L0,0.6 L5,-2 L5,-8 L0,-5.4 L-5,-8 Z" fill="#8a6a48" />
                  <path d="M-5,-8 L0,-10.6 L5,-8 L0,-5.4 Z" fill="#b48a5e" />
                  <path d="M0,-5.4 L0,0.6 L5,-2 L5,-8 Z" fill="#6e5238" />
                  <rect ref={(el) => void (screens.current[i] = el)} x={-1} y={-9.2} width={2} height={1.6} fill={tint(d)} />
                </g>
              ) : (
                <g>
                  <rect x={-4.6} y={-15.6} width={9.2} height={15} rx={1.6} fill="#0c0d10" stroke="#3b404b" strokeWidth={0.6} />
                  <rect ref={(el) => void (screens.current[i] = el)} x={-3.6} y={-14.4} width={7.2} height={10.4} rx={0.8} fill={tint(d)} opacity={0.9} />
                  <path d="M-2.4,-11.8 L1.2,-11.8 M-2.4,-9.8 L2.2,-9.8" stroke="#0c0d10" strokeWidth={0.8} opacity={0.5} />
                  <path d="M-1,-9 L1.6,-7.6 L-1,-6.2 Z" fill="#fff" opacity={0.85} />
                </g>
              )}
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
      {PIPE.slice(1).map((b, i) => (
        <Segment key={i} a={PIPE[i]!} b={b} />
      ))}
      <Hopper />
      <Cards clock={clock} still={still} path={PIPE} tint={tintAt} />
      <FrontRails path={PIPE} />
      <Plates />
      <ScheduleBoard filled={scheduled} />
      {PIPE_B.slice(1).map((b, i) => (
        <Segment key={`b${i}`} a={PIPE_B[i]!} b={b} />
      ))}
      <Cards clock={clock} still={still} path={PIPE_B} tint={tintB} parcel />
      <FrontRails path={PIPE_B} />
      <Dock />
    </g>
  );
});
