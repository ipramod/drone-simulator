import type { Aircraft } from "../sim/aircraft";
import { armX, armZ, drone } from "./drone";
import { rotor, shadow } from "./mesh";

// The hangar shares the actual flight meshes. Render on demand into a small
// depth buffer so thumbnails don't consume a WebGL context per aircraft.
export function preview(craft: Aircraft) {
  const vertices = drone(craft).data;
  return (canvas: HTMLCanvasElement, angle: number, elevation: number) => {
    const { width, height } = canvas;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    const depth = new Float32Array(width * height).fill(-Infinity);
    const scale = Math.min(width * 0.5, height * 0.92);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const ce = Math.cos(elevation),
      se = Math.sin(elevation);
    function project(i: number) {
      let x = vertices[i],
        z = vertices[i + 2];
      const y = vertices[i + 1] - 0.28;
      if (vertices[i + 6] === rotor) {
        const hx = Math.sign(x) * armX,
          hz = Math.sign(z) * armZ;
        const a = Math.sign(hx) * 0.24 + Math.sign(hz) * 0.52 + 0.25;
        const u = x - hx,
          v = z - hz;
        x = hx + u * Math.cos(a) - v * Math.sin(a);
        z = hz + u * Math.sin(a) + v * Math.cos(a);
      }
      const d = x * s - z * c;
      return [
        width / 2 + (x * c + z * s) * scale,
        height / 2 + (d * se - y * ce) * scale,
        (d * ce + y * se) * scale,
      ];
    }
    for (let i = 0; i < vertices.length && vertices[i + 6] < shadow; i += 21) {
      const [x, y, z] = project(i);
      const [bx, by, bz] = project(i + 7),
        [cx, cy, cz] = project(i + 14);
      const u = bx - x,
        v = by - y,
        w = bz - z;
      const p = cx - x,
        q = cy - y,
        r = cz - z;
      const det = u * q - v * p;
      if (Math.abs(det) < 0.001) continue;
      const nx = v * r - w * q,
        ny = w * p - u * r;
      const inv = Math.sign(det) / Math.hypot(nx, ny, det);
      const light = Math.max(0, (-0.45 * nx - 0.8 * ny + 0.4 * det) * inv);
      const rim = Math.pow(1 - det * inv, 3) * 46;
      const spec = 90 * Math.pow(Math.max(0, (0.54 * nx - 0.64 * ny + 0.54 * det) * inv), 22);
      const intensity = vertices[i + 6] === 3 ? 330 : 150 + light * 162;
      const red = vertices[i + 3] * intensity + rim + spec;
      const green = vertices[i + 4] * intensity + 1.25 * rim + spec;
      const blue = vertices[i + 5] * intensity + 1.45 * rim + spec;
      const yMax = Math.min(height - 1, Math.max(y, by, cy));
      const xMin = Math.max(0, Math.ceil(Math.min(x, bx, cx)));
      const xMax = Math.min(width - 1, Math.max(x, bx, cx));
      for (let row = Math.max(0, Math.ceil(Math.min(y, by, cy))); row <= yMax; row++) {
        for (let col = xMin; col <= xMax; col++) {
          const a = ((col - x) * q - (row - y) * p) / det;
          const b = ((row - y) * u - (col - x) * v) / det;
          if (a < 0 || b < 0 || a + b > 1) continue;
          const index = row * width + col;
          const distance = z + a * w + b * r;
          if (distance < depth[index]) continue;
          depth[index] = distance;
          const j = index * 4;
          image.data[j] = red;
          image.data[j + 1] = green;
          image.data[j + 2] = blue;
          image.data[j + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}
