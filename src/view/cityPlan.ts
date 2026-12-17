import { mapExtent, river } from "../sim/locations.ts";
import { random } from "../sim/terrain.ts";

const palette = [0x9ab8cb, 0xf2cfaa, 0xfaf1e2, 0x80a9be, 0xe6e3d8, 0xc78162, 0xb8cbc1];

export type Site = { name: "Cricket ground" | "Rail station" | "Bazaar" | "Sky tower"; x: number; z: number };
const sites: Site[] = [
  { name: "Cricket ground", x: 240, z: -264 },
  { name: "Rail station", x: -384, z: 240 },
  { name: "Bazaar", x: 168, z: 192 },
  { name: "Sky tower", x: -384, z: -288 },
];

// Streets follow 24 m lots. The same seeded footprints drive the map, geometry and collisions.
export function cityPlan() {
  const { west, east, crossings } = river;
  const rand = random(81);
  const blocks = [],
    trees = [],
    lots = [],
    vehicles = [],
    boats = [];
  const districts = sites;
  const edge = Math.ceil(mapExtent / 24) * 24;
  for (let x = -edge + 12; x < edge; x += 24) {
    if (x > west && x < east) continue;
    for (let z = -edge + 12; z < edge; z += 24) {
      if (x > -24 && x < 48 && z > -96 && z < 24) continue;
      if (districts.some((s) => Math.abs(x - s.x) < 48 && Math.abs(z - s.z) < 48)) continue;
      const park = rand() < 0.08;
      lots.push({ x, z, park });
      if (park) {
        for (const i of [-5, 5])
          for (const j of [-5, 5]) trees.push({ x: x + i, z: z + j, h: 4 + rand() * 5 });
        continue;
      }
      // Give entire neighbourhoods a skyline, with lower lanes around the launch pad.
      const district = Math.sin(x / 91 + 81) * Math.cos(z / 85);
      const limit = Math.abs(x) < 80 && Math.abs(z) < 132 ? 6 : 11 + Math.round(8 * district);
      const split = rand() < (district < 0 ? 0.6 : 0.24);
      for (const offset of split ? [-5, 5] : [0]) {
        const w = split ? 6 + rand() * 2 : 11 + rand() * 6;
        const d = 10 + rand() * 7;
        const levels = 2 + Math.floor(rand() * Math.max(2, split ? Math.min(6, limit) : limit));
        const color = palette[Math.floor(rand() * palette.length)];
        blocks.push({ x: x + offset, z: z + rand() * 2 - 1, w, d, h: levels * 3, color });
      }
      if (rand() < 0.16 && x - 12 !== east && x - 12 !== west)
        vehicles.push({ x: x - 10.8, z, bus: rand() < 0.23 });
    }
  }
  for (const x of [-15, 16, 38]) {
    for (let z = -86; z < 20; z += 9) {
      if (z < -22 && z > -80 && x !== 38) continue;
      trees.push({ x, z, h: rand() * 2 + 4 });
    }
  }
  for (let z = -490; z < 495; z += 32) {
    if (crossings.some((crossing) => Math.abs(z - crossing) < 18)) continue;
    boats.push({ x: west + 14 + rand() * (east - west - 28), z });
  }
  return { lots, blocks, trees, districts, vehicles, boats };
}
