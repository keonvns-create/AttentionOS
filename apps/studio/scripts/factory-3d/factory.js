// The factory in real 3D, built from the room's own layout (layout.json, in floor tiles). three.x = tile x,
// three.z = tile y, three.y = height in tiles. One tile is about 0.42 m, so the robot model (in metres) is scaled up.

import * as THREE from "three";
import { buildRobot, materials, applyPose } from "./robot.js";
import * as ANIM from "./anim.js";

const M_TO_TILE = 2.25;

function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o });
}
function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const darken = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

/** A text label drawn to a canvas, as a texture. */
function textTexture(text, { size = 64, color = "#ffffff", bg = null, font = "700", w = 512, h = 128, align = "left" } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.font = `${font} ${size}px "DejaVu Sans Mono", monospace`;
  g.textBaseline = "middle";
  g.textAlign = align;
  g.fillText(text, align === "center" ? w / 2 : 12, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A flat label lying on the floor at (x, z), reading along +x. */
function floorText(text, x, z, y, width, opts = {}) {
  const tex = textTexture(text, opts);
  const aspect = (opts.w || 512) / (opts.h || 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / aspect), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x + width / 2, y, z);
  return m;
}

function ribbon(points, width, y, mat) {
  const g = new THREE.Group();
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + width, 0.04, width), mat);
    m.position.set((ax + bx) / 2, y, (az + bz) / 2);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** A raised conveyor along a path: steel legs, a black belt with rollers, yellow rails. */
function conveyor(points, mats) {
  const g = new THREE.Group();
  const BZ = 1.9;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    const ang = -Math.atan2(bz - az, bx - ax);
    const seg = new THREE.Group();
    seg.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    seg.rotation.y = ang;
    const frame = box(len + 1.4, 0.35, 1.4, mats.frame);
    frame.position.y = BZ - 0.2;
    seg.add(frame);
    const belt = box(len + 1.4, 0.06, 1.2, mats.belt);
    belt.position.y = BZ;
    seg.add(belt);
    for (let r = -len / 2; r <= len / 2; r += 0.5) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8), mats.roller);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(r, BZ + 0.02, 0);
      seg.add(roller);
    }
    [-0.72, 0.72].forEach((s) => {
      const rail = box(len + 1.4, 0.06, 0.06, mats.rail);
      rail.position.set(0, BZ + 0.45, s);
      seg.add(rail);
      const stripe = box(len + 1.4, 0.08, 0.02, mats.hazard);
      stripe.position.set(0, BZ - 0.2, s + Math.sign(s) * 0.01);
      seg.add(stripe);
    });
    for (let l = -len / 2; l <= len / 2 + 0.01; l += 2.6) {
      [-0.6, 0.6].forEach((s) => {
        const leg = box(0.12, BZ - 0.3, 0.12, mats.leg);
        leg.position.set(l, (BZ - 0.3) / 2, s);
        seg.add(leg);
        const post = box(0.05, 0.45, 0.05, mats.rail);
        post.position.set(l, BZ + 0.22, s * 1.2);
        seg.add(post);
      });
    }
    g.add(seg);
  }
  return { group: g, beltY: BZ + 0.05 };
}

function along(points, d) {
  let left = d;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len || i === points.length - 1) {
      const t = Math.min(1, left / len);
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ang: -Math.atan2(bz - az, bx - ax) };
    }
    left -= len;
  }
}
const pathLen = (p) => p.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]), 0);

export function buildFactory(L, { time = 0.3 } = {}) {
  const scene = new THREE.Group();
  const BD = L.D + 15;
  const tint = Object.fromEntries(L.TEAMS.map((t) => [t.id, t.tint]));
  const mats = {
    floor: new THREE.MeshPhysicalMaterial({ color: 0x9aa39f, roughness: 0.32, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    slab: std(0x5a5f66),
    wall: std(0xd9dde2, { roughness: 0.7 }),
    wallTrim: std(0x2f6db5, { roughness: 0.6 }),
    frame: std(0x2c3038, { metalness: 0.4, roughness: 0.5 }),
    belt: std(0x111216, { roughness: 0.6 }),
    roller: std(0x5a606b, { metalness: 0.7, roughness: 0.35 }),
    rail: std(0xf5c518, { roughness: 0.45, metalness: 0.2 }),
    hazard: std(0xf5c518, { roughness: 0.5 }),
    leg: std(0x6a707c, { metalness: 0.6, roughness: 0.4 }),
    desk: std(0x2f333b, { roughness: 0.55, metalness: 0.25 }),
    deskTop: std(0x40454f, { roughness: 0.4, metalness: 0.2 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.25, metalness: 0.3 }),
    pole: std(0x5a606b, { metalness: 0.6, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0xbfdcff, emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.1 }),
    mullion: std(0x6d7580, { metalness: 0.6, roughness: 0.4 }),
    steel: std(0x8a94a0, { metalness: 0.7, roughness: 0.35 }),
    beam: std(0x3f6fa8, { metalness: 0.4, roughness: 0.45 }),
    led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 }),
    crane: std(0xf2b705, { metalness: 0.3, roughness: 0.45 }),
  };

  // Floor slab and concrete with a grid and a yellow safety line round the edge.
  const slab = box(L.W, 0.6, BD, mats.slab);
  slab.position.set(L.W / 2, -0.3, BD / 2);
  scene.add(slab);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.W, BD), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(L.W / 2, 0.001, BD / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const gridMat = new THREE.LineBasicMaterial({ color: 0x8a938f });
  const gp = [];
  for (let x = 4; x < L.W; x += 4) gp.push(x, 0.01, 0, x, 0.01, BD);
  for (let z = 4; z < BD; z += 4) gp.push(0, 0.01, z, L.W, 0.01, z);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
  scene.add(new THREE.LineSegments(gg, gridMat));
  const edge = [[0.6, 0.6], [L.W - 0.6, 0.6], [L.W - 0.6, BD - 0.6], [0.6, BD - 0.6], [0.6, 0.6]];
  for (let i = 1; i < edge.length; i++) {
    const [ax, az] = edge[i - 1];
    const [bx, bz] = edge[i];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 1.2) {
      const t = d / len;
      const dash = box(0.7, 0.02, 0.12, mats.hazard);
      dash.position.set(ax + (bx - ax) * t, 0.02, az + (bz - az) * t);
      dash.rotation.y = -Math.atan2(bz - az, bx - ax);
      dash.castShadow = false;
      scene.add(dash);
    }
  }

  // Back walls with tall paned windows.
  const WH = 15;
  const wallR = box(L.W, WH, 0.3, mats.wall);
  wallR.position.set(L.W / 2, WH / 2, -0.15);
  scene.add(wallR);
  const wallL = box(0.3, WH, BD, mats.wall);
  wallL.position.set(-0.15, WH / 2, BD / 2);
  scene.add(wallL);
  const bandR = box(L.W, 1.6, 0.05, mats.wallTrim);
  bandR.position.set(L.W / 2, 0.8, 0.03);
  scene.add(bandR);
  const bandL = box(0.05, 1.6, BD, mats.wallTrim);
  bandL.position.set(0.03, 0.8, BD / 2);
  scene.add(bandL);
  const windowAt = (x0, x1, onLeft) => {
    const w = x1 - x0;
    const g = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, 5.6), mats.glass);
    pane.position.set(0, 0, 0.01);
    g.add(pane);
    for (let i = 1; i < Math.round(w / 1.1); i++) {
      const m = box(0.08, 5.6, 0.08, mats.mullion);
      m.position.set(-w / 2 + (i * w) / Math.round(w / 1.1), 0, 0.03);
      g.add(m);
    }
    for (let j = 1; j < 5; j++) {
      const m = box(w, 0.08, 0.08, mats.mullion);
      m.position.set(0, -2.8 + j * 1.12, 0.03);
      g.add(m);
    }
    const sill = box(w + 0.3, 0.12, 0.25, mats.wallTrim);
    sill.position.set(0, -2.86, 0.1);
    g.add(sill);
    if (onLeft) {
      g.rotation.y = Math.PI / 2;
      g.position.set(0.01, 9.6, (x0 + x1) / 2);
    } else g.position.set((x0 + x1) / 2, 9.6, 0.01);
    scene.add(g);
  };
  [[3, 8.2], [8.8, 14], [14.6, 19.8], [20.4, 25.6], [26.2, 31.4], [32, 37.2], [37.8, 43], [43.6, 48.8]].forEach(([a, b]) => windowAt(a, b, false));
  [[4, 9.2], [9.8, 15], [15.6, 20.8], [21.4, 26.6], [27.2, 32.4], [33, 38.2], [38.8, 44]].forEach(([a, b]) => windowAt(a, b, true));

  // The building's steel: columns on a grid, roof trusses running across, rows of LED high-bay panels, cable trays
  // and a yellow overhead crane on rails. The roof itself is cut away so the floor stays in view.
  const ROOF = 14.2;
  for (let x = 0; x <= L.W + 0.01; x += 11) {
    for (const z of [0.3, BD - 0.3]) {
      if (z > 1 && x > 0 && x < L.W) continue;
      const col = box(0.5, ROOF, 0.5, mats.beam);
      col.position.set(Math.max(0.3, Math.min(L.W - 0.3, x)), ROOF / 2, z);
      scene.add(col);
    }
    const truss = box(0.35, 0.6, BD, mats.beam);
    truss.position.set(Math.max(0.3, Math.min(L.W - 0.3, x)), ROOF, BD / 2);
    scene.add(truss);
    for (let z = 0; z < BD; z += 2.2) {
      const web = box(0.08, 1.3, 0.08, mats.steel);
      web.position.set(Math.max(0.3, Math.min(L.W - 0.3, x)), ROOF - 0.9, z + 1.1);
      web.rotation.x = (Math.floor(z / 2.2) % 2 ? 1 : -1) * 0.6;
      scene.add(web);
    }
    const chord = box(0.25, 0.2, BD, mats.steel);
    chord.position.set(Math.max(0.3, Math.min(L.W - 0.3, x)), ROOF - 1.6, BD / 2);
    scene.add(chord);
  }
  for (let x = 5.5; x < L.W; x += 11) {
    for (let z = 4; z < BD - 2; z += 7) {
      const panel = box(3.2, 0.12, 0.9, mats.led);
      panel.castShadow = false;
      panel.position.set(x, ROOF - 2.2, z);
      scene.add(panel);
      const housing = box(3.4, 0.14, 1.05, mats.steel);
      housing.position.set(x, ROOF - 2.1, z);
      scene.add(housing);
      const hang = box(0.04, 0.6, 0.04, mats.steel);
      hang.position.set(x, ROOF - 1.75, z);
      scene.add(hang);
    }
  }
  const tray = box(L.W, 0.15, 0.6, mats.steel);
  tray.position.set(L.W / 2, ROOF - 2.8, BD / 2 + 0.5);
  scene.add(tray);
  [2.2, BD - 2.2].forEach((z) => {
    const rail = box(L.W, 0.45, 0.4, mats.crane);
    rail.position.set(L.W / 2, ROOF - 3.2, z);
    scene.add(rail);
  });
  const bridge = box(0.7, 0.8, BD - 4, mats.crane);
  bridge.position.set(L.W * 0.62, ROOF - 3.0, BD / 2);
  scene.add(bridge);
  const hoist = box(1.2, 0.9, 1.2, std(0x30343d, { metalness: 0.5 }));
  hoist.position.set(L.W * 0.62, ROOF - 3.9, BD * 0.58);
  scene.add(hoist);
  const cable = box(0.05, 3.2, 0.05, std(0x222222));
  cable.position.set(L.W * 0.62, ROOF - 5.9, BD * 0.58);
  scene.add(cable);
  const hook = box(0.4, 0.5, 0.2, mats.crane);
  hook.position.set(L.W * 0.62, ROOF - 7.6, BD * 0.58);
  scene.add(hook);

  // Pallet racking along the left wall, loaded with cartons.
  const rackMat = std(0x2f6db5, { metalness: 0.4, roughness: 0.5 });
  const beamMat = std(0xf27a1a, { roughness: 0.5 });
  for (let z = 25.4; z < 33; z += 2.4) {
    for (const zz of [z, z + 2.2]) {
      [0.4, 1.9].forEach((x) => {
        const up = box(0.12, 6, 0.12, rackMat);
        up.position.set(x, 3, zz);
        scene.add(up);
      });
    }
    for (let lvl = 0; lvl < 3; lvl++) {
      const y = 0.4 + lvl * 2;
      [0.4, 1.9].forEach((x) => {
        const b = box(0.1, 0.16, 2.2, beamMat);
        b.position.set(x, y, z + 1.1);
        scene.add(b);
      });
      const carton = box(1.2, 1.1, 1.8, std(0xb78a5c, { roughness: 0.9 }));
      carton.position.set(1.15, y + 0.65, z + 1.1);
      scene.add(carton);
    }
  }

  // Green walkways painted between the lines.
  const walk = std(0x3f8f5e, { roughness: 0.4 });
  [[L.W / 2 + 5, 19.2, L.W - 12, 2.4]].forEach(([x, z, w, d]) => {
    const p = box(w, 0.02, d, walk);
    p.castShadow = false;
    p.position.set(x, 0.012, z);
    scene.add(p);
  });


  // Front annex, part 1: a three-storey office block with glass offices, one per team, each with a desk, chair and
  // monitor and the team's colour on its door. The robots go up to their office to think; the belts are where the
  // work moves.
  const glassWall = new THREE.MeshPhysicalMaterial({ color: 0xdff1ff, roughness: 0.05, metalness: 0, transmission: 0.85, thickness: 0.1, transparent: true, opacity: 0.35 });
  const frameMat = std(0x9aa3ad, { metalness: 0.7, roughness: 0.3 });
  const OFF_W = 5.4, OFF_D = 4.2, OFF_H = 3.4;
  L.TEAMS.forEach((t, i) => {
    const col = i % 3, level = Math.floor(i / 3);
    const x0 = 1.2 + col * (OFF_W + 0.4);
    const z0 = L.D + 1.2;
    const g = new THREE.Group();
    g.position.set(x0, level * (OFF_H + 0.45), z0);
    const fl = box(OFF_W, 0.08, OFF_D, std(0xc9b79a, { roughness: 0.6 }));
    fl.position.set(OFF_W / 2, 0.04, OFF_D / 2);
    fl.castShadow = false;
    g.add(fl);
    [[OFF_W / 2, 0, OFF_W, 0.06], [OFF_W / 2, OFF_D, OFF_W, 0.06], [0, OFF_D / 2, 0.06, OFF_D], [OFF_W, OFF_D / 2, 0.06, OFF_D]].forEach(([x, z, sx, sz]) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(sx, OFF_H, sz), glassWall);
      w.position.set(x, OFF_H / 2, z);
      g.add(w);
      const top = box(sx + 0.06, 0.1, sz + 0.06, frameMat);
      top.position.set(x, OFF_H, z);
      g.add(top);
    });
    [[0, 0], [OFF_W, 0], [0, OFF_D], [OFF_W, OFF_D]].forEach(([x, z]) => {
      const post = box(0.1, OFF_H, 0.1, frameMat);
      post.position.set(x, OFF_H / 2, z);
      g.add(post);
    });
    const door = box(1.2, 0.5, 0.08, std(t.tint, { emissive: t.tint, emissiveIntensity: 0.8 }));
    door.position.set(OFF_W / 2, OFF_H - 0.4, OFF_D + 0.05);
    g.add(door);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: textTexture(t.name, { size: 52, color: "#ffffff", bg: t.tint, w: 512, h: 96, align: "center" }), emissiveIntensity: 0.9 }));
    name.position.set(OFF_W / 2, OFF_H - 0.95, OFF_D + 0.06);
    g.add(name);
    // A desk of its own for each agent on the team, with its name on the monitor.
    t.robots.forEach((rid, j) => {
      const dx = 0.95 + j * 1.75;
      const desk = box(1.5, 0.07, 0.75, std(0xe9e4da, { roughness: 0.5 }));
      desk.position.set(dx, 1.55, 1.0);
      g.add(desk);
      [[-0.65, 0.7], [0.65, 0.7], [-0.65, 1.3], [0.65, 1.3]].forEach(([lx, lz]) => {
        const leg = box(0.05, 1.55, 0.05, frameMat);
        leg.position.set(dx + lx, 0.78, lz);
        g.add(leg);
      });
      const mon = box(0.95, 0.58, 0.04, std(0x111318, { roughness: 0.3 }));
      mon.position.set(dx, 2.05, 0.72);
      g.add(mon);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.5), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: textTexture(L.NAMES[rid] || rid, { size: 44, color: t.tint, bg: "#0a0c12", w: 384, h: 220, align: "center" }) }));
      glow.position.set(dx, 2.05, 0.745);
      g.add(glow);
      const seat = box(0.6, 0.1, 0.6, std(0x22252b));
      seat.position.set(dx, 1.0, 1.85);
      g.add(seat);
      const back = box(0.6, 0.8, 0.08, std(0x22252b));
      back.position.set(dx, 1.45, 2.15);
      g.add(back);
      const stem = box(0.06, 0.95, 0.06, frameMat);
      stem.position.set(dx, 0.5, 1.85);
      g.add(stem);
    });
    const plant = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), std(0x3f8f5e));
    plant.position.set(OFF_W - 0.35, 0.9, OFF_D - 0.5);
    g.add(plant);
    const pot = box(0.5, 0.5, 0.5, std(0xffffff));
    pot.position.set(OFF_W - 0.35, 0.25, OFF_D - 0.5);
    g.add(pot);
    scene.add(g);
  });

  // The office block's floors, columns, glass balcony rails and a steel stair up the side.
  const BLOCK_W = 3 * (OFF_W + 0.4) + 0.2;
  const slabMat = std(0xd6d9dd, { roughness: 0.7 });
  for (let level = 1; level <= 3; level++) {
    const y = level * (OFF_H + 0.45) - 0.22;
    const slab = box(BLOCK_W, 0.35, OFF_D + 2.0, slabMat);
    slab.position.set(1.0 + BLOCK_W / 2, y, L.D + 1.2 + (OFF_D + 2.0) / 2 - 0.1);
    scene.add(slab);
    const edge = box(BLOCK_W, 0.12, 0.08, mats.hazard);
    edge.position.set(1.0 + BLOCK_W / 2, y + 0.2, L.D + 1.2 + OFF_D + 1.9);
    scene.add(edge);
    if (level < 3) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(BLOCK_W, 1.1, 0.05), glassWall);
      rail.position.set(1.0 + BLOCK_W / 2, y + 0.75, L.D + 1.2 + OFF_D + 1.85);
      scene.add(rail);
      const cap = box(BLOCK_W, 0.06, 0.1, frameMat);
      cap.position.set(1.0 + BLOCK_W / 2, y + 1.3, L.D + 1.2 + OFF_D + 1.85);
      scene.add(cap);
    }
  }
  for (const x of [1.0, 1.0 + BLOCK_W]) for (const z of [L.D + 1.1, L.D + 1.2 + OFF_D + 1.85]) {
    const c = box(0.35, 3 * (OFF_H + 0.45), 0.35, mats.beam);
    c.position.set(x, (3 * (OFF_H + 0.45)) / 2, z);
    scene.add(c);
  }
  const stairX = 1.0 + BLOCK_W + 0.9;
  for (let st = 0; st < 26; st++) {
    const step = box(1.3, 0.12, 0.45, mats.steel);
    const yy = 0.15 + st * ((2 * (OFF_H + 0.45)) / 26);
    step.position.set(stairX, yy, L.D + 1.6 + (st % 13) * 0.42 + (st >= 13 ? 0 : 0));
    if (st >= 13) step.position.z = L.D + 1.6 + (12 - (st - 13)) * 0.42;
    step.position.x = st >= 13 ? stairX + 1.4 : stairX;
    scene.add(step);
  }
  [stairX, stairX + 1.4].forEach((x) => {
    const stringer = box(0.1, 2 * (OFF_H + 0.45), 0.1, mats.hazard);
    stringer.position.set(x + 0.7, OFF_H + 0.45, L.D + 1.6);
    scene.add(stringer);
  });

  // Front annex, part 2: the robotic storage field, a fenced grid of yellow shelf pods riding on orange drive units.
  const FX0 = 19, FX1 = L.W - 2, FZ0 = L.D + 1.5, FZ1 = BD - 1.5;
  const fence = std(0x2b2e33, { metalness: 0.5 });
  [[FX0, FZ0, FX1, FZ0], [FX1, FZ0, FX1, FZ1], [FX1, FZ1, FX0, FZ1], [FX0, FZ1, FX0, FZ0]].forEach(([ax, az, bx, bz]) => {
    const len = Math.hypot(bx - ax, bz - az);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.4), new THREE.MeshStandardMaterial({ color: 0x2b2e33, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    mesh.position.set((ax + bx) / 2, 1.2, (az + bz) / 2);
    mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
    scene.add(mesh);
    for (let d = 0; d <= len; d += 2.5) {
      const post = box(0.1, 2.4, 0.1, mats.hazard);
      post.position.set(ax + ((bx - ax) * d) / len, 1.2, az + ((bz - az) * d) / len);
      scene.add(post);
    }
    const top = box(len, 0.08, 0.08, fence);
    top.position.set((ax + bx) / 2, 2.4, (az + bz) / 2);
    top.rotation.y = -Math.atan2(bz - az, bx - ax);
    scene.add(top);
  });
  const podMat = std(0xf2c230, { roughness: 0.75 });
  const binMat = std(0x2c6fbf, { roughness: 0.7 });
  const driveMat = std(0xf07a1a, { roughness: 0.45, metalness: 0.2 });
  let n = 0;
  for (let x = FX0 + 1.6; x < FX1 - 1; x += 2.6) {
    for (let z = FZ0 + 1.6; z < FZ1 - 1; z += 2.6) {
      n++;
      if ((n * 7) % 11 === 0) continue;
      const lift = (n * 5) % 9 === 0 ? 0.25 : 0;
      const drive = box(1.1, 0.35, 1.1, driveMat);
      drive.position.set(x, 0.18, z);
      scene.add(drive);
      const pod = box(1.3, 3.2, 1.3, podMat);
      pod.position.set(x, 1.95 + lift, z);
      scene.add(pod);
      for (let lv = 0; lv < 4; lv++) {
        for (const side of [-1, 1]) {
          const bin = box(1.15, 0.55, 0.04, lv % 2 ? binMat : std(0xe9e4da));
          bin.position.set(x, 0.7 + lift + lv * 0.78, z + side * 0.67);
          scene.add(bin);
        }
      }
    }
  }
  // Two drive units out in the aisle, carrying pods to the line.
  [[FX0 + 3, FZ0 + 0.6], [FX0 + 12, FZ0 + 0.6]].forEach(([x, z]) => {
    const d = box(1.1, 0.35, 1.1, driveMat);
    d.position.set(x, 0.18, z);
    scene.add(d);
  });

  // An overhead tote conveyor on a steel gantry between the two lines, feeding a spiral at the end.
  const OY = 7.2, OZ = 17.4;
  const oc = box(L.W - 12, 0.3, 1.1, mats.frame);
  oc.position.set(L.W / 2 + 4, OY, OZ);
  scene.add(oc);
  [-0.55, 0.55].forEach((s) => {
    const r = box(L.W - 12, 0.4, 0.06, mats.hazard);
    r.position.set(L.W / 2 + 4, OY + 0.35, OZ + s);
    scene.add(r);
  });
  for (let x = 12; x < L.W - 2; x += 5) {
    [-0.5, 0.5].forEach((s) => {
      const leg = box(0.15, OY, 0.15, mats.leg);
      leg.position.set(x, OY / 2, OZ + s);
      scene.add(leg);
    });
  }
  for (let x = 12; x < L.W - 2; x += 1.6) {
    const tote = box(0.9, 0.45, 0.65, std(0xf2c230, { roughness: 0.6 }));
    tote.position.set(x, OY + 0.4, OZ);
    scene.add(tote);
  }
  for (let a = 0; a < 18; a++) {
    const ang = a * 0.7;
    const seg = box(1.1, 0.12, 0.6, mats.frame);
    seg.position.set(L.W - 3 + Math.cos(ang) * 1.1, OY - a * 0.38, OZ + Math.sin(ang) * 1.1);
    seg.rotation.y = -ang;
    scene.add(seg);
  }

  // Team bays: coloured floors edged in safety paint, with big bay numbers.
  const numbers = Object.fromEntries(L.PIPE_STAGES.map((s) => [s.team, s.n]));
  for (const t of L.TEAMS) {
    const row = L.ROWS[t.id];
    const xs = row.pad.map((p) => p[0]);
    const zs = row.pad.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const pad = box(x1 - x0, 0.12, z1 - z0, new THREE.MeshPhysicalMaterial({ color: darken(t.tint, 0.62), roughness: 0.35, clearcoat: 0.5 }));
    pad.position.set((x0 + x1) / 2, 0.06, (z0 + z1) / 2);
    pad.castShadow = false;
    scene.add(pad);
    [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]].forEach(([ax, az, bx, bz]) => {
      const len = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d < len; d += 0.8) {
        const t2 = (d + 0.25) / len;
        const dash = box(0.45, 0.02, 0.14, mats.hazard);
        dash.position.set(ax + (bx - ax) * t2, 0.13, az + (bz - az) * t2);
        dash.rotation.y = -Math.atan2(bz - az, bx - ax);
        dash.castShadow = false;
        scene.add(dash);
      }
    });
    const label = `${numbers[t.id] ? `${numbers[t.id]}  ` : ""}${t.name.toUpperCase()}`;
    scene.add(floorText(label, x0 + 0.4, z1 - 0.55, 0.14, 5.2, { size: 54, color: t.tint, w: 1024, h: 128 }));
    if (numbers[t.id]) scene.add(floorText(numbers[t.id], x0 + 4.4, z0 + 2.3, 0.14, 3, { size: 120, color: "rgba(255,255,255,0.22)", w: 256, h: 160 }));
  }

  // Floor belts from each bay to the Brand Brain.
  for (const t of L.TEAMS) scene.add(ribbon(L.ROWS[t.id].link, 0.42, 0.03, std(darken(t.tint, 0.7), { emissive: t.tint, emissiveIntensity: 0.25 })));
  scene.add(ribbon(L.CHIEF_LINK, 0.42, 0.03, std(0x7a2d5c, { emissive: 0xff4fa3, emissiveIntensity: 0.25 })));

  // The two production line conveyors, with phone cards and parcels riding them.
  const lineA = conveyor(L.PIPE, mats);
  const lineB = conveyor(L.PIPE_B, mats);
  scene.add(lineA.group, lineB.group);
  const cardMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 });
  const lenA = pathLen(L.PIPE);
  for (let d = 1; d < lenA - 1; d += 3.2) {
    const p = along(L.PIPE, (d + time * 7) % lenA);
    let c = 0xe8eaf0;
    for (const s of L.PIPE_STAGES) if (p.x >= s.at[0] - 0.01 || p.z > L.PIPE[1][1] + 0.1) c = new THREE.Color(tint[s.team]).getHex();
    const phone = new THREE.Group();
    const body = box(0.55, 0.95, 0.08, std(0x0c0d10, { roughness: 0.3 }));
    phone.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.8), cardMat(c));
    scr.position.z = 0.045;
    phone.add(scr);
    phone.position.set(p.x, lineA.beltY + 0.5, p.z);
    phone.rotation.y = Math.PI / 4;
    scene.add(phone);
  }
  const lenB = pathLen(L.PIPE_B);
  for (let d = 1; d < lenB - 1; d += 3.2) {
    const p = along(L.PIPE_B, (d + time * 7) % lenB);
    const parcel = box(0.8, 0.6, 0.7, std(0xa77b50, { roughness: 0.85 }));
    parcel.position.set(p.x, lineB.beltY + 0.3, p.z);
    parcel.rotation.y = 0.2;
    scene.add(parcel);
    const tape = box(0.82, 0.04, 0.12, std(0xd9c39a));
    tape.position.set(p.x, lineB.beltY + 0.61, p.z);
    tape.rotation.y = 0.2;
    scene.add(tape);
  }

  // Desks, hanging screens and robots.
  const robotMats = materials(0xbfe6ff);
  const robots = [];
  let k = 0;
  for (const [id, s] of Object.entries(L.SPOTS)) {
    const t = tint[s.team];
    const desk = new THREE.Group();
    const top = box(2.3, 0.12, 0.95, mats.deskTop);
    top.position.y = 2.0;
    desk.add(top);
    const body = box(2.2, 1.8, 0.85, mats.desk);
    body.position.y = 0.95;
    desk.add(body);
    const strip = box(2.2, 0.06, 0.02, std(t, { emissive: t, emissiveIntensity: 1.4 }));
    strip.position.set(0, 1.85, 0.44);
    desk.add(strip);
    const kb = box(1.0, 0.05, 0.35, std(0x15171b));
    kb.position.set(0, 2.08, 0.15);
    desk.add(kb);
    desk.position.set(s.cx, 0.12, s.cy);
    scene.add(desk);

    const sy = s.cy - L.SCREEN.back;
    const pole = box(0.12, 4.6, 0.12, mats.pole);
    pole.position.set(s.cx, 2.3 + 0.12, sy);
    scene.add(pole);
    const screen = box(2.6, 1.6, 0.12, mats.screen);
    screen.position.set(s.cx, 5.5, sy);
    scene.add(screen);
    const label = textTexture(L.NAMES[id] || id, { size: 46, color: t, bg: "#0a0c12", w: 512, h: 300, align: "center" });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 1.45), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 1.1, roughness: 0.3 }));
    glow.position.set(s.cx, 5.5, sy + 0.065);
    scene.add(glow);
    const bezel = box(2.66, 0.06, 0.14, std(t, { emissive: t, emissiveIntensity: 1.2 }));
    bezel.position.set(s.cx, 4.68, sy);
    scene.add(bezel);

    const { root, joints } = buildRobot(robotMats, { face: "mirror" });
    const working = k % 3 !== 1;
    const a = (working ? ANIM.work : ANIM.idle)(((k * 0.37) % 1));
    applyPose(joints, a.pose);
    root.scale.setScalar(M_TO_TILE);
    root.position.set(s.cx, 0.12, s.cy + 0.95);
    root.rotation.y = 0;
    scene.add(root);
    robots.push(root);
    k++;
  }

  // Chief of Staff on a raised dais.
  const [d0, d1] = L.CHIEF.dais;
  const dais = box(d1 - d0, 0.5, d1 - d0, std(0x2a2340, { roughness: 0.5 }));
  dais.position.set((d0 + d1) / 2, 0.25, (d0 + d1) / 2);
  scene.add(dais);
  const edgeMat = std(0xff4fa3, { emissive: 0xff4fa3, emissiveIntensity: 1.2 });
  const w = d1 - d0;
  [[(d0 + d1) / 2, d0, w, 0.1], [(d0 + d1) / 2, d1, w, 0.1], [d0, (d0 + d1) / 2, 0.1, w], [d1, (d0 + d1) / 2, 0.1, w]].forEach(([x, z, sx, sz]) => {
    const e = box(sx, 0.08, sz, edgeMat);
    e.position.set(x, 0.52, z);
    scene.add(e);
  });
  const chief = buildRobot(robotMats, { face: "mirror" });
  applyPose(chief.joints, ANIM.idle(0.2).pose);
  chief.root.scale.setScalar(M_TO_TILE * 1.25);
  chief.root.position.set(L.CHIEF.x, 0.53, L.CHIEF.y);
  chief.root.rotation.y = Math.PI / 4;
  scene.add(chief.root);

  // The Brand Brain: a glowing core on a pedestal.
  const ped = box(3, 0.6, 3, std(0x231c36, { roughness: 0.4 }));
  ped.position.set(L.CORE.x, 0.3, L.CORE.y);
  scene.add(ped);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 3), new THREE.MeshPhysicalMaterial({ color: 0x9b6bff, emissive: 0x7a3dff, emissiveIntensity: 1.6, roughness: 0.15, transmission: 0.2, clearcoat: 1 }));
  core.position.set(L.CORE.x, 3.2, L.CORE.y);
  scene.add(core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.06, 12, 64), new THREE.MeshStandardMaterial({ color: 0xff4fa3, emissive: 0xff4fa3, emissiveIntensity: 1.5 }));
  ring.rotation.x = Math.PI / 2.3;
  ring.position.copy(core.position);
  scene.add(ring);
  const coreLight = new THREE.PointLight(0x8a5bff, 40, 18, 1.6);
  coreLight.position.set(L.CORE.x, 3.5, L.CORE.y);
  scene.add(coreLight);

  // Schedule board at the end of the content line.
  const board = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.4), new THREE.MeshStandardMaterial({ map: textTexture("06  SCHEDULE", { size: 70, color: "#111318", bg: "#f5c518", w: 1024, h: 470 }), roughness: 0.6 }));
  board.position.set(L.W - 1.2, 3.2, L.PIPE[1][1] + 5.1);
  board.rotation.y = Math.PI / 2;
  scene.add(board);

  // Warm work lights over each bay.
  for (const t of L.TEAMS) {
    const row = L.ROWS[t.id];
    const [cx, cy] = row.at[1];
    const lamp = new THREE.PointLight(0xfff3e0, 22, 14, 1.6);
    lamp.position.set(cx, 9.5, cy + 0.5);
    scene.add(lamp);
  }
  return { scene, robots };
}
