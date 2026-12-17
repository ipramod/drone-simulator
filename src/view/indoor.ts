import type { Obstacle } from "../sim/flight.ts";
import { room } from "../sim/locations.ts";
import { random } from "../sim/terrain.ts";
import { Mesh, interior, windowLight } from "./mesh.ts";

// The room plan is also used to draw the floor plan and to test collisions.
export const furniture = [
  { type: "sofa", x: 0, z: -12, w: 9, d: 3, h: 2.5 },
  { type: "table", x: 0, z: -7.5, w: 5.4, d: 2.4, h: 1.25 },
  { type: "shelf", x: -10, z: -14.7, w: 6, d: 1.8, h: 5.9 },
  { type: "shelf", x: 9, z: -14.7, w: 6, d: 1.8, h: 5.9 },
  { type: "shelf", x: 0, z: 14.6, w: 9, d: 2, h: 5.9 },
  { type: "table", x: -11, z: 5, w: 6, d: 3, h: 2 },
  { type: "sofa", x: 9.5, z: 8, w: 8, d: 3, h: 2.5 },
  { type: "plant", x: -6, z: -10, w: 2, d: 2, h: 4.2 },
  { type: "plant", x: 13, z: -6, w: 2, d: 2, h: 4.2 },
  { type: "plant", x: -10, z: 12, w: 2, d: 2, h: 4.2 },
  { type: "plant", x: 5, z: 9, w: 2, d: 2, h: 4.2 },
];

export function buildRoom(m: Mesh, obs: Obstacle[]) {
  const r = room.halfSize,
    H = room.height,
    rand = random(609);
  const wood = 0xb4784d,
    dark = 0x433b37,
    cream = 0xffe3b2;
  m.kind = interior;
  for (let i = -r; i < r; i++) {
    m.box(
      i + 0.5,
      -0.08,
      0,
      1,
      0.16,
      2 * r,
      [0xdca775, 0xd59c6a, 0xe2b07d, 0xeabb8a][Math.floor(rand() * 4)],
    );
    for (let j = -14 + (i % 3); j < 16; j += 6) m.box(i + 0.5, 0.003, j, 1, 0.004, 0.02, wood);
  }
  m.box(0, H + 0.1, 0, 2 * r, 0.2, 2 * r, 0xfff6dc);
  for (const s of [-1, 1]) {
    m.box(0, H / 2, s * (r + 0.1), 2 * r, H, 0.2, s < 0 ? 0x49717b : 0xe4d1af);
    m.box(s * (r + 0.1), H / 2, 0, 0.2, H, 2 * r, 0xf4dec1);
    m.box(0, 0.23, s * (r - 0.1), 2 * r, 0.46, 0.2, dark);
    m.box(s * (r - 0.1), 0.23, 0, 0.2, 0.46, 2 * r, dark);
    for (let i = -1; i <= 1; i++) {
      m.box(s * 7, H - 0.12, i * 10, 1, 0.14, 6, 0xfff2cd);
      m.box(s * (r - 0.12), 5, i * 10, 0.26, 6.7, 7.5, wood);
      m.box(s * (r - 0.27), 5, i * 10, 0.1, 6.2, 7, 0x9bcfe6);
      m.box(s * (r - 0.36), 5, i * 10, 0.13, 6.3, 0.16, cream);
      m.box(s * (r - 0.36), 5, i * 10, 0.13, 0.15, 7.1, cream);
    }
  }
  // Framed sunrise above the seating area.
  m.box(0, 5.6, -15.8, 9.8, 5.8, 0.3, dark);
  m.box(0, 5.6, -15.6, 9.4, 5.4, 0.2, cream);
  m.box(0, 5.6, -15.45, 8.8, 4.8, 0.12, 0xf7b075);
  m.kind = windowLight;
  m.tube([1.9, 6.5, -15.36], [1.9, 6.5, -15.29], 1, 1, 0xffecac, 32);
  m.kind = interior;
  m.tri([-4.4, 3.2, -15.25], [-1.1, 7, -15.25], [3.1, 3.2, -15.25], 0x416370);
  m.tri([-2, 3.2, -15.21], [1.9, 5.9, -15.21], [4.4, 3.2, -15.21], 0x234457);
  m.box(0, 0.01, -9, 12, 0.016, 10, 0x975641);
  m.box(0, 0.025, -9, 11.6, 0.016, 9.6, cream);
  m.box(0, 0.04, -9, 11, 0.016, 9, 0xd37f54);
  for (const item of furniture) {
    const { type, x, z, w, d, h } = item;
    obs.push(item);
    if (type === "sofa") {
      m.box(x, 0.64, z, w, 1.16, d, 0x165363);
      m.box(x, 1.65, z - 1.1, w - 0.05, 1.7, 0.76, 0x218095);
      for (const s of [-1, 1]) {
        m.box(x + s * (w / 2 - 0.37), 1.25, z, 0.85, 1.36, d + 0.1, 0x227582);
        m.box(x + s * 2.4, 1.95, z - 0.44, 1.34, 1.1, 0.65, s > 0 ? cream : 0xffad3e);
      }
      for (const i of [-1, 0, 1])
        m.box(x + (i * (w - 1.6)) / 3, 1.3, z + 0.34, (w - 1.7) / 3, 0.35, 2.25, 0x42a1a1);
    } else if (type === "table") {
      m.box(x, h - 0.15, z, w, 0.3, d, wood);
      for (const s of [-1, 1])
        for (const k of [-1, 1])
          m.box(x + s * (w / 2 - 0.3), (h - 0.22) / 2, z + k * (d / 2 - 0.3), 0.24, h - 0.22, 0.24, dark);
    } else if (type === "shelf") {
      m.box(x, h / 2, z, w, h, 0.19, dark);
      for (const s of [-1, 1]) m.box(x + s * (w / 2 - 0.12), h / 2, z, 0.24, h, d, wood);
      for (let i = 0; i <= 4; i++) {
        const y = 0.12 + i * 1.4;
        m.box(x, y, z, w - 0.46, 0.24, d - 0.03, wood);
        if (i < 4)
          for (let u = -w / 2 + 0.48; u < w / 2 - 0.36; u += 0.45) {
            const book = 0.62 + rand() * 0.5;
            m.box(
              x + u,
              y + 0.12 + book / 2,
              z,
              0.4,
              book,
              d - 0.2,
              [0x367993, 0xc56754, 0xeac994, 0x41516b, 0x66886c][Math.floor(rand() * 5)],
            );
          }
      }
    } else {
      m.tube([x, 0, z], [x, 1.3, z], 0.52, 0.76, cream);
      m.cylinder(x, 1, z, 0.13, 2, wood);
      for (let i = 0; i < 6; i++)
        m.rock(
          x + 0.55 * Math.cos(i),
          2.5 + i * 0.14,
          z + 0.55 * Math.sin(i),
          0.65,
          1,
          0.66,
          i % 2 ? 0x548548 : 0x386f50,
          rand,
        );
    }
  }
  m.kind = 0;
}
