import { finish, guide, navigation, release, returnHome, type Guidance } from "./navigation.ts";
import { boundary, room, type LocationId } from "./locations.ts";
import { ground, water } from "./terrain.ts";
import { centered, moving, pilotInput, type Sticks } from "./controls.ts";
import { fleet, type Aircraft, type Camera, type Time, type Weather } from "./aircraft.ts";

export type Obstacle = { x: number; z: number; w: number; d: number; h: number; bottom?: number };
export type CollisionTest = (x: number, y: number, z: number) => boolean;
export type Mode = "parked" | "launching" | "flying" | "landing";
export const radius = 0.79;
export const height = 0.5;
export { boundary };
export const ceiling = 80;
export const launchThreshold = 0.35;
export const flightCodes = [
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "KeyQ",
  "KeyE",
  "Space",
  "ShiftLeft",
  "ShiftRight",
];
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export function checkBoxes(boxes: Obstacle[]): CollisionTest {
  // Bin expanded footprints once, including obstacles that straddle a cell edge.
  // Both camera probes and long return routes then test only the nearby boxes.
  const size = 24,
    cells = new Map<number, Obstacle[]>();
  const cell = (n: number) => Math.floor(n / size);
  const key = (x: number, z: number) => x * 1024 + z;
  for (const box of boxes) {
    for (let i = cell(box.x - box.w / 2 - radius); i <= cell(box.x + box.w / 2 + radius); i++) {
      for (let j = cell(box.z - box.d / 2 - radius); j <= cell(box.z + box.d / 2 + radius); j++) {
        const id = key(i, j);
        const bin = cells.get(id);
        if (bin) bin.push(box);
        else cells.set(id, [box]);
      }
    }
  }
  return (x, y, z) =>
    !!cells
      .get(key(cell(x), cell(z)))
      ?.some(
        (b) =>
          y < b.h &&
          y + height > (b.bottom ?? -4) &&
          Math.abs(x - b.x) < b.w / 2 + radius &&
          Math.abs(z - b.z) < b.d / 2 + radius,
      );
}

export function newFlight(location: LocationId = "alpine") {
  return {
    location,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    spin: 0,
    pitch: 0,
    roll: 0,
    rotor: 0,
    distance: 0,
    elapsed: 0,
    battery: 100,
    returnTriggered: false,
    mode: "parked" as Mode,
    warning: "",
    warningTime: 0,
  };
}
export type Flight = ReturnType<typeof newFlight>;

export function telemetry(f: Flight) {
  return {
    location: f.location,
    x: f.x,
    y: f.y - ground(f.x, f.z, f.location),
    z: f.z,
    mode: f.mode,
    battery: Math.ceil(f.battery),
    distance: f.distance,
    speed: Math.hypot(f.vx, f.vy, f.vz),
    vertical: f.vy,
    elapsed: Math.floor(f.elapsed),
    heading: ((Math.round((f.yaw * 180) / Math.PI) % 360) + 360) % 360,
    warning: f.warningTime > 0 ? f.warning : "",
  };
}
export type Readings = ReturnType<typeof telemetry>;

function warn(f: Flight, message: string) {
  f.warning = message;
  f.warningTime = 1.4;
}

export function launch(f: Flight) {
  if (f.battery > 0 && f.mode === "parked") f.mode = "launching";
}

export function step(
  f: Flight,
  keys: Set<string>,
  hit: CollisionTest,
  dt: number,
  auto?: Guidance,
  sticks: Sticks = centered(),
  craft: Aircraft = fleet[0],
) {
  advanceFlight(f, pilotInput(keys, sticks, centered()), hit, dt, auto, craft);
}

function advanceFlight(
  f: Flight,
  sticks: Sticks,
  hit: CollisionTest,
  dt: number,
  auto: Guidance | undefined,
  craft: Aircraft,
) {
  f.warningTime = Math.max(0, f.warningTime - dt);
  const indoor = f.location === "indoor";
  const { throttle } = sticks;
  if (throttle > launchThreshold && f.mode === "parked") launch(f);
  if (f.mode === "parked") return;
  f.elapsed += dt;
  if (f.battery <= 0) f.mode = "landing";
  else if (throttle < 0 || (throttle > 0 && f.mode === "landing")) f.mode = "flying";
  if (f.mode === "launching" && f.y - ground(f.x, f.z, f.location) >= 2.25) f.mode = "flying";
  const horizontal = f.mode !== "landing" && f.y - ground(f.x, f.z, f.location) > 0.06;
  const forward = horizontal ? sticks.pitch : 0;
  const right = horizontal ? sticks.roll : 0;
  const turn = horizontal ? sticks.yaw : 0;
  const speed = (indoor ? craft.speed * 0.32 : craft.speed) / Math.max(1, Math.hypot(forward, right));
  // A velocity controller emulates a self-leveling quadcopter in altitude hold.
  const drag = 1 - Math.exp(-4.2 * dt);
  f.spin += ((auto?.spin ?? turn * craft.turn) - f.spin) * (1 - Math.exp(-7 * dt));
  f.yaw += f.spin * dt;
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  f.vx += ((auto?.vx ?? speed * (forward * s + right * c)) - f.vx) * drag;
  f.vz += ((auto?.vz ?? speed * (-forward * c + right * s)) - f.vz) * drag;
  let lift = throttle * (throttle >= 0 ? craft.climb : 3.4) * (indoor ? 0.48 : 1);
  if (f.mode === "launching") lift = 3;
  if (f.mode === "landing") lift = -clamp((f.y - ground(f.x, f.z, f.location)) * 1.6, 0.65, 3.6);
  f.vy += ((auto?.vy ?? lift) - f.vy) * (1 - Math.exp(-6 * dt));
  f.pitch += (-(auto ? Math.hypot(auto.vx, auto.vz) / 11 : forward) * 0.17 - f.pitch) * drag;
  f.roll += (-right * 0.22 - f.roll) * drag;
  f.rotor = (f.rotor + dt * (43 + f.vy * 2)) % (2 * Math.PI);
  f.battery = Math.max(
    0,
    f.battery - dt * (0.16 + 0.011 * Math.hypot(f.vx, f.vz) + 0.05 * Math.max(0, f.vy)),
  );
  const startX = f.x,
    startY = f.y,
    startZ = f.z;
  const maxAltitude = indoor ? room.height - 2 : ceiling;
  const limit = indoor ? room.halfSize - radius : boundary;
  // Resolve the three axes separately so a glancing collision slides along a wall.
  for (const key of ["x", "z", "y"] as const) {
    const velocity = key === "x" ? "vx" : key === "y" ? "vy" : "vz";
    const previous = f[key];
    f[key] += f[velocity] * dt;
    if (Math.abs(f[key]) > (key === "y" ? maxAltitude : limit)) {
      f[key] = previous;
      f[velocity] = 0;
      warn(f, key === "y" ? "Altitude limit" : indoor ? "Room wall" : "Map boundary");
    } else if (hit(f.x, f.y, f.z)) {
      f[key] = previous;
      f[velocity] = 0;
      if (key === "y" && f.mode === "landing") {
        if (f.battery > 0) f.mode = "flying";
        else {
          f.mode = "parked";
          f.vx = f.vy = f.vz = f.spin = f.roll = f.pitch = 0;
        }
        warn(f, "Landing blocked");
      } else warn(f, "Obstacle detected");
    }
  }
  const floor = ground(f.x, f.z, f.location);
  if (floor === water && f.y < water + 0.42 && f.battery > 0) {
    f.y = water + 0.42;
    f.vy = 0;
    f.mode = "flying";
    warn(f, "Find dry ground to land");
  } else if (f.y <= floor) {
    f.mode = "parked";
    f.y = floor;
    f.vx = f.vy = f.vz = f.pitch = f.roll = f.spin = 0;
  }
  f.distance += Math.hypot(f.x - startX, f.y - startY, f.z - startZ);
}

export function newSession() {
  return {
    flight: newFlight(),
    nav: navigation(),
    keys: new Set<string>(),
    pad: centered(),
    touch: centered(),
    paused: false,
    camera: "Chase" as Camera,
    craft: fleet[0] as Aircraft,
    time: "Midday" as Time,
    weather: "Clear" as Weather,
    light: 0,
    hit: null as CollisionTest | null,
    onFrame: () => {},
  };
}
export type Session = ReturnType<typeof newSession>;

export function clearInput(session: Session) {
  session.keys.clear();
  session.pad = centered();
  session.touch = centered();
}

// Level return at 9 m/s uses about 0.26% per second. Allow additional
// capacity for a climb over the skyline, the final approach and descent.
export function returnReserve(f: Flight) {
  return 10 + Math.hypot(f.x, f.z) * 0.032;
}

export function tick(session: Session, delta: number) {
  if (session.paused || !session.hit) return;
  const sticks = pilotInput(session.keys, session.touch, session.pad);
  const manual = session.keys.size > 0 || moving(sticks);
  if (session.flight.mode === "parked" && sticks.throttle > launchThreshold && session.flight.battery > 0) {
    session.nav.report = "";
  }
  let remaining = clamp(delta, 0, 0.2);
  session.light += (Number(session.time === "Night") - session.light) * (1 - Math.exp(-5 * remaining));
  while (remaining > 1e-6) {
    const dt = Math.min(1 / 90, remaining);
    const { flight: f, nav, hit } = session;
    if (nav.pilot === "auto" && manual) {
      release(nav);
      if (f.battery > 0 && f.mode === "landing") f.mode = "flying";
    }
    if (
      f.mode !== "parked" &&
      f.battery > 0 &&
      f.battery <= returnReserve(f) &&
      !f.returnTriggered &&
      !manual &&
      f.mode !== "landing" &&
      !(nav.leg === "home" && nav.pilot === "auto")
    ) {
      f.returnTriggered = true;
      returnHome(nav);
    }
    const auto = guide(f, nav, hit);
    advanceFlight(f, sticks, hit, dt, auto, session.craft);
    finish(f, nav);
    remaining -= dt;
  }
  session.onFrame();
}
