// Where everything stands, in floor tiles. The back corner (0, 0) is at the top center of the screen.

import { TEAMS, type RobotId, type TeamId } from "./cast";
import { bounds, iso, type Pt } from "./iso";
import type { FlightKind } from "./types";

export const W = 71;
export const D = 35;
export const H = 9.1;
export const SLAB = 0.6;

/** Row direction. "x" rows run to the lower right, "y" rows run to the lower left. */
export type Orient = "x" | "y";

export const DESK = { half: 1.15, depth: 0.5, top: 1.42 };
/** Where the robot stands, in front of its desk facing out: `back` is how far behind the desk centre (negative is in
 * front of it), `z` its hip height (it stands on the pad, at FLOOR_Z). */
export const SEAT = { back: -0.95, z: 1.75 };
export const FLOOR_Z = 0.14;
export const SCREEN = { back: 1.1, half: 1.3, z0: 4.7, z1: 6.34 };
export const ROBOT_SCALE = 2.05;
export const CHIEF_SCALE = 2.3;

export interface Spot {
  id: RobotId;
  team: TeamId;
  cx: number;
  cy: number;
  orient: Orient;
}

interface Row {
  orient: Orient;
  /** Desk centers, in the same order as the team's robots. */
  at: readonly (readonly [number, number])[];
  pad: readonly (readonly [number, number])[];
  /** Where the floor label starts, and which way it reads. "front" faces the viewer square on. */
  label: { x: number; y: number; along: Orient | "front" };
  /** Floor line from the brain to this pad, as tile points. */
  link: readonly (readonly [number, number])[];
}

const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

export const CHIEF = { x: 5.9, y: 5.9, z: 0.5, dais: [2.5, 8.7] as const, inner: [2.95, 8.25] as const };
export const CORE = { x: 9.5, y: 25.5 };

// The floor is laid out as two production lines, like a factory: each line is a row of team bays side by side, with
// a raised belt running along its front. The content line (01 Research to 05 Publishing) runs across the back; the
// business line (Inbox, Stores, Marketing, Sports) runs across the front. Every bay also has its own floor belt back
// to the Brand Brain; they run in nested lanes so none of them cross.

export const BAY_W = 8;
export const LINE_A = { x0: 11, top: 3.4, bottom: 10.0, desk: 7.6, belt: 11.4 };
export const LINE_B = { x0: 19, top: 22.0, bottom: 28.6, desk: 26.2, belt: 30.0 };
const DESK_AT = [1.3, 3.9, 6.5];

function bay(line: typeof LINE_A, i: number, link: readonly (readonly [number, number])[]): Row {
  const x0 = line.x0 + i * BAY_W;
  return {
    orient: "x",
    at: DESK_AT.map((dx) => [x0 + dx, line.desk] as const),
    pad: rect(x0 + 0.15, line.top, x0 + BAY_W - 0.15, line.bottom),
    label: { x: x0 + 0.6, y: line.bottom - 0.4, along: "x" },
    link,
  };
}

const bayMid = (line: typeof LINE_A, i: number): number => line.x0 + i * BAY_W + BAY_W / 2;

/** Content line belts: up from the brain, along a lane, then up into the bay's front under the line belt. */
function linkA(i: number): [number, number][] {
  const x = CORE.x + 0.5 + 0.5 * i;
  const y = 13.0 + 0.6 * i;
  return [[x, CORE.y - 1.2], [x, y], [bayMid(LINE_A, i), y], [bayMid(LINE_A, i), LINE_A.bottom + 0.1]];
}

/** Business line belts: down from the brain, along a lane in front of the line, then up into the bay. */
function linkB(i: number): [number, number][] {
  const x = CORE.x + 1.9 - 0.5 * i;
  const y = 31.6 + 0.6 * i;
  return [[x, CORE.y + 1.2], [x, y], [bayMid(LINE_B, i), y], [bayMid(LINE_B, i), LINE_B.bottom + 0.1]];
}

export const ROWS: Record<TeamId, Row> = {
  research: bay(LINE_A, 0, linkA(0)),
  planning: bay(LINE_A, 1, linkA(1)),
  scripting: bay(LINE_A, 2, linkA(2)),
  editing: bay(LINE_A, 3, linkA(3)),
  publishing: bay(LINE_A, 4, linkA(4)),
  inbox: bay(LINE_B, 0, linkB(0)),
  stores: bay(LINE_B, 1, linkB(1)),
  marketing: bay(LINE_B, 2, linkB(2)),
  sports: bay(LINE_B, 3, linkB(3)),
  websites: bay(LINE_B, 4, linkB(4)),
  email: bay(LINE_A, 5, linkA(5)),
  trading: bay(LINE_B, 5, linkB(5)),
};

export const CHIEF_LINK: readonly (readonly [number, number])[] = [[CORE.x - 0.9, CORE.y - 1.3], [CORE.x - 0.9, 9.6], [CHIEF.dais[1] + 0.1, CHIEF.dais[1] + 0.1]];

export const SPOTS: Record<RobotId, Spot> = Object.fromEntries(
  TEAMS.flatMap((t) => t.robots.map((id, i) => [id, { id, team: t.id, cx: ROWS[t.id].at[i]![0], cy: ROWS[t.id].at[i]![1], orient: ROWS[t.id].orient }])),
) as Record<RobotId, Spot>;

/** Station coordinates to world. a runs along the row, b runs front (+) to back (-). */
export function world(s: Pick<Spot, "cx" | "cy" | "orient">, a: number, b: number): [number, number] {
  return s.orient === "x" ? [s.cx + a, s.cy + b] : [s.cx + b, s.cy + a];
}

/** Phones on the two back walls. */
export const WALL_PHONES = 7;
export const PHONE = { w: 3.2, gap: 0.8, first: 3.9, z0: 3.3, z1: 8.23 };
export const phoneStart = (k: number): number => PHONE.first + k * (PHONE.w + PHONE.gap);

export type Place = RobotId | "chief" | "core" | "wallL" | "wallR";

export function headPoint(id: RobotId): Pt {
  const s = SPOTS[id];
  const [x, y] = world(s, 0, -SEAT.back);
  return iso(x, y, 4.9);
}

/** Where a packet starts or lands. `phone` picks the wall phone. */
export function anchor(place: Place, phone = 0): Pt {
  const k = ((phone % WALL_PHONES) + WALL_PHONES) % WALL_PHONES;
  const mid = (PHONE.z0 + PHONE.z1) / 2;
  if (place === "chief") return iso(CHIEF.x + 1.5, CHIEF.y + 1.5, CHIEF.z + 1.9);
  if (place === "core") return iso(CORE.x, CORE.y, 5);
  if (place === "wallL") return iso(0, phoneStart(k) + PHONE.w / 2, mid);
  if (place === "wallR") return iso(phoneStart(k) + PHONE.w / 2, 0, mid);
  return headPoint(place);
}

/** The SVG viewBox for the whole room. */
export const VIEW = (() => {
  const left = iso(0, D)[0] - 18;
  const right = iso(W, 0)[0] + 18;
  const top = iso(0, 0, H)[1] - 16;
  const bottom = iso(W, D, -SLAB)[1] + 14;
  return { x: left, y: top, w: right - left, h: bottom - top };
})();

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a team's live status tag floats: above the middle screen. */
export function tagPoint(team: TeamId): Pt {
  const row = ROWS[team];
  const [cx, cy] = row.at[1]!;
  const [x, y] = world({ cx, cy, orient: row.orient }, 0, -SCREEN.back);
  return iso(x, y, SCREEN.z1 + 1.15);
}

function rowRect(team: TeamId, extra: readonly Pt[] = []): Rect {
  const row = ROWS[team];
  const floor = row.pad.map(([x, y]) => iso(x, y, 0));
  const tops = row.at.flatMap(([cx, cy]) => {
    const s = { cx, cy, orient: row.orient };
    return [-SCREEN.half, SCREEN.half].map((a) => iso(...world(s, a, -SCREEN.back), SCREEN.z1));
  });
  const [tx, ty] = tagPoint(team);
  return bounds([...floor, ...tops, [tx, ty - 22], ...extra], 16);
}

export type StopId = "room" | "chief" | "brain" | TeamId | "feed";

/** On a tall phone screen the wide shot trims the two empty side corners so the teams read larger. */
export const ROOM_TALL: Rect = { x: VIEW.x + 69, y: VIEW.y, w: VIEW.w - 138, h: VIEW.h };

export const FRAMES: Record<StopId, Rect> = {
  room: VIEW,
  chief: bounds([iso(CHIEF.dais[0], CHIEF.dais[1]), iso(CHIEF.dais[1], CHIEF.dais[0]), iso(CHIEF.dais[1], CHIEF.dais[1]), iso(0, 0, H - 1.2)], 26),
  brain: bounds([iso(CORE.x - 4.4, CORE.y + 4.4), iso(CORE.x + 4.4, CORE.y - 4.4), iso(CORE.x + 3.4, CORE.y + 3.4), iso(CORE.x, CORE.y, 6.6)], 10),
  research: rowRect("research"),
  planning: rowRect("planning"),
  scripting: rowRect("scripting"),
  editing: rowRect("editing"),
  publishing: rowRect("publishing"),
  inbox: rowRect("inbox"),
  stores: rowRect("stores"),
  marketing: rowRect("marketing"),
  sports: rowRect("sports"),
  websites: rowRect("websites"),
  email: rowRect("email"),
  trading: rowRect("trading"),
  feed: bounds([iso(0, phoneStart(0) - 0.4, H), iso(0, phoneStart(WALL_PHONES - 1) + PHONE.w + 0.4, H), iso(0, phoneStart(WALL_PHONES - 1) + PHONE.w + 0.4, PHONE.z0 - 0.5), iso(0, phoneStart(0) - 0.4, PHONE.z0 - 0.5)], 8),
};

// ---------- Walking couriers ----------

/** Handoffs a robot carries on foot, every time. */
export const WALKS: readonly FlightKind[] = ["job", "pass", "done"];

type Floor = readonly [number, number];

/** Where a robot stands at its station. */
export const standPoint = (id: RobotId): Floor => world(SPOTS[id], 0, -SEAT.back);

/** From a place to the Brand Brain along the floor: off the station, down its belt. Null for places nobody walks to. */
function toCore(place: Place): Floor[] | null {
  if (place === "chief") return [[CHIEF.x + 1.2, CHIEF.y + 1.2], ...[...CHIEF_LINK].reverse()];
  if (place === "core" || place === "wallL" || place === "wallR") return null;
  const link = ROWS[SPOTS[place].team].link;
  return [standPoint(place), ...[...link].reverse()];
}

/**
 * The route a courier walks from one place to another, in floor tiles: within a team straight along the row, between
 * teams down one belt to the Brand Brain and up the other. Null when either end isn't on the floor (the wall phones).
 */
export function walkPath(from: Place, to: Place): Floor[] | null {
  if (from !== "chief" && to !== "chief" && from !== "core" && to !== "core" && from !== "wallL" && from !== "wallR" && to !== "wallL" && to !== "wallR" && SPOTS[from].team === SPOTS[to].team)
    return [standPoint(from), standPoint(to)];
  const a = toCore(from);
  const b = toCore(to);
  if (!a || !b) return null;
  return [...a, ...[...b].reverse()];
}

export function pathLength(pts: readonly Floor[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return n;
}

/** The point `d` tiles along a route, and which way it's heading there. */
export function alongPath(pts: readonly Floor[], d: number): { at: Floor; dir: Floor } {
  let left = Math.max(0, d);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= seg || i === pts.length - 1) {
      const t = seg ? Math.min(1, left / seg) : 1;
      return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [b[0] - a[0], b[1] - a[1]] };
    }
    left -= seg;
  }
  const last = pts[pts.length - 1]!;
  return { at: last, dir: [1, 0] };
}

/** How long a walk takes: a brisk run, so handoffs don't hold up the room. */
export function walkMs(pts: readonly Floor[]): number {
  return Math.round(Math.min(6500, Math.max(1100, 500 + pathLength(pts) * 140)));
}
