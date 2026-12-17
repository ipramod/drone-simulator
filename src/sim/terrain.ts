import { river, type LocationId } from "./locations.ts";

export const water = -2.35;
export const roadX = (z: number) => 7.5 + 6 * Math.sin(-z * 0.062) + 2 * Math.sin(z * 0.113);
export const roadWidth = 4.8;

export function lakeEdge(x: number, z: number) {
  return Math.max(
    x - roadX(z) + 4,
    Math.hypot((x + 33) * 0.88, z + 56) -
      49 +
      3 * Math.sin(0.16 * x + 0.085 * z) +
      3 * Math.cos(z * 0.23) +
      2 * Math.sin(0.23 * x - 0.1 * z),
  );
}

export function ground(x: number, z: number, location: LocationId = "alpine") {
  if (location === "indoor") return 0;
  if (location === "metro") return x > river.west && x < river.east ? water : 0;
  const middle = roadX(z);
  const onRoad = Math.max(0, Math.min(1, (4.0 - Math.abs(x - middle)) / 1.25));
  x += (middle - x) * onRoad;
  const r = Math.hypot(x, z);
  const meadow = -1.9 + 0.2 * Math.cos(x * 0.17) * Math.sin(z * 0.08);
  if (r <= 3) return 0;
  const plateau = Math.max(0, Math.min(1, (r - 3) / 10));
  const shore = lakeEdge(x, z);
  return Math.max(water, Math.min(meadow * plateau, water + 0.39 * shore));
}

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
