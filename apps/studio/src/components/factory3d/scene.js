// The factory as a two-floor building, laid out in sections like the first office. Ground floor: the five content
// sections (01 Research to 05 Publishing), each its own glass-walled room, with the video belt running past them
// to the schedule board, the Brand Brain to the side, and the Websites section in its own room at the front left. Upper floor: a balcony across the back with Chief, Inbox,
// Stores, Marketing and Sports. To the right, joined by a glass link, the office annex: three stepped floors with Email,
// the Film Set, Finance, Trading, Video Editor and Developer offices and a glass lift. Every robot has its own work area.
// Units: three.x = across, three.z = depth (toward the viewer), three.y = up, all in floor tiles (~0.42 m).

import * as THREE from "three";
import { buildRobot, materials, applyPose } from "./robot.js";
import * as ANIM from "./anim.js";

export const UP_Y = 8;

const M_TO_TILE = 2.25;
export const BW = 56;
export const BD = 48;
const ROOF = 17;
const UP = 8; // upper floor height
export const MEZZ_D = 13; // upper floor depth from the back wall

// The office annex: a second building joined on the right, three floors stepped back like terraces so every floor
// shows. A glass lift at its left end carries robots between floors.
export const ANNEX = { x0: 60, x1: 86, d: 46, levels: [0, 8, 16], slabFront: [46, 30, 16], corridor: [31, 28.8, 14.8], lift: { x: 61.8, z: 14.8 } };
/** Offices in the annex that have no desk yet: their rooms stand ready, signed "coming soon". */
export const ANNEX_SOON = [
  { name: "Film Set", tint: "#e5484d", x0: 75, x1: 85.5, z0: 33, z1: 44, y: 0, open: "back", kind: "film" },
  { name: "Finance", tint: "#16a34a", x0: 63.5, x1: 74, z0: 17, z1: 27.6, y: 8, open: "front", kind: "desks" },
  { name: "Video Editor", tint: "#a855f7", x0: 63.5, x1: 74, z0: 3, z1: 13.4, y: 16, open: "front", kind: "desks" },
  { name: "Developer", tint: "#64748b", x0: 75, x1: 85.5, z0: 3, z1: 13.4, y: 16, open: "front", kind: "desks" },
];

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...o });
function box(w, h, d, mat, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
const at = (m, x, y, z) => (m.position.set(x, y, z), m);
const darken = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

function textTexture(text, { size = 64, color = "#ffffff", bg = null, w = 512, h = 128, align = "left", font = "700" } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.font = `${font} ${size}px "DejaVu Sans", sans-serif`;
  g.textBaseline = "middle";
  g.textAlign = align;
  g.fillText(text, align === "center" ? w / 2 : 16, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** A price chart drawn on a canvas: a dark blue screen with a grid, a red or green line and a little volume strip. */
function chartTexture(seed, up) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const g = c.getContext("2d");
  g.fillStyle = "#0b1440";
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = "rgba(120,150,255,0.18)";
  for (let x = 0; x < 256; x += 32) g.strokeRect(x, 0, 0.5, 160);
  for (let y = 0; y < 160; y += 32) g.strokeRect(0, y, 256, 0.5);
  let v = 80;
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  g.strokeStyle = up ? "#3ddc84" : "#ff5a5a";
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x <= 256; x += 8) {
    v += (rnd() - (up ? 0.6 : 0.4)) * 14;
    v = Math.max(20, Math.min(120, v));
    x ? g.lineTo(x, v) : g.moveTo(x, v);
  }
  g.stroke();
  g.fillStyle = "rgba(140,110,255,0.6)";
  for (let x = 4; x < 256; x += 10) g.fillRect(x, 160 - rnd() * 26, 6, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowPlane = (w, h, tex) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1 }));

/** The ground-floor and upper-floor sections. side: which way the section opens ("front" = +z, "back" = -z). */
export function plan(L) {
  const T = Object.fromEntries(L.TEAMS.map((t) => [t.id, t]));
  return [
    { team: T.research, n: "01", x0: 3, x1: 16, z0: 16, z1: 25.5, y: 0, open: "front" },
    { team: T.planning, n: "02", x0: 18, x1: 31, z0: 16, z1: 25.5, y: 0, open: "front" },
    { team: T.scripting, n: "03", x0: 33, x1: 46, z0: 16, z1: 25.5, y: 0, open: "front" },
    { team: T.editing, n: "04", x0: 33, x1: 46, z0: 35.5, z1: 45, y: 0, open: "back" },
    { team: T.publishing, n: "05", x0: 18, x1: 31, z0: 35.5, z1: 45, y: 0, open: "back" },
    { team: T.inbox, n: "", x0: 11, x1: 21.5, z0: 1, z1: 11, y: UP, open: "front" },
    { team: T.stores, n: "", x0: 22.5, x1: 33, z0: 1, z1: 11, y: UP, open: "front" },
    { team: T.marketing, n: "", x0: 34, x1: 44.5, z0: 1, z1: 11, y: UP, open: "front" },
    { team: T.sports, n: "", x0: 45.5, x1: 54.5, z0: 1, z1: 11, y: UP, open: "front" },
    { team: T.websites, n: "", x0: 3, x1: 16, z0: 35.5, z1: 45, y: 0, open: "back" },
    { team: T.email, n: "", x0: 63.5, x1: 74, z0: 33, z1: 44, y: 0, open: "back" },
    { team: T.trading, n: "", x0: 75, x1: 85.5, z0: 17, z1: 27.6, y: 8, open: "front" },
  ];
}

/** The video belt: past the fronts of the top row, round the end, back past the bottom row, to the schedule board. */
export const BELT = [
  [2, 28.2],
  [48.5, 28.2],
  [48.5, 32.8],
  [6, 32.8],
];

function buildAnnex(scene, M) {
  const A = ANNEX;
  const W = A.x1 - A.x0;
  const cx = (A.x0 + A.x1) / 2;
  // Floor: the ground slab, joined to the main building by a covered glass link.
  scene.add(at(box(W + 4, 0.6, A.d, M.slab), cx - 2, -0.3, A.d / 2));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 4, A.d), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx - 2, 0.001, A.d / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  for (const z of [22.6, 31]) scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(4, 3.2, 0.06), M.glass), 58, 1.6, z));
  scene.add(at(box(4.4, 0.25, 8.8, M.beam), 58, 3.3, 26.8));
  const linkSign = glowPlane(3.6, 0.7, textTexture("OFFICES", { size: 60, color: "#ffffff", bg: "#2f6db5", w: 512, h: 100, align: "center" }));
  linkSign.position.set(58, 3.9, 31.05);
  scene.add(linkSign);
  // Back wall with windows on every floor, and a blue band.
  const top = A.levels[A.levels.length - 1] + 7;
  scene.add(at(box(W, top, 0.3, M.wall), cx, top / 2, -0.15));
  scene.add(at(box(W, 1.6, 0.05, M.band), cx, 0.8, 0.03));
  for (const y of A.levels)
    for (let x = A.x0 + 3.5; x < A.x1 - 2; x += 5.5) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.4), M.glassWin);
      g.position.set(x, y + 4.4, 0.02);
      scene.add(g);
    }
  // Upper floors, stepped back: slab, edge beam, glass rail, yellow edge, columns.
  A.levels.forEach((y, i) => {
    if (!i) return;
    const d = A.slabFront[i];
    scene.add(at(box(W, 0.45, d, M.deck), cx, y - 0.22, d / 2));
    scene.add(at(box(W, 0.5, 0.25, M.beam), cx, y - 0.5, d));
    scene.add(at(box(W, 0.08, 0.1, M.hazard, false), cx, y + 0.02, d - 0.05));
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(W - 4, 1.1, 0.05), M.glass), cx + 2, y + 0.6, d - 0.1));
    scene.add(at(box(W - 4, 0.07, 0.1, M.frame), cx + 2, y + 1.15, d - 0.1));
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, d - 1), M.glass), A.x1 - 0.1, y + 0.6, d / 2));
    for (let x = A.x0 + 1; x <= A.x1; x += 8.3) scene.add(at(box(0.35, y - 0.4, 0.35, M.beam), x, (y - 0.4) / 2, d - 0.3));
  });
  // The glass lift: a shaft through every floor with a car and a glowing strip.
  const L = A.lift;
  const shaftH = top - 2;
  for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) scene.add(at(box(0.12, shaftH, 0.12, M.frame), L.x + dx, shaftH / 2, L.z + dz));
  for (const [x, z, sx, sz] of [[L.x, L.z - 1.1, 2.2, 0.05], [L.x - 1.1, L.z, 0.05, 2.2], [L.x + 1.1, L.z, 0.05, 2.2]])
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(sx, shaftH, sz), M.glass), x, shaftH / 2, z));
  scene.add(at(box(2.1, 0.15, 2.1, M.steel), L.x, 0.1, L.z));
  scene.add(at(box(0.08, shaftH, 0.08, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7fc8ff, emissiveIntensity: 1.6 }), false), L.x - 1.1, shaftH / 2, L.z + 1.12));
  const liftSign = glowPlane(1.8, 0.45, textTexture("LIFT", { size: 56, color: "#111318", bg: "#f5c518", w: 256, h: 64, align: "center" }));
  liftSign.position.set(L.x, 2.8, L.z + 1.15);
  scene.add(liftSign);
  // Offices that are ready for their desks.
  for (const r of ANNEX_SOON) soonRoom(scene, M, r);
  for (const y of A.levels) {
    const lamp = new THREE.PointLight(0xfff3e0, 18, 16, 1.6);
    lamp.position.set(cx, y + 6, y ? A.slabFront[A.levels.indexOf(y)] - 8 : 38);
    scene.add(lamp);
  }
}

/** An office with its room, sign and furniture, signed "coming soon" until its desk is built. */
function soonRoom(scene, M, r) {
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const openZ = r.open === "front" ? r.z1 : r.z0;
  const backZ = r.open === "front" ? r.z0 : r.z1;
  const facing = r.open === "front" ? 1 : -1;
  scene.add(at(box(w, 0.1, d, new THREE.MeshPhysicalMaterial({ color: darken(r.tint, 0.55), roughness: 0.35, clearcoat: 0.5 }), false), cx, r.y + 0.05, cz));
  for (const [x, z, sx, sz] of [[cx, backZ, w, 0.06], [r.x0, cz, 0.06, d], [r.x1, cz, 0.06, d]]) {
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(sx, 2.6, sz), M.glass), x, r.y + 1.4, z));
    scene.add(at(box(sx + 0.06, 0.08, sz + 0.06, M.frame), x, r.y + 2.7, z));
  }
  for (const [a, b] of [[r.x0, cx - 1.4], [cx + 1.4, r.x1]]) {
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(b - a, 1.1, 0.05), M.glass), (a + b) / 2, r.y + 0.65, openZ));
    scene.add(at(box(b - a, 0.07, 0.1, std(r.tint, { emissive: r.tint, emissiveIntensity: 0.4 })), (a + b) / 2, r.y + 1.2, openZ));
  }
  const sign = glowPlane(5.4, 1.0, textTexture(`${r.name.toUpperCase()} · SOON`, { size: 56, color: "#ffffff", bg: r.tint, w: 640, h: 120, align: "center" }));
  sign.position.set(cx, r.y + 6.2, openZ + facing * 0.02);
  if (facing < 0) sign.rotation.y = Math.PI;
  scene.add(sign);
  scene.add(at(box(0.04, 2.6, 0.04, M.steel), cx - 2.4, r.y + 7.9, openZ));
  scene.add(at(box(0.04, 2.6, 0.04, M.steel), cx + 2.4, r.y + 7.9, openZ));
  if (r.kind === "film") {
    // A green screen along the far side wall, two soft lights and a camera on legs facing it.
    scene.add(at(box(0.12, 4.2, d - 2, std(0x1fbf4a, { roughness: 0.9 })), r.x0 + 0.4, r.y + 2.2, cz));
    scene.add(at(box(2.6, 0.1, d - 2, std(0x1fbf4a, { roughness: 0.9 }), false), r.x0 + 1.75, r.y + 0.12, cz));
    for (const dz of [-3, 3]) {
      scene.add(at(box(0.08, 3.4, 0.08, M.steel), r.x0 + 4.4, r.y + 1.7, cz + dz));
      const soft = at(box(0.2, 1.0, 1.4, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 1.4 })), r.x0 + 4.4, r.y + 3.6, cz + dz);
      soft.rotation.y = dz < 0 ? -0.5 : 0.5;
      scene.add(soft);
    }
    scene.add(at(box(0.6, 0.6, 0.9, std(0x15171b)), r.x1 - 2.6, r.y + 2.0, cz));
    for (const a of [0, 2.1, 4.2]) scene.add(at(box(0.06, 1.9, 0.06, M.steel), r.x1 - 2.6 + Math.sin(a) * 0.4, r.y + 0.95, cz + Math.cos(a) * 0.4));
    return;
  }
  if (r.kind === "trading") {
    // A wall of price screens.
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const scr = glowPlane(2.0, 1.1, textTexture(["▲ +1.2%", "▼ -0.4%", "▲ +0.8%", "▲ +2.1%", "▼ -1.1%", "▲ +0.3%", "▲ +0.6%", "▼ -0.2%"][i * 2 + j], { size: 52, color: j ? "#ff6b6b" : "#3ddc84", bg: "#0b0d12", w: 256, h: 140, align: "center" }));
        scr.position.set(r.x0 + 1.6 + i * 2.3, r.y + 3.1 + j * 1.25, backZ + facing * 0.08);
        if (facing < 0) scr.rotation.y = Math.PI;
        scene.add(scr);
      }
  }
  for (let j = 0; j < 3; j++) {
    const desk = new THREE.Group();
    desk.add(at(box(2.6, 0.1, 1.1, M.desk), 0, 1.95, 0));
    desk.add(at(box(2.4, 1.85, 0.9, M.deskBody), 0, 0.95, 0));
    desk.add(at(box(1.5, 0.95, 0.06, M.screen), 0, 2.75, 0.3));
    desk.add(at(box(0.08, 0.7, 0.08, M.frame), 0, 2.25, 0.34));
    const slot = [{ u: 0.24, v: 0.3, turn: 0 }, { u: 0.8, v: 0.46, turn: -Math.PI / 2 }, { u: 0.46, v: 0.72, turn: Math.PI / 7 }][j];
    desk.position.set(r.x0 + slot.u * w, r.y + 0.1, backZ + facing * slot.v * d);
    desk.rotation.y = (facing > 0 ? 0 : Math.PI) + (facing > 0 ? slot.turn : -slot.turn);
    scene.add(desk);
  }
}

export function buildFactory2(L, { time = 0.3 } = {}) {
  const scene = new THREE.Group();
  const robots = {};
  const signs = {};
  const zones = {};
  const cards = [];
  const M = {
    floor: new THREE.MeshPhysicalMaterial({ color: 0x9aa39f, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    slab: std(0x5a5f66),
    wall: std(0xd9dde2),
    band: std(0x2f6db5, { roughness: 0.6 }),
    steel: std(0x8a94a0, { metalness: 0.7, roughness: 0.35 }),
    beam: std(0x3f6fa8, { metalness: 0.4, roughness: 0.45 }),
    led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 }),
    hazard: std(0xf5c518, { roughness: 0.45 }),
    glassWin: new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0xbfdcff, emissiveIntensity: 1.1, roughness: 0.1 }),
    mullion: std(0x6d7580, { metalness: 0.6, roughness: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdff1ff, roughness: 0.05, transmission: 0.85, thickness: 0.1, transparent: true, opacity: 0.32 }),
    frame: std(0x9aa3ad, { metalness: 0.7, roughness: 0.3 }),
    deck: std(0xcfd3d8, { roughness: 0.6 }),
    desk: std(0xe9e4da, { roughness: 0.5 }),
    deskBody: std(0x3a3f48, { roughness: 0.5, metalness: 0.2 }),
    screen: std(0x0b0d12, { roughness: 0.25, metalness: 0.3 }),
    belt: std(0x111216, { roughness: 0.6 }),
    beltFrame: std(0x2c3038, { metalness: 0.4, roughness: 0.5 }),
    roller: std(0x5a606b, { metalness: 0.7, roughness: 0.35 }),
    leg: std(0x6a707c, { metalness: 0.6, roughness: 0.4 }),
  };

  // Building shell: floor, slab, two tall walls with a blue base band and windows, steel frame and roof trusses.
  scene.add(at(box(BW, 0.6, BD, M.slab), BW / 2, -0.3, BD / 2));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(BW / 2, 0.001, BD / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = [];
  for (let x = 4; x < BW; x += 4) grid.push(x, 0.01, 0, x, 0.01, BD);
  for (let z = 4; z < BD; z += 4) grid.push(0, 0.01, z, BW, 0.01, z);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute("position", new THREE.Float32BufferAttribute(grid, 3));
  scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x8a938f })));
  scene.add(at(box(BW, ROOF, 0.3, M.wall), BW / 2, ROOF / 2, -0.15));
  scene.add(at(box(0.3, ROOF, BD, M.wall), -0.15, ROOF / 2, BD / 2));
  scene.add(at(box(BW, 1.6, 0.05, M.band), BW / 2, 0.8, 0.03));
  scene.add(at(box(0.05, 1.6, BD, M.band), 0.03, 0.8, BD / 2));
  const windowAt = (c, w, onLeft) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, 4.4), M.glassWin));
    const cols = Math.round(w / 1.1);
    for (let i = 1; i < cols; i++) g.add(at(box(0.08, 4.4, 0.08, M.mullion, false), -w / 2 + (i * w) / cols, 0, 0.03));
    for (let j = 1; j < 4; j++) g.add(at(box(w, 0.08, 0.08, M.mullion, false), 0, -2.2 + j * 1.1, 0.03));
    if (onLeft) {
      g.rotation.y = Math.PI / 2;
      g.position.set(0.01, 13.2, c);
    } else g.position.set(c, 13.2, 0.01);
    scene.add(g);
  };
  for (let x = 4.5; x < BW - 3; x += 6) windowAt(x, 5.2, false);
  for (let z = 4.5; z < BD - 3; z += 6) windowAt(z, 5.2, true);
  for (let x = 0.3; x <= BW; x += 11) {
    const xx = Math.min(BW - 0.3, x);
    scene.add(at(box(0.5, ROOF, 0.5, M.beam), xx, ROOF / 2, 0.3));
    scene.add(at(box(0.35, 0.6, BD, M.beam), xx, ROOF, BD / 2));
    scene.add(at(box(0.22, 0.18, BD, M.steel), xx, ROOF - 1.5, BD / 2));
    for (let z = 0; z < BD; z += 2.2) {
      const web = at(box(0.07, 1.3, 0.07, M.steel, false), xx, ROOF - 0.8, z + 1.1);
      web.rotation.x = (Math.floor(z / 2.2) % 2 ? 1 : -1) * 0.6;
      scene.add(web);
    }
  }
  for (let x = 5.5; x < BW; x += 11) {
    for (let z = 16; z < BD - 2; z += 8) {
      scene.add(at(box(3.4, 0.14, 1.05, M.steel), x, ROOF - 2.1, z));
      scene.add(at(box(3.2, 0.12, 0.9, M.led, false), x, ROOF - 2.2, z));
    }
  }
  // Safety line round the floor.
  for (const [ax, az, bx, bz] of [[0.6, 0.6, BW - 0.6, 0.6], [BW - 0.6, 0.6, BW - 0.6, BD - 0.6], [BW - 0.6, BD - 0.6, 0.6, BD - 0.6], [0.6, BD - 0.6, 0.6, 0.6]]) {
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 1.2) {
      const dash = at(box(0.7, 0.02, 0.12, M.hazard, false), ax + ((bx - ax) * d) / len, 0.02, az + ((bz - az) * d) / len);
      dash.rotation.y = -Math.atan2(bz - az, bx - ax);
      scene.add(dash);
    }
  }

  // Upper floor: a steel deck across the back on columns, with a glass rail, a yellow edge and stairs at both ends.
  scene.add(at(box(BW, 0.45, MEZZ_D, M.deck), BW / 2, UP - 0.22, MEZZ_D / 2));
  scene.add(at(box(BW, 0.5, 0.25, M.beam), BW / 2, UP - 0.5, MEZZ_D));
  scene.add(at(box(BW, 0.08, 0.1, M.hazard, false), BW / 2, UP + 0.02, MEZZ_D - 0.05));
  scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(BW - 8, 1.1, 0.05), M.glass), BW / 2, UP + 0.6, MEZZ_D - 0.1));
  scene.add(at(box(BW - 8, 0.07, 0.1, M.frame), BW / 2, UP + 1.15, MEZZ_D - 0.1));
  for (let x = 4; x < BW; x += 8) scene.add(at(box(0.35, UP - 0.4, 0.35, M.beam), x, (UP - 0.4) / 2, MEZZ_D - 0.3));
  for (const sx of [1.0, BW - 3.2]) {
    for (let s = 0; s < 24; s++) {
      scene.add(at(box(2.2, 0.12, 0.42, M.steel), sx + 1.1, 0.2 + (s * (UP - 0.2)) / 24, MEZZ_D + 8.4 - s * 0.35));
    }
    for (const ex of [sx, sx + 2.2]) {
      const str = at(box(0.1, 0.12, 9.4, M.hazard), ex, UP / 2, MEZZ_D + 4.3);
      str.rotation.x = Math.atan2(UP, 8.4);
      scene.add(str);
    }
  }

  // Sections, each a glass-walled room with a coloured floor, its name on a hanging sign, and one work area per
  // robot: a desk, a screen and a spot of its own, split by low dividers.
  const robotMats = materials(0xbfe6ff);
  let k = 0;
  for (const s of plan(L)) {
    const t = s.team;
    const w = s.x1 - s.x0;
    const d = s.z1 - s.z0;
    const cx = (s.x0 + s.x1) / 2;
    const cz = (s.z0 + s.z1) / 2;
    const zone = at(box(w, 0.1, d, new THREE.MeshPhysicalMaterial({ color: darken(t.tint, 0.6), roughness: 0.35, clearcoat: 0.5 }), false), cx, s.y + 0.05, cz);
    scene.add(zone);
    const openZ = s.open === "front" ? s.z1 : s.z0;
    const backZ = s.open === "front" ? s.z0 : s.z1;
    const walls = [
      [cx, backZ, w, 0.06],
      [s.x0, cz, 0.06, d],
      [s.x1, cz, 0.06, d],
    ];
    for (const [x, z, sx, sz] of walls) {
      scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(sx, 2.6, sz), M.glass), x, s.y + 1.4, z));
      scene.add(at(box(sx + 0.06, 0.08, sz + 0.06, M.frame), x, s.y + 2.7, z));
    }
    // A low front rail with a gap in the middle for the door.
    for (const [a, b] of [[s.x0, cx - 1.4], [cx + 1.4, s.x1]]) {
      scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(b - a, 1.1, 0.05), M.glass), (a + b) / 2, s.y + 0.65, openZ));
      scene.add(at(box(b - a, 0.07, 0.1, std(t.tint, { emissive: t.tint, emissiveIntensity: 0.6 })), (a + b) / 2, s.y + 1.2, openZ));
    }
    // Hanging sign.
    const label = `${s.n ? `${s.n}  ` : ""}${t.name.toUpperCase()}`;
    const sign = glowPlane(5.4, 1.0, textTexture(label, { size: 64, color: "#ffffff", bg: t.tint, w: 640, h: 120, align: "center" }));
    sign.position.set(cx, s.y + 6.2, openZ + (s.open === "front" ? 0.02 : -0.02));
    signs[t.id] = sign;
    zones[t.id] = zone;
    if (s.open === "back") sign.rotation.y = Math.PI;
    scene.add(sign);
    scene.add(at(box(0.04, 2.6, 0.04, M.steel), cx - 2.4, s.y + 7.9, openZ));
    scene.add(at(box(0.04, 2.6, 0.04, M.steel), cx + 2.4, s.y + 7.9, openZ));
    // Work areas spread round the room like a real office: one desk against the back wall, one along the side
    // wall facing in, one out on the floor at an angle. Each robot works at its own desk, with office things round
    // it: a rug, a plant, a cabinet, a small meeting table and a screen on the wall.
    const facing = s.open === "front" ? 1 : -1;
    const local = (u, v) => [s.x0 + u * w, backZ + facing * v * d];
    const SLOTS = [
      { u: 0.24, v: 0.3, turn: 0 },
      { u: 0.8, v: 0.46, turn: -Math.PI / 2 },
      { u: 0.46, v: 0.72, turn: Math.PI / 7 },
    ];
    const base = facing > 0 ? 0 : Math.PI;
    t.robots.forEach((rid, j) => {
      const slot = SLOTS[j % SLOTS.length];
      const [ax, az] = local(slot.u, slot.v);
      const turn = base + (facing > 0 ? slot.turn : -slot.turn);
      // The desk's local +z faces the room: the robot works behind it, facing out; its screen faces the robot and
      // its name plate faces the room.
      const desk = new THREE.Group();
      desk.add(at(box(2.6, 0.1, 1.1, M.desk), 0, 1.95, 0));
      desk.add(at(box(2.4, 1.85, 0.9, M.deskBody), 0, 0.95, 0));
      desk.add(at(box(2.4, 0.06, 0.02, std(t.tint, { emissive: t.tint, emissiveIntensity: 1.3 }), false), 0, 1.75, 0.46));
      const plate = glowPlane(2.1, 0.42, textTexture(L.NAMES[rid] || rid, { size: 46, color: "#ffffff", bg: "#0a0c12", w: 512, h: 100, align: "center" }));
      plate.position.set(0, 1.35, 0.461);
      desk.add(plate);
      desk.add(at(box(1.1, 0.05, 0.38, std(0x15171b)), 0, 2.03, -0.15));
      desk.add(at(box(1.5, 0.95, 0.06, M.screen), 0, 2.75, 0.3));
      const glow = glowPlane(1.4, 0.82, textTexture("", { bg: "#123", w: 64, h: 40 }));
      glow.material.emissive = new THREE.Color(t.tint);
      glow.material.emissiveIntensity = 0.5;
      glow.position.set(0, 2.75, 0.265);
      glow.rotation.y = Math.PI;
      desk.add(glow);
      desk.add(at(box(0.08, 0.7, 0.08, M.frame), 0, 2.25, 0.34));
      if (t.id === "trading") {
        // Three curved trading screens showing charts: one in the middle, one angled in on each side.
        glow.material.emissiveMap = chartTexture(k + 1, k % 2 === 0);
        glow.material.emissive = new THREE.Color(0xffffff);
        glow.material.emissiveIntensity = 1;
        for (const side of [-1, 1]) {
          const arm = new THREE.Group();
          arm.add(at(box(1.5, 0.95, 0.06, M.screen), 0, 0, 0));
          const chart = glowPlane(1.4, 0.82, chartTexture(k * 3 + side + 5, side > 0));
          chart.position.set(0, 0, -0.035);
          chart.rotation.y = Math.PI;
          arm.add(chart);
          arm.add(at(box(0.08, 0.7, 0.08, M.frame), 0, -0.5, 0.04));
          arm.position.set(side * 1.5, 2.75, 0.12);
          arm.rotation.y = -side * 0.5;
          desk.add(arm);
        }
      }
      // A coffee mug and a lamp make it somebody's desk.
      desk.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.2, 12), std(0xffffff)), 0.95, 2.1, 0.15));
      desk.add(at(box(0.06, 0.5, 0.06, M.frame), -1.05, 2.25, -0.25));
      desk.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 14, 1, true), std(t.tint, { emissive: t.tint, emissiveIntensity: 0.8 })), -1.05, 2.55, -0.25));
      // Its own rug under the desk and the spot where the robot stands.
      desk.add(at(box(3.6, 0.03, 3.4, std(darken(t.tint, 0.45), { roughness: 0.85 }), false), 0, 0.02, -0.75));
      desk.position.set(ax, s.y + 0.1, az);
      desk.rotation.y = turn;
      scene.add(desk);
      const { root, joints, fingers } = buildRobot(robotMats, { face: "mirror" });
      const working = k % 3 !== 1;
      applyPose(joints, (working ? ANIM.work : ANIM.idle)((k * 0.37) % 1).pose, fingers);
      root.scale.setScalar(M_TO_TILE);
      root.position.set(ax - Math.sin(turn) * 1.25, s.y + 0.13, az - Math.cos(turn) * 1.25);
      root.rotation.y = turn;
      scene.add(root);
      robots[rid] = { root, joints, fingers, phase: (k * 0.37) % 1, team: t.id, home: root.position.clone(), door: new THREE.Vector3(cx, s.y + 0.13, openZ + facing * 1.2) };
      k++;
    });
    // Office things: a plant by the door, a cabinet in the back corner, a meeting table with two stools, a wall screen.
    const [px, pz] = local(0.07, 0.9);
    scene.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.8, 14), std(0x2b2f36)), px, s.y + 0.5, pz));
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), std(0x2f8f4e, { roughness: 0.8 }));
    leaves.scale.set(1, 1.4, 1);
    scene.add(at(leaves, px, s.y + 1.7, pz));
    const [fx, fz] = local(0.95, 0.08);
    scene.add(at(box(1.1, 2.2, 0.9, std(0x7a828e, { metalness: 0.4, roughness: 0.4 })), fx, s.y + 1.2, fz));
    for (let i = 0; i < 3; i++) scene.add(at(box(0.9, 0.04, 0.02, M.frame, false), fx, s.y + 0.6 + i * 0.7, fz + facing * 0.46));
    const [mx, mz] = local(0.18, 0.75);
    scene.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 20), M.desk), mx, s.y + 1.25, mz));
    scene.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.15, 10), M.frame), mx, s.y + 0.65, mz));
    for (const a of [0.6, 3.7]) scene.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.75, 12), std(darken(t.tint, 0.8))), mx + Math.sin(a) * 1.25, s.y + 0.48, mz + Math.cos(a) * 1.25));
    if (t.id === "trading") {
      // A big window with the city behind the trading desks.
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const g = c.getContext("2d");
      const sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, "#9ec9f0");
      sky.addColorStop(1, "#dbe9f7");
      g.fillStyle = sky;
      g.fillRect(0, 0, 512, 256);
      for (let x = 0; x < 512; x += 26) {
        const h = 60 + ((x * 37) % 150);
        g.fillStyle = x % 52 ? "#5f7da3" : "#4a6890";
        g.fillRect(x, 256 - h, 22, h);
        g.fillStyle = "rgba(255,240,200,0.7)";
        for (let y = 256 - h + 8; y < 250; y += 14) for (let wx = x + 4; wx < x + 20; wx += 7) if ((wx + y) % 3) g.fillRect(wx, y, 3, 5);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const city = glowPlane(w - 1, 3.6, tex);
      city.material.emissiveIntensity = 0.9;
      city.position.set(cx, s.y + 2.6, backZ + facing * 0.05);
      if (facing < 0) city.rotation.y = Math.PI;
      scene.add(city);
      for (let i = 1; i < 4; i++) scene.add(at(box(0.08, 3.6, 0.08, M.mullion), s.x0 + 0.5 + ((w - 1) * i) / 4, s.y + 2.6, backZ + facing * 0.07));
    }
    const wall = glowPlane(3.0, 1.6, textTexture(t.name, { size: 54, color: "#ffffff", bg: "#0b0d12", w: 512, h: 270, align: "center" }));
    const [wx, wz] = local(0.62, 0.0);
    wall.position.set(wx, s.y + 3.6, wz + facing * 0.08);
    if (facing < 0) wall.rotation.y = Math.PI;
    if (t.id !== "trading") scene.add(wall);
  }

  // The Chief of Staff: a corner office upstairs at the left.
  const chiefZone = at(box(9, 0.1, 10, new THREE.MeshPhysicalMaterial({ color: 0x6b2a52, roughness: 0.35, clearcoat: 0.5 }), false), 5.5, UP + 0.05, 6);
  scene.add(chiefZone);
  for (const [x, z, sx, sz] of [[10, 6, 0.06, 10], [5.5, 11, 9, 0.06]]) {
    scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(sx, 2.6, sz), M.glass), x, UP + 1.4, z));
    scene.add(at(box(sx + 0.06, 0.08, sz + 0.06, std(0xff4fa3, { emissive: 0xff4fa3, emissiveIntensity: 0.8 })), x, UP + 2.7, z));
  }
  scene.add(at(box(3.6, 0.12, 1.6, std(0x2a2340)), 5.5, UP + 2.0, 4));
  scene.add(at(box(3.4, 1.9, 1.4, std(0x231c36)), 5.5, UP + 1.0, 4));
  const chiefSign = glowPlane(5, 0.9, textTexture("CHIEF OF STAFF", { size: 60, color: "#ffffff", bg: "#ff4fa3", w: 640, h: 116, align: "center" }));
  chiefSign.position.set(5.5, UP + 6.2, 11.02);
  scene.add(chiefSign);
  const chief = buildRobot(robotMats, { face: "mirror" });
  applyPose(chief.joints, ANIM.idle(0.2).pose, chief.fingers);
  chief.root.scale.setScalar(M_TO_TILE * 1.15);
  chief.root.position.set(5.5, UP + 0.1, 6.6);
  scene.add(chief.root);
  robots.chief = { root: chief.root, joints: chief.joints, fingers: chief.fingers, phase: 0.2, team: "chief", home: chief.root.position.clone(), door: new THREE.Vector3(5.5, UP + 0.1, 12) };

  // The video belt, raised on legs, running past the content sections to the schedule board.
  const BZ = 1.9;
  for (let i = 1; i < BELT.length; i++) {
    const [ax, az] = BELT[i - 1];
    const [bx, bz] = BELT[i];
    const len = Math.hypot(bx - ax, bz - az);
    const seg = new THREE.Group();
    seg.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    seg.rotation.y = -Math.atan2(bz - az, bx - ax);
    seg.add(at(box(len + 1.4, 0.35, 1.4, M.beltFrame), 0, BZ - 0.2, 0));
    seg.add(at(box(len + 1.4, 0.06, 1.2, M.belt), 0, BZ, 0));
    for (let r = -len / 2; r <= len / 2; r += 0.5) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8), M.roller);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(r, BZ + 0.02, 0);
      seg.add(roller);
    }
    for (const sd of [-0.72, 0.72]) {
      seg.add(at(box(len + 1.4, 0.06, 0.06, M.hazard), 0, BZ + 0.45, sd));
      seg.add(at(box(len + 1.4, 0.08, 0.02, M.hazard, false), 0, BZ - 0.2, sd + Math.sign(sd) * 0.01));
    }
    for (let l = -len / 2; l <= len / 2 + 0.01; l += 2.6) {
      for (const sd of [-0.6, 0.6]) {
        seg.add(at(box(0.12, BZ - 0.3, 0.12, M.leg), l, (BZ - 0.3) / 2, sd));
        seg.add(at(box(0.05, 0.45, 0.05, M.hazard), l, BZ + 0.22, sd * 1.2));
      }
    }
    scene.add(seg);
  }
  const plan9 = plan(L).slice(0, 5);
  const total = BELT.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - BELT[i][0], b[1] - BELT[i][1]), 0);
  const along = (dd) => {
    let left = dd;
    for (let i = 1; i < BELT.length; i++) {
      const [ax, az] = BELT[i - 1];
      const [bx, bz] = BELT[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (left <= len) return [ax + ((bx - ax) * left) / len, az + ((bz - az) * left) / len, i];
      left -= len;
    }
    return [...BELT[BELT.length - 1], BELT.length - 1];
  };
  for (let dd = 1; dd < total - 1; dd += 3) {
    const [x, z, seg] = along((dd + time * 7) % total);
    let c = 0xe8eaf0;
    for (const s of plan9) {
      const past = seg === 1 ? s.z0 < 30 && x > s.x0 + 2 : seg >= 2 ? (s.z0 < 30 || x < s.x1 - 2) : false;
      if (past) c = new THREE.Color(s.team.tint).getHex();
    }
    const phone = new THREE.Group();
    phone.add(box(0.6, 1.0, 0.08, std(0x0c0d10, { roughness: 0.3 })));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.85), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6 }));
    scr.position.z = 0.045;
    phone.add(scr);
    phone.position.set(x, BZ + 0.55, z);
    phone.rotation.y = Math.PI / 5;
    scene.add(phone);
    cards.push({ mesh: phone, screen: scr, offset: dd });
  }
  // Idea hopper at the start, schedule board at the end.
  scene.add(at(box(2.2, 1.2, 2.2, std(0x2a2e37)), 1.8, BZ + 0.9, 28.2));
  const board = glowPlane(8, 3.4, textTexture("06  SCHEDULE", { size: 84, color: "#111318", bg: "#f5c518", w: 1024, h: 430, align: "center" }));
  // On the left wall at the end of the line, so the Websites section can sit in front of it.
  board.rotation.y = Math.PI / 2;
  board.position.set(0.35, 4.6, 30.5);
  scene.add(board);
  scene.add(at(box(0.15, 0.15, 8.4, M.steel), 0.3, 2.85, 30.5));
  scene.add(at(box(0.15, 0.15, 8.4, M.steel), 0.3, 6.35, 30.5));

  // The Brand Brain, ground floor to the right.
  scene.add(at(box(4, 0.6, 4, std(0x231c36, { roughness: 0.4 })), 52, 0.3, 41));
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 3), new THREE.MeshPhysicalMaterial({ color: 0x9b6bff, emissive: 0x7a3dff, emissiveIntensity: 1.6, roughness: 0.15, clearcoat: 1 }));
  core.position.set(52, 3.4, 41);
  scene.add(core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.07, 12, 64), new THREE.MeshStandardMaterial({ color: 0xff4fa3, emissive: 0xff4fa3, emissiveIntensity: 1.5 }));
  ring.rotation.x = Math.PI / 2.3;
  ring.position.copy(core.position);
  scene.add(ring);
  const coreLight = new THREE.PointLight(0x8a5bff, 40, 18, 1.6);
  coreLight.position.set(52, 3.8, 41);
  scene.add(coreLight);

  // The office annex.
  buildAnnex(scene, M);

  // Work lights over every section.
  for (const s of plan(L)) {
    const lamp = new THREE.PointLight(0xfff3e0, 20, 14, 1.6);
    lamp.position.set((s.x0 + s.x1) / 2, s.y + 6.5, (s.z0 + s.z1) / 2);
    scene.add(lamp);
  }
  return { scene, robots, signs, zones, cards, core, ring, beltLength: total, along, BZ };
}
