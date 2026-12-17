export type Point = [number, number, number];
export const tau = Math.PI * 2;
export const sky = 1,
  lake = 2,
  lamp = 3,
  cloud = 4,
  shell = 5,
  rotor = 6,
  shadow = 7,
  bladeShadow = 8,
  windowLight = 9,
  pad = 10,
  facade = 11,
  asphalt = 12,
  interior = 13;
export const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function tint(color: number, v: number) {
  const channel = (x: number) => Math.max(0, Math.min(255, Math.round(x * v)));
  return channel(color >> 16) * 65536 + channel((color >> 8) & 255) * 256 + channel(color & 255);
}

// A single interleaved buffer holds position, baked face colour and surface type.
export class Mesh {
  data: number[] = [];
  kind = 0;
  tri(a: Point, b: Point, c: Point, color: number) {
    const r = (color >> 16) / 255,
      g = ((color >> 8) & 255) / 255,
      bl = (color & 255) / 255;
    this.data.push(...a, r, g, bl, this.kind, ...b, r, g, bl, this.kind, ...c, r, g, bl, this.kind);
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    this.tri(a, b, c, color);
    this.tri(c, d, a, color);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      e = y + h / 2,
      f = z - d / 2,
      g = z + d / 2;
    this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g], tint(color, 0.89));
    this.quad([a, c, f], [b, c, f], [b, e, f], [a, e, f], tint(color, 0.69));
    this.quad([a, c, g], [a, c, f], [a, e, f], [a, e, g], tint(color, 0.98));
    this.quad([b, c, g], [b, c, f], [b, e, f], [b, e, g], tint(color, 0.67));
    this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], tint(color, 1.07));
    this.quad([a, c, g], [b, c, g], [b, c, f], [a, c, f], tint(color, 0.54));
  }
  tube(a: Point, b: Point, r1: number, r2: number, color: number, n = 10, cap = true) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz),
      q = Math.hypot(dx, dz);
    const ux = q ? dz / q : 1,
      uz = q ? -dx / q : 0;
    const vx = (dy * uz) / len,
      vy = (dz * ux - dx * uz) / len,
      vz = (-dy * ux) / len;
    const vertex = (p: Point, r: number, t: number): Point => [
      p[0] + r * (ux * Math.cos(t) + vx * Math.sin(t)),
      p[1] + r * vy * Math.sin(t),
      p[2] + r * (uz * Math.cos(t) + vz * Math.sin(t)),
    ];
    for (let i = 0; i < n; i++) {
      const u = (tau * i) / n,
        v = (tau * (i + 1)) / n;
      const p = vertex(a, r1, u),
        l = vertex(a, r1, v),
        k = vertex(b, r2, v),
        j = vertex(b, r2, u);
      const light = 0.83 + 0.16 * Math.cos((u + v) * 0.5 + 2.62);
      this.tri(p, l, j, tint(color, light));
      if (r2) this.tri(l, k, j, tint(color, light));
      if (cap && r2) this.tri(j, k, b, tint(color, 1.06));
      if (cap && r1) this.tri(p, l, a, tint(color, 0.57));
    }
  }
  cylinder(x: number, y: number, z: number, r: number, h: number, color: number, n = 16) {
    this.tube([x, y, z], [x, y + h, z], r, r, color, n);
  }
  ring(x: number, y: number, z: number, inner: number, outer: number, color: number, start = 0, end = tau) {
    const p = (r: number, t: number): Point => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    const n = Math.ceil((end - start) * 22);
    for (let i = 0; i < n; i++) {
      const u = start + ((end - start) * i) / n,
        v = start + ((end - start) * (i + 1)) / n;
      this.quad(p(inner, u), p(outer, u), p(outer, v), p(inner, v), color);
    }
  }
  // Faceted ellipsoid with irregular bands, useful for rocks and foliage.
  rock(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    rand: () => number,
    n = 7,
  ) {
    let last: Point[] = [];
    for (let j = 0; j < 4; j++) {
      const band: Point[] = [];
      for (let i = 0; i < n; i++) {
        const t = (tau * (i + j * 0.28)) / n;
        const r = (j === 0 ? 0.48 : j === 3 ? 0.29 : 1) * (0.79 + rand() * 0.31);
        band.push([
          x + Math.sin(t) * w * r,
          y + h * ([-1, -0.45, 0.4, 0.88][j] + rand() * 0.19),
          z + Math.cos(t) * d * r,
        ]);
      }
      if (j)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          const light = 0.61 + j * 0.105 + 0.12 * Math.cos((tau * i) / n + 1.8);
          this.tri(last[i], last[k], band[i], tint(col, light));
          this.tri(band[k], last[k], band[i], tint(col, light + 0.08 * rand()));
          if (j === 3) this.tri(band[i], band[k], [x, y + h * 1.13, z], tint(col, 1.06));
        }
      last = band;
    }
  }
}
