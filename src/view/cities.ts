import { river, mapExtent } from "../sim/locations.ts";
import type { Obstacle } from "../sim/flight.ts";
import { random, water } from "../sim/terrain.ts";
import { Mesh, asphalt, facade, lake, windowLight, tau } from "./mesh.ts";
import { cityPlan } from "./cityPlan.ts";

export function buildMetro(m: Mesh, obs: Obstacle[]) {
  const { west, east, crossings } = river;
  const { blocks, trees, districts, lots, vehicles, boats } = cityPlan();
  const rand = random(229);
  const surface = (x: number, z: number, w: number, d: number, y: number, color: number) =>
    m.quad(
      [x - w / 2, y, z - d / 2],
      [x + w / 2, y, z - d / 2],
      [x + w / 2, y, z + d / 2],
      [x - w / 2, y, z + d / 2],
      color,
    );
  function solid(x: number, z: number, w: number, d: number, h: number, color: number, bottom = 0) {
    m.box(x, (bottom + h) / 2, z, w, h - bottom, d, color);
    obs.push({ x, z, w, d, h, bottom });
  }
  const span = mapExtent + 120;
  m.kind = asphalt;
  surface((east + span) / 2, 0, span - east, span * 2, 0, 0x676f79);
  surface((west - span) / 2, 0, span + west, span * 2, 0, 0x676f79);
  m.kind = lake;
  surface((west + east) / 2, 0, east - west, span * 2, water, 0x429ac0);
  m.kind = 0;
  for (const x of [west, east]) solid(x, 0, 0.2, span * 2, 0, 0xb4a692, water);
  for (const { x, z, park } of lots) {
    if (!park) continue;
    surface(x, z, 19, 19, 0.05, 0x8bb457);
    surface(x, z, 2, 19, 0.1, 0xecd9bb);
  }
  // A single box per facade keeps the geometry independent of the number of floors.
  for (const { x, z, w, d, h, color } of blocks) {
    m.kind = facade;
    solid(x, z, w, d, h, color);
    m.kind = 0;
    if (h > 18) solid(x, z, w * 0.56, d * 0.6, h + 2.3, 0xb7c1c3, h);
    else if (rand() > 0.53) solid(x + 1, z, 2.8, 3.1, h + 1.4, 0x667780, h);
  }
  for (const { x, z, bus } of vehicles) {
    const d = bus ? 7 : 3.7,
      h = bus ? 2.9 : 1.46;
    solid(x, z, 1.75, d, h * 0.56, bus ? 0xce5646 : rand() > 0.55 ? 0xf2b940 : 0xe9f1f4);
    solid(x, z, 1.63, d * (bus ? 0.98 : 0.62), h, 0x394e63, h * 0.56);
    surface(x, z, 1.62, d * (bus ? 0.98 : 0.62), h + 0.015, 0xfff3dc);
  }
  for (const { x, z } of boats) {
    solid(x, z, 4.4, 12, water + 1.1, 0xb64839, water);
    solid(x, z + 2, 3.8, 5, water + 3.1, 0xfff0dc, water + 1.1);
    m.box(x, water + 2.5, z + 2, 3.85, 0.6, 5.05, 0x234458);
  }
  for (const z of crossings) {
    const center = (east + west) / 2;
    solid(center, z, east - west, 8, 1.2, 0x727987, 0);
    for (const x of [west + 36, east - 36]) {
      solid(x, z, 2, 8, 1.2, 0xbbc3c5, water);
      for (const s of [-1, 1]) {
        const v = z + s * 3.8;
        solid(x, v, 1.4, 1.4, 24, 0xebe9dd, 1.2);
        for (let i = -6; i <= 6; i++) {
          if (!i) continue;
          m.tube([x, 24 - Math.abs(i) * 0.5, v], [x + i * 5.8, 1.2, v], 0.12, 0.12, 0xe8e7db, 5);
        }
      }
    }
  }
  // Central promenade with a clear approach under the twin towers.
  for (const s of [-1, 1]) {
    const x = s * 14;
    m.kind = facade;
    solid(x, -62, 12, 16, 31, 0x85b9ce);
    solid(x, -62, 9, 13, 36, 0x6f9bb6, 31);
    m.kind = 0;
    for (const dx of [-5.8, 5.8]) m.box(x + dx, 15.48, -62, 0.6, 30.96, 16.3, 0xeee2cf);
    for (let z = -41; z < 20; z += 10) {
      m.cylinder(s * 6, 0, z, 0.11, 3.4, 0x2e4453, 6);
      m.kind = windowLight;
      m.cylinder(s * 6, 3.4, z, 0.29, 0.6, 0xffefbc, 8);
      m.kind = 0;
      obs.push({ x: s * 6, z, w: 0.45, d: 0.45, h: 4 });
    }
  }
  solid(0, -62, 16, 6, 16, 0x31647b, 12);
  for (const h of [12, 16]) m.box(0, h, -62, 15.96, 0.4, 6.5, 0xe8e1c8);
  for (let x = -7; x < 8; x += 2) m.box(x, 14, -62, 0.13, 4, 6.1, 0x9ebcc3);
  for (const { x, z, h } of trees) {
    const near = Math.abs(x) < 65 && Math.abs(z) < 100;
    m.cylinder(x, 0, z, 0.32, h * 0.8, 0x795438, 5);
    if (near) m.rock(x, h * 0.82, z, 2.25, 2.15, 2.25, rand() > 0.5 ? 0x538647 : 0x709b42, rand);
    else m.tube([x, h * 0.47, z], [x, h + 1, z], 2.3, 1.35, rand() > 0.5 ? 0x34725b : 0x58954b, 6);
    obs.push({ x, z, w: 3.8, d: 3.8, h: near ? h * 0.82 + 2.3 : h + 1 });
  }
  for (const { name, x, z } of districts) {
    surface(x, z, 90, 90, 0.03, 0xe2d5bc);
    if (name === "Cricket ground") {
      m.ring(x, 0.08, z, 0, 39, 0x69a356);
      m.ring(x, 0.09, z, 29, 29.4, 0xffffff);
      surface(x, z, 4, 20, 0.12, 0xeac689);
      for (let i = 0; i < 36; i++) {
        if (i % 9 === 0) continue;
        const a = (tau * i) / 36;
        const u = x + Math.sin(a) * 36,
          v = z + Math.cos(a) * 36;
        solid(u, v, 6, 6, 7, i % 2 ? 0x3778a8 : 0xe0794a);
        m.box(u, 7.2, v, 7, 0.45, 7, 0xeaf1f2);
      }
    } else if (name === "Rail station") {
      for (const j of [-14, 0, 14]) {
        for (const s of [-1, 1]) m.box(x + j + s, 0.15, z, 0.15, 0.2, 88, 0x465059);
        solid(x + j + 5, z, 5, 78, 1, 0x8593a0);
        for (let i = -3; i <= 3; i++) {
          solid(x + j, z + i * 11, 3.6, 10.6, 4, 0x32849a);
          m.box(x + j, 2.5, z + i * 11, 3.7, 1.3, 10, 0x183049);
          m.box(x + j, 4, z + i * 11, 3.8, 0.3, 10.6, 0xd9ebe8);
        }
      }
    } else if (name === "Sky tower") {
      m.cylinder(x, 0, z, 31, 0.08, 0x709753, 36);
      m.tube([x, 0, z], [x, 53, z], 6, 2.5, 0xe1d8c1, 16);
      m.cylinder(x, 48, z, 10, 5, 0x36566c, 32);
      m.cylinder(x, 53, z, 11, 1, 0xf2ddc4, 32);
      m.cylinder(x, 54, z, 0.8, 15, 0xb9523b);
      obs.push(
        { x, z, w: 10, d: 10, h: 53 },
        { x, z, w: 20, d: 20, h: 54, bottom: 48 },
        { x, z, w: 1.6, d: 1.6, h: 69, bottom: 54 },
      );
    } else {
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          const u = x + i * 12,
            v = z + j * 12;
          solid(u, v, 7, 6, 3.3, 0x98694e);
          for (let k = -2; k <= 2; k++)
            m.box(u + 1.6 * k, 3.4, v, 1.595, 0.4, 8, k % 2 ? 0xffedc4 : i % 2 ? 0xd85742 : 0x1c8e82);
        }
    }
  }
}
