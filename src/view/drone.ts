import { Mesh, type Point, lamp, rotor, shadow, bladeShadow, shell, tau, tint } from "./mesh";
import { fleet, type Aircraft } from "../sim/aircraft";

export const armX = 0.515,
  armZ = 0.37;

function fuselage(m: Mesh, profile: number[][]) {
  let previous: Point[] = [];
  for (const [y, w, d, offset, color] of profile) {
    const shape: Point[] = [];
    const bevel = w * 0.32;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j <= 4; j++) {
        const a = (tau * (i + j / 4)) / 4;
        const x = (i === 0 || i === 3 ? 1 : -1) * (w - bevel);
        const z = (i < 2 ? 1 : -1) * (d - bevel);
        shape.push([x + bevel * Math.cos(a), y, z + bevel * Math.sin(a) + offset]);
      }
    if (previous.length)
      for (let i = 0; i < shape.length; i++) {
        const j = (i + 1) % shape.length;
        const a = (tau * (i + 0.5)) / shape.length;
        m.quad(
          previous[i],
          previous[j],
          shape[j],
          shape[i],
          tint(color, 0.862 - 0.155 * Math.cos(a) + 0.04 * Math.sin(a)),
        );
      }
    previous = shape;
  }
  const [y, , , , col] = profile[profile.length - 1];
  previous.forEach((v, i) => m.tri([0, y, 0], v, previous[(i + 1) % previous.length], col));
}

export function drone(craft: Aircraft = fleet[0], markArms = false) {
  const m = new Mesh();
  const black = 0x202832,
    carbon = 0x303a46,
    white = craft.paint,
    accent = craft.trim;
  m.kind = shell;
  fuselage(m, [
    [0.156, 0.124, 0.198, 0, black],
    [0.19, 0.171, 0.255, 0, carbon],
    [0.247, 0.188, 0.277, 0, black],
    [0.26, 0.193, 0.286, 0, 0x11151c],
    [0.274, 0.195, 0.295, 0, 0x9da8b2],
    [0.339, 0.199, 0.29, 0, white],
    [0.396, 0.168, 0.267, -0.011, white],
    [0.427, 0.146, 0.203, -0.027, tint(white, 1.1)],
  ]);
  m.box(0, 0.307, 0.296, 0.24, 0.048, 0.008, black);
  for (let j = -2; j <= 2; j++) {
    m.kind = lamp;
    m.box(j * 0.031, 0.306, 0.301, 0.021, 0.014, 0.006, 0x44fa95);
    m.kind = shell;
  }
  for (const s of [-1, 1]) {
    m.tube([s * 0.112, 0.32, 0.277], [s * 0.112, 0.32, 0.3], 0.025, 0.025, black);
    m.tube([s * 0.112, 0.32, 0.298], [s * 0.112, 0.32, 0.304], 0.014, 0.014, 0x405664);
    m.box(s * 0.12, 0.421, -0.03, 0.007, 0.005, 0.275, 0x929da7);
    for (let i = 0; i < 6; i++) m.box(s * 0.19, 0.297, 0.153 - i * 0.024, 0.022, 0.035, 0.012, 0x596471);
  }
  m.box(0, 0.415, 0.08, 0.202, 0.021, 0.125, white);
  m.box(0, 0.428, 0.082, 0.075, 0.006, 0.024, carbon);
  m.box(0, 0.428, -0.12, 0.07, 0.008, 0.19, accent);
  if (craft.id === "swift") {
    m.box(0, 0.49, 0.015, 0.23, 0.13, 0.36, black);
    for (const s of [-1, 1]) {
      m.box(0, 0.49, s * 0.1, 0.24, 0.14, 0.06, accent);
      m.tube([s * 0.08, 0.36, 0.26], [s * 0.16, 0.61, 0.45], 0.014, 0.012, black);
    }
  }
  if (craft.id === "atlas") {
    m.box(0, 0.49, -0.12, 0.23, 0.18, 0.16, carbon);
    m.tube([0, 0.49, -0.19], [0, 0.49, -0.23], 0.076, 0.072, accent, 24);
    m.tube([0, 0.49, -0.23], [0, 0.49, -0.24], 0.062, 0.062, black, 24);
  }
  // Stabilised forward camera and two rubber-tipped skids.
  m.tube([0, 0.21, -0.24], [0, 0.129, -0.24], 0.076, 0.067, 0x414c5c);
  m.box(0, 0.127, -0.29, 0.188, 0.122, 0.11, black);
  m.tube([0, 0.127, -0.325], [0, 0.127, -0.367], 0.058, 0.058, 0x535c69, 18);
  m.tube([0, 0.127, -0.367], [0, 0.127, -0.377], 0.043, 0.041, 0x102838, 18);
  for (const s of [-1, 1]) {
    m.tube([s * 0.243, 0.052, -0.263], [s * 0.243, 0.052, 0.263], 0.019, 0.019, black);
    for (const t of [-1, 1]) {
      const x = armX * s,
        z = armZ * t;
      m.tube([s * 0.155, 0.245, 0.153 * t], [s * 0.243, 0.061, 0.196 * t], 0.033, 0.02, white, 6);
      m.tube([s * 0.243, 0.057, 0.176 * t], [s * 0.243, 0.057, 0.226 * t], 0.026, 0.026, carbon, 7);
      const armStart = m.data.length;
      const p = (u: number): Point => [
        s * (0.104 + u * (armX - 0.104)),
        0.279 + u * 0.058,
        t * (0.115 + u * (armZ - 0.115)),
      ];
      m.tube(p(0), p(0.3), 0.081, 0.065, carbon, 8);
      m.tube(p(0.23), p(0.95), 0.071, 0.047, white, 8);
      m.tube(p(0.59), p(0.73), 0.064, 0.059, accent, 8);
      m.tube(p(0.74), p(0.79), 0.059, 0.057, black, 8);
      m.cylinder(x, 0.273, z, 0.066, 0.084, carbon);
      m.cylinder(x, 0.281, z, 0.069, 0.044, white);
      m.cylinder(x, 0.356, z, 0.059, 0.042, black);
      m.cylinder(x, 0.374, z, 0.061, 0.013, accent);
      if (craft.id === "scout") {
        for (let i = 0; i < 40; i++) {
          const edge = (j: number): Point => [
            x + 0.35 * Math.cos((j * tau) / 40),
            0.415,
            z + 0.35 * Math.sin((j * tau) / 40),
          ];
          m.tube(edge(i), edge(i + 1), 0.014, 0.014, carbon, 5, false);
        }
        m.tube([x, 0.32, z], [x + s * 0.35, 0.415, z], 0.013, 0.012, white);
      }
      m.cylinder(x, 0.397, z, 0.025, 0.03, 0x141a20);
      m.kind = lamp;
      m.cylinder(x, 0.266, z, 0.058, 0.02, t > 0 ? 0x32ec9c : 0xff3d27);
      m.kind = rotor;
      m.cylinder(x, 0.412, z, 0.043, 0.022, 0x2c3741);
      m.tube([x, 0.432, z], [x, 0.451, z], 0.036, 0.021, 0x454c52);
      for (const side of [-1, 1]) {
        const point = (u: number, v: number): Point => [
          x + side * u,
          0.423 + v * 0.17 + u * 0.025,
          z + side * v,
        ];
        m.quad(point(0.02, -0.018), point(0.182, -0.036), point(0.3, -0.026), point(0.309, 0.024), 0x232a31);
        m.quad(point(0.02, -0.018), point(0.309, 0.024), point(0.14, 0.037), point(0.02, 0.018), 0x161e25);
        m.quad(point(0.3, -0.026), point(0.327, -0.022), point(0.33, 0.018), point(0.309, 0.024), accent);
      }
      m.kind = shell;
      if (markArms) {
        // Keep the material in the integer part and tag each rigid arm assembly.
        const part = 1 + (s > 0 ? 1 : 0) + (t > 0 ? 2 : 0);
        for (let i = armStart + 6; i < m.data.length; i += 7) m.data[i] += part / 16;
      }
    }
  }
  const end = m.data.length;
  for (let i = 0; i < end; i += 7) {
    const v = m.data;
    const kind = Math.floor(v[i + 6]);
    const part = v[i + 6] - kind;
    v.push(v[i], v[i + 1], v[i + 2], 0.08, 0.1, 0.13, (kind === rotor ? bladeShadow : shadow) + part);
  }
  return m;
}
