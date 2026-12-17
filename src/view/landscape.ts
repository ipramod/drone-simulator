import { type Obstacle } from "../sim/flight.ts";
import { locations, boundary, type LocationId } from "../sim/locations.ts";
import { buildMetro } from "./cities.ts";
import { buildRoom } from "./indoor.ts";
import { ground, water, lakeEdge, roadWidth, roadX, random } from "../sim/terrain.ts";
import { Mesh, type Point, sky, cloud, lake, pad, windowLight, mix, tau, tint } from "./mesh.ts";

export const houses = [
  [20, -23, 6.4, 5, 3.6],
  [25, -31, 5, 6, 3.1],
  [21, -39, 4.5, 5, 3],
  [16, -54, 6, 5, 4],
  [11, -64, 5, 6, 3],
  [14, -73, 7, 6, 3.5],
  [-20, -4, 5, 4, 3],
  [-27, -1, 4, 4, 2.8],
  [-38, 1, 7, 5, 3.2],
  [-45, 15, 5, 5, 3],
  [-36, 16, 5, 4, 4],
  [13, 8, 6, 6, 3.7],
  [14, 24, 4, 5, 2.6],
  [-7, 35, 5, 4, 3],
  [-8, 44, 6, 5, 3.5],
  [-20, 58, 6, 5, 4],
  [-45, 63, 5, 5, 3],
  [-97, -54, 6, 5, 3.5],
  [-96, -46, 5, 6, 4],
  [-11, -115, 6, 5, 4],
  [0, -122, 5, 6, 4],
];

export const villages = [
  { x: -340, z: -330 },
  { x: 285, z: -270 },
  { x: -295, z: 250 },
  { x: 320, z: 310 },
  { x: -22, z: 245 },
  { x: 39, z: -386 },
];
for (const { x, z } of villages) {
  for (const dx of [-15, 0, 15])
    for (const dz of [-26, -13, 13, 26]) {
      if (Math.abs(x + dx - roadX(z + dz)) < 9) continue;
      houses.push([x + dx, z + dz, 7 + Math.abs(dx) / 10, 7, dz < 0 ? 4 : 5]);
    }
}

function mountains(m: Mesh, rand: () => number) {
  // Concentric ridgelines. Each summit breaks into smaller, offset rock faces.
  for (let layer = 0; layer < 3; layer++) {
    const n = 144,
      base = 986 - layer * 103;
    const at = (i: number, j: number): Point => {
      const a = (i * tau) / n,
        t = j / 5;
      const angle = a + 0.015 * Math.sin(i * 32 + j * 2.43 + layer);
      const r = base + 42 * t + 13 * Math.sin(a * 9 + layer * 5) + 19 * Math.sin(i * 17.5 + j);
      const ridge =
        0.56 +
        0.23 * Math.cos(9 * a + 0.3 + layer * 2) +
        0.13 * Math.sin(19 * a + 2.1 * layer) +
        0.11 * Math.cos(27 * a + layer * 4);
      const h = (0.31 - layer * 0.07) * base * ridge;
      const y = -12 * (1 - t) + h * t + 0.023 * base * Math.sin(i * 7.7 + j * 27.3);
      return [Math.sin(angle) * r, y, -Math.cos(angle) * r];
    };
    function face(a: Point, b: Point, c: Point) {
      const steep = (b[1] - a[1]) / (0.06 * base);
      const l = Math.max(0.7, Math.min(1.35, 1 - steep * 0.39 + 0.14 * rand()));
      const rockColor = tint([0x8196b3, 0x637e99, 0x477074][layer], l);
      const snowColor = tint(0xe9f2fc, Math.min(1.08, l * 0.54 + 0.51));
      const snowH = (layer === 0 ? 0.169 : 0.151) * base;
      // Clip a triangle at a broken snow line instead of painting a flat cap.
      const snow = (p: Point) => p[1] - snowH * (1 + 0.105 * Math.cos(p[0] * 0.42 + p[2] * 0.22));
      const points = [a, b, c];
      if (layer === 2 || points.every((p) => snow(p) < 0)) {
        m.tri(a, b, c, rockColor);
        return;
      }
      const top: Point[] = [],
        bottom: Point[] = [];
      for (let i = 0; i < 3; i++) {
        const p = points[i],
          q = points[(i + 1) % 3];
        (snow(p) > 0 ? top : bottom).push(p);
        if (snow(p) > 0 !== snow(q) > 0) {
          const edge = mix(p, q, snow(p) / (snow(p) - snow(q)));
          top.push(edge);
          bottom.push(edge);
        }
      }
      for (const poly of [top, bottom])
        for (let j = 2; j < poly.length; j++) {
          m.tri(poly[0], poly[j - 1], poly[j], poly === top ? snowColor : rockColor);
        }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 5; j++) {
        const a = at(i, j),
          b = at((i + 1) % n, j),
          c = at((i + 1) % n, j + 1),
          d = at(i, j + 1);
        face(a, b, d);
        face(d, c, b);
      }
  }
}

function skyDome(m: Mesh, rand: () => number) {
  m.kind = sky;
  m.box(0, 0, 0, 3520, 3520, 3520, 0xffffff);
  m.kind = cloud;
  for (let i = 0; i < 34; i++) {
    const t = (tau * i) / 34 + 0.04 * rand(),
      r = 780;
    const x = Math.sin(t) * r,
      z = -Math.cos(t) * r,
      y = 157 + rand() * 225;
    const w = 17 + rand() * 35;
    for (let j = -2; j <= 2; j++) {
      const h = w * (0.2 + 0.18 * rand()) * (1 - Math.abs(j) * 0.22);
      m.rock(x + w * 0.49 * j, y + h * 0.6, z + rand() * 7, w * 0.63, h, 17, 0xffffff, rand);
    }
  }
  m.kind = 0;
}

function land(m: Mesh, rand: () => number) {
  function tile(x: number, z: number, s: number) {
    const spot = (x: number, z: number): Point => [x, ground(x, z), z];
    const p = spot(x, z),
      q = spot(x + s, z),
      r = spot(x + s, z + s),
      u = spot(x, z + s);
    if ([p, q, r, u].every((t) => t[1] === water)) return;
    const patch = Math.sin(0.48 * x + z * 0.28) * 0.035 + Math.sin(0.27 * x - 0.34 * z) * 0.04;
    const base = lakeEdge(x + s / 2, z + s / 2) < 1.2 ? 0xe6cf96 : Math.hypot(x, z) < 6 ? 0xa4be53 : 0x8fb64f;
    const l = 0.95 + patch + rand() * 0.09;
    m.tri(p, q, u, tint(base, l));
    m.tri(q, r, u, tint(base, l + 0.036 * rand()));
  }
  for (let x = -248; x < 248; x += 8)
    for (let z = -248; z < 248; z += 8) {
      const beach = Math.abs(lakeEdge(x + 4, z + 4)) < 8;
      const s = beach
        ? 0.5
        : Math.max(Math.abs(x + 4), Math.abs(z + 4)) < 24
          ? 1
          : Math.max(Math.abs(x + 4), Math.abs(z + 4)) < 96
            ? 2
            : 8;
      for (let i = 0; i < 8; i += s) for (let j = 0; j < 8; j += s) tile(x + i, z + j, s);
    }
  // Coarser grass tiles extend the meadow past the flyable corners.
  for (let x = -808; x < 808; x += 16) {
    for (let z = -808; z < 808; z += 16) {
      if (Math.abs(x + 8) < 248 && Math.abs(z + 8) < 248) continue;
      tile(x, z, 16);
    }
  }
  m.kind = lake;
  m.quad(
    [-110, water + 0.012, -115],
    [23, water + 0.012, -115],
    [23, water + 0.012, 3],
    [-110, water + 0.012, 3],
    0x27afc3,
  );
  m.kind = 0;
  for (let i = 0; i < 570; i++) {
    const x = -100 + rand() * 118,
      z = -rand() * 109;
    if (lakeEdge(x, z) > -1) continue;
    const w = 0.13 + rand() * 1.1;
    m.tri(
      [x - w, water + 0.04, z],
      [x + w, water + 0.04, z],
      [x, water + 0.04, z + 0.055 + rand() * 0.11],
      rand() > 0.22 ? 0x66d2ce : 0xe3fcf2,
    );
  }
  const road = (z: number, d: number, y: number): Point => [roadX(z) + d, ground(roadX(z) + d, z) + y, z];
  function stripe(z: number, from: number, to: number, h: number, c: number) {
    m.quad(road(z, from, h), road(z, to, h), road(z + 0.5, to, h), road(z + 0.5, from, h), c);
  }
  for (let z = -560; z < 560; z += 0.5) {
    const w = roadWidth / 2;
    stripe(z, -w - 0.28, w + 0.28, 0.028, 0xc9bd91);
    stripe(z, -w, w, 0.043, 0x626b72);
    stripe(z, -w + 0.12, -w + 0.22, 0.08, 0xe4e6d9);
    stripe(z, w - 0.22, w - 0.12, 0.08, 0xe4e6d9);
    if (Math.abs(z % 4) < 1.65) stripe(z, -0.059, 0.059, 0.078, 0xffdc75);
  }
}

function house(m: Mesh, obs: Obstacle[], index: number) {
  const [x, z, w, d, h] = houses[index];
  const y = ground(x, z) - 0.25,
    e = y + h,
    top = e + w * 0.36,
    a = x - w / 2,
    b = x + w / 2;
  const roof = [0xcb5534, 0x4f5964, 0x993e27, 0xd96237][index % 4],
    stucco = 0xffe2b6,
    trim = 0x653a26;
  obs.push({ x, z, w: w + 0.72, d: d + 0.72, h: top });
  m.box(x, y + h * 0.47, z, w, h * 1.06, d, stucco);
  m.box(x, y + 0.3, z, w + 0.16, 0.65, d + 0.16, 0x928472);
  m.box(x, e - 0.21, z, w + 0.08, 0.42, d + 0.08, trim);
  for (const s of [-1, 1]) {
    const f = z + (s * d) / 2;
    m.tri([a, e, f], [b, e, f], [x, top, f], 0xb57447);
    m.box(x, e + 0.42, f, 0.8, 0.82, 0.1, trim);
    m.kind = windowLight;
    m.box(x, e + 0.42, f, 0.65, 0.68, 0.12, 0x6194a2);
    m.kind = 0;
    for (const j of [-1, 1]) {
      const xx = x + j * w * 0.29;
      m.box(xx, y + h * 0.52, f, w * 0.22, h * 0.37, 0.11, trim);
      m.kind = windowLight;
      m.box(xx, y + h * 0.52, f, w * 0.17, h * 0.29, 0.14, 0x52727e);
      m.box(x + (j * w) / 2, y + h * 0.52, z + s * d * 0.26, 0.13, h * 0.32, w * 0.17, 0x4c6271);
      m.kind = 0;
      m.box(xx, y + h * 0.52, f, 0.07, h * 0.32, 0.16, 0xfcede0);
    }
    m.box(x, y + 1.21, f, 0.84, 2.22, 0.21, trim);
    const end = x + s * (w / 2 + 0.46),
      f1 = z - d / 2 - 0.45,
      f2 = z + d / 2 + 0.45;
    m.quad(
      [x, top + 0.1, f1],
      [x, top + 0.1, f2],
      [end, e - 0.18, f2],
      [end, e - 0.18, f1],
      tint(roof, s < 0 ? 1.18 : 0.82),
    );
    m.box(end, e - 0.26, z, 0.12, 0.18, d + 0.93, trim);
    for (const zz of [f1, f2]) m.tube([x, top + 0.06, zz], [end, e - 0.22, zz], 0.105, 0.105, trim, 5);
  }
  m.box(x + w * 0.22, top - 0.23, z - 0.63, 0.62, 1.82, 0.61, 0xa19982);
  m.box(x + w * 0.22, top + 0.7, z - 0.63, 0.77, 0.2, 0.77, 0x534739);
}

function trees(m: Mesh, obs: Obstacle[], rand: () => number) {
  function pine(x: number, z: number, h: number, deciduous = false) {
    const y = ground(x, z),
      w = h * (deciduous ? 0.28 : 0.217),
      r = Math.hypot(x, z);
    if (
      y < water + 0.2 ||
      Math.abs(x - roadX(z)) < w + 2.43 ||
      houses.some(([u, v, b, d]) => Math.abs(u - x) < b / 2 + w && Math.abs(v - z) < d / 2 + w)
    )
      return;
    if (Math.max(Math.abs(x), Math.abs(z)) < boundary + 4)
      obs.push({ x, z, w: 1.45 * w, d: 1.45 * w, h: y + h });
    const color = tint(
      [0x175849, 0x287352, 0x316c4c, 0x2d6850, 0x47834c][Math.floor(rand() * 5)],
      0.87 + rand() * 0.27,
    );
    if (r > 82) {
      m.tube([x, y - 0.24, z], [x, y + h, z], w, 0, color, 5, false);
      return;
    }
    m.cylinder(x, y - 0.22, z, h * 0.04, h * 0.68, 0x6a4830, 6);
    const center: Point = [x, ground(x, z) + 0.06, z];
    function at(a: number): Point {
      const u = x + h * 0.31 + w * 1.76 * Math.sin(a),
        v = z - h * 0.21 + w * 1.15 * Math.cos(a);
      return [u, ground(u, v) + 0.046, v];
    }
    for (let i = 0; i < 9; i++) m.tri(center, at((tau * i) / 9), at((tau * (i + 1)) / 9), 0x668f45);
    if (deciduous) {
      m.rock(x, y + h * 0.66, z, w, h * 0.36, w, rand() > 0.4 ? 0x76a438 : 0xc3b832, rand);
    } else
      for (let i = 0; i < 3; i++) {
        const a: Point = [x, y + h * (0.17 + i * 0.22), z];
        const b: Point = [x, y + h * (0.62 + i * 0.19), z];
        m.tube(a, b, w * (1 - 0.18 * i), 0, tint(color, 0.85 + i * 0.14), 7);
      }
  }
  for (const [x, z, h] of [
    [-5.85, -5.6, 3.35],
    [-7.35, -8.7, 4.25],
    [-10.1, -8.8, 6.1],
    [-13, -10, 4.1],
    [7.7, -17.6, 3.9],
    [8.5, -22, 4.4],
    [8, -26, 5],
    [16, -32, 5],
    [18, -47, 6],
    [13, -49, 5],
    [10, -75, 6],
    [-4, 6, 4],
    [6, 5, 5],
  ])
    pine(x, z, h);
  for (let i = 0; i < 2500; i++) {
    const x = (rand() - 0.5) * 400,
      z = (rand() - 0.5) * 400,
      r = Math.hypot(x, z);
    if (r < 19 || (r < 42 && x < 17 && x > -16 && z < 0)) continue;
    pine(x, z, 2.2 + rand() * 6, rand() < 0.16);
  }
  for (let i = 0; i < 6900; i++) {
    const x = (rand() - 0.5) * 1160,
      z = (rand() - 0.5) * 1160;
    if (Math.max(Math.abs(x), Math.abs(z)) < 200) continue;
    if (Math.sin(x / 37) * Math.cos(z / 29) > 0.48) continue;
    pine(x, z, 4.2 + rand() * 9);
  }
  for (let i = 0; i < 240; i++) {
    const a = rand() * tau,
      r = rand() * 36 + 5;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      y = ground(x, z);
    if (y <= water || Math.abs(x - roadX(z)) < 3 || (z < 0 && Math.abs(x) < 4.6)) continue;
    const h = 0.12 + rand() * 0.58;
    m.rock(x, y, z, h * 1.4, h, h, tint(0x8e938a, 0.83 + rand() * 0.37), rand, 5);
    if (h > 0.4) obs.push({ x, z, w: h * 2, d: h * 1.5, h: y + h });
  }
  for (let i = 0; i < 1600; i++) {
    const a = rand() * tau,
      r = 2.1 + Math.pow(rand(), 1.5) * 11;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      y = ground(x, z) - 0.018;
    if (Math.abs(x - roadX(z)) < 2.8 || y < water) continue;
    const h = 0.06 + rand() * 0.16;
    for (let j = -1; j <= 1; j++) {
      const u = x + j * h * 0.27;
      m.tri(
        [u - h * 0.14, y, z],
        [u + h * 0.16, y, z + 0.02],
        [u + j * h * 0.28, y + h * (1 - 0.26 * Math.abs(j)), z - 0.02],
        [0x759738, 0x89a233, 0xbfd35a, 0xdac951][i % 4],
      );
    }
    if (rand() < 0.1)
      m.tri(
        [x - 0.044, y + h, z],
        [x + 0.043, y + h, z],
        [x, y + h + 0.072, z],
        rand() > 0.5 ? 0xfff5d9 : 0xffbb2b,
      );
  }
}

function airfield(m: Mesh, obs: Obstacle[], location: LocationId) {
  const { x: cx, z: cz } = locations[location].checkpoint;
  const cy = ground(cx, cz, location);
  const pole = location === "indoor" ? 3.8 : 7.8;
  m.ring(cx, cy + 0.18, cz, 2.5, 3, 0xffb817);
  m.cylinder(cx, cy, cz, 0.07, pole, 0x444b55);
  m.tri([cx, cy + pole, cz], [cx + 2.8, cy + pole - 0.7, cz], [cx, cy + pole - 1.4, cz], 0xffac11);
  obs.push({ x: cx, z: cz, w: 0.25, d: 0.25, h: cy + pole });
  m.kind = pad;
  m.cylinder(0, -0.15, 0, 2.04, 0.172, 0x3c4751, 80);
  m.ring(0, 0.024, 0, 1.93, 2.04, 0x889198);
  m.ring(0, 0.027, 0, 1.58, 1.68, 0xffc037);
  m.ring(0, 0.026, 0, 1.735, 1.76, 0xe4e7e2);
  for (let i = 0; i < 24; i++) {
    m.ring(0, 0.028, 0, 1.94, 2.038, i % 2 ? 0xffbf39 : 0x252d34, (tau * i) / 24, (tau * (i + 1)) / 24);
    if (i % 3 === 0) m.ring(0, 0.029, 0, 1.34, 1.5, 0xf7f4e8, (tau * i) / 24 - 0.022, (tau * i) / 24 + 0.022);
  }
  for (const s of [-1, 1]) m.box(0.47 * s, 0.03, 0, 0.27, 0.004, 1.72, 0xfbfbec);
  m.box(0, 0.03, 0, 0.7, 0.004, 0.26, 0xfbfbec);
  m.kind = 0;
  if (location !== "alpine") return;
  // Windsock at the right edge of the landing field.
  const x = 4.05,
    z = -4.5,
    y = ground(x, z);
  m.cylinder(x, y, z, 0.048, 3.48, 0xdbd8cd);
  m.cylinder(x, y, z, 0.12, 0.35, 0x505d62);
  m.cylinder(x, y + 3.45, z, 0.08, 0.12, 0xff6321);
  obs.push({ x, z, w: 0.16, d: 0.16, h: y + 3.6 });
  const tip = (t: number): Point => [x + 0.1 + 1.53 * t, y + 3.29 - 0.12 * t - 0.34 * t * t, z - 0.35 * t];
  for (let i = 0; i < 5; i++)
    m.tube(
      tip(i / 5),
      tip((i + 1) / 5),
      0.235 - i * 0.025,
      0.21 - i * 0.025,
      i % 2 ? 0xfffaf0 : 0xff531c,
      12,
    );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (2.7 + i * 1.55),
        z = -3.7 + i * 0.22,
        y = ground(x, z);
      if (Math.abs(x - roadX(z)) < 2.8) break;
      m.box(x, y + 0.29, z, 0.093, 0.74, 0.1, 0xa57546);
      obs.push({ x, z, w: 0.13, d: 0.13, h: y + 0.68 });
      if (i > 0) {
        const u = x - s * 1.55,
          v = z - 0.22;
        for (const h of [0.23, 0.51])
          m.tube([x, y + h, z], [u, ground(u, v) + h, v], 0.053, 0.053, 0xba8b55, 5);
        obs.push({ x: (x + u) / 2, z: (z + v) / 2, w: 1.55, d: 0.09, h: ground(u, v) + 0.54 });
      }
    }
  }
}

export function landscape(location: LocationId = "alpine") {
  const mesh = new Mesh(),
    obstacles: Obstacle[] = [];
  const rand = random(5392);
  if (location !== "indoor") skyDome(mesh, rand);
  if (location !== "alpine") {
    if (location === "indoor") buildRoom(mesh, obstacles);
    else buildMetro(mesh, obstacles);
    airfield(mesh, obstacles, location);
    return { mesh, obstacles };
  }
  mountains(mesh, rand);
  land(mesh, rand);
  houses.forEach((_, i) => house(mesh, obstacles, i));
  trees(mesh, obstacles, rand);
  airfield(mesh, obstacles, location);
  return { mesh, obstacles };
}
