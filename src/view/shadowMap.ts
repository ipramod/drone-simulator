// The scenery is static. Project the scenery once into a height map along
// the sun's rays. Both renderers use it for soft shadows without an extra pass.
export const resolution = 1536;
export const span = 160;
export const slopeX = 0.91,
  slopeZ = -0.59;

export function shadowMap(data: Float32Array) {
  const map = new Uint8Array(resolution * resolution);
  const scale = resolution / span;
  for (let i = 0; i < data.length; i += 21) {
    if ((data[i + 6] !== 0 && data[i + 6] !== 11) || Math.abs(data[i]) > 86 || Math.abs(data[i + 2]) > 86)
      continue;
    const ax = (data[i] + data[i + 1] * slopeX) * scale + resolution / 2;
    const az = (data[i + 2] + data[i + 1] * slopeZ) * scale + resolution / 2;
    const bx = (data[i + 7] + data[i + 8] * slopeX) * scale + resolution / 2;
    const bz = (data[i + 9] + data[i + 8] * slopeZ) * scale + resolution / 2;
    const cx = (data[i + 14] + data[i + 15] * slopeX) * scale + resolution / 2;
    const cz = (data[i + 16] + data[i + 15] * slopeZ) * scale + resolution / 2;
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 0.01) continue;
    const startX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const startZ = Math.max(0, Math.floor(Math.min(az, bz, cz)));
    const endX = Math.min(resolution, Math.ceil(Math.max(ax, bx, cx)));
    const endZ = Math.min(resolution, Math.ceil(Math.max(az, bz, cz)));
    for (let z = startZ; z < endZ; z++)
      for (let x = startX; x < endX; x++) {
        const u = ((bz - cz) * (x + 0.5 - cx) + (cx - bx) * (z + 0.5 - cz)) / det;
        const v = ((cz - az) * (x + 0.5 - cx) + (ax - cx) * (z + 0.5 - cz)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const h = u * data[i + 1] + v * data[i + 8] + (1 - u - v) * data[i + 15];
        const j = z * resolution + x;
        map[j] = Math.max(map[j], Math.min(255, (h + 4) * 16));
      }
  }
  return map;
}
