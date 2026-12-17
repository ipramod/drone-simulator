import type { CollisionTest, Flight } from "./flight.ts";

import { locations } from "./locations.ts";
const home = { x: 0, z: 0 };
export type Pilot = "manual" | "auto";
export type Result = { time: number; distance: number; used: number };
export type Guidance = { vx: number; vz: number; vy: number; spin: number };

export function navigation() {
  return {
    pilot: "manual" as Pilot,
    leg: null as "out" | "home" | null,
    course: false,
    cruise: 0,
    results: {} as Partial<Record<Pilot, Result>>,
    report: "",
  };
}
export type Navigation = ReturnType<typeof navigation>;

export function target(f: Flight, nav: Navigation) {
  if (!nav.leg) return null;
  const { x, z } = nav.leg === "out" ? locations[f.location].checkpoint : home;
  const dx = x - f.x,
    dz = z - f.z;
  const heading = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  return { name: nav.leg === "out" ? "Checkpoint" : "Home", x, z, distance: Math.hypot(dx, dz), heading };
}

export function startCourse(nav: Navigation, pilot: Pilot) {
  Object.assign(nav, { ...navigation(), results: nav.results, leg: "out", course: true, pilot });
}

export function returnHome(nav: Navigation) {
  Object.assign(nav, { leg: "home", pilot: "auto", course: false, cruise: 0, report: "" });
}

export function release(nav: Navigation) {
  Object.assign(nav, { ...navigation(), results: nav.results });
}

// Probe the path at half-metre intervals. The controller climbs before it
// translates, so it can overfly the tallest obstacle in the corridor.
function cruiseHeight(f: Flight, x: number, z: number, hit: CollisionTest) {
  const n = Math.ceil(Math.hypot(x - f.x, z - f.z) * 2);
  if (f.location === "indoor") return Math.max(6.5, f.y);
  // Check the actual cruise altitude. A clear path at ground level can run
  // straight into the skybridge higher up. Recheck earlier spans after a climb.
  let h = Math.max(4, f.y);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    const u = f.x + (x - f.x) * t,
      v = f.z + (z - f.z) * t;
    const before = h;
    while (h < 80 && (hit(u, h, v) || hit(u, h - 0.5, v))) h = Math.min(80, h + 1);
    if (h > before) i = -1;
  }
  return h;
}

export function guide(f: Flight, nav: Navigation, hit: CollisionTest): Guidance | undefined {
  if (f.battery <= 0 || f.mode === "parked" || !nav.leg) return;
  const p = target(f, nav)!;
  const auto = nav.pilot === "auto";
  if (nav.leg === "out" && p.distance < (auto ? 0.6 : 3)) {
    nav.leg = "home";
    nav.cruise = 0;
    return;
  }
  if (!auto || f.mode === "landing") return;
  if (!nav.cruise) nav.cruise = cruiseHeight(f, p.x, p.z, hit);
  if (nav.leg === "home" && p.distance < 0.25 && Math.hypot(f.vx, f.vz) < 0.5) {
    f.mode = "landing";
    return;
  }
  const dy = nav.cruise - f.y;
  const angle = (p.heading * Math.PI) / 180 - f.yaw;
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  const speed =
    dy > 0.35 || Math.abs(turn) > 0.65 ? 0 : Math.min(f.location === "indoor" ? 3.5 : 9, 1.18 * p.distance);
  const scale = speed / Math.max(0.01, p.distance);
  return {
    vx: (p.x - f.x) * scale,
    vz: (p.z - f.z) * scale,
    vy: Math.max(-3, Math.min(4, dy * 2)),
    spin: Math.max(-1.8, Math.min(1.8, turn * 3)),
  };
}

export function finish(f: Flight, nav: Navigation) {
  if (!nav.leg || f.mode !== "parked") return;
  const success = nav.leg === "home" && Math.hypot(f.x, f.z) < 1.55 && f.battery > 0;
  if (success && nav.course) {
    nav.results[nav.pilot] = { time: f.elapsed, distance: f.distance, used: 100 - f.battery };
  }
  const report = success ? (nav.course ? "Course complete" : "Home reached") : "Flight ended off course";
  release(nav);
  nav.report = report;
}
