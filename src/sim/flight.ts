import { finish, guide, navigation, release, returnHome, type Guidance } from "./navigation.ts";
import { boundary, room, type LocationId } from "./locations.ts";
import { ground, water } from "./terrain.ts";
import { centered, moving, pilotInput, type Sticks } from "./controls.ts";
import { fleet, type Aircraft, type Camera, type Time, type Weather } from "./aircraft.ts";

export type Obstacle = { x: number; z: number; w: number; d: number; h: number; bottom?: number };
export type CollisionTest = (x: number, y: number, z: number) => boolean;
export type Mode = "parked" | "launching" | "flying" | "landing" | "crashed";
export type Crash = {
  speed: number;
  brokenArms: number;
  age: number;
  startY: number;
  spin: number;
  settled: boolean;
};
export const controlModes = ["Position Hold", "Altitude Hold", "Manual (Acro)"] as const;
export type ControlMode = (typeof controlModes)[number];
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
    crash: null as Crash | null,
    position: null as { x: number; z: number } | null,
    altitude: null as number | null,
    brake: false,
    waitingForCenter: false,
    hovering: false,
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
    impactSpeed: f.crash?.speed ?? 0,
    holding: f.mode === "flying" && f.brake,
    hovering: f.mode === "flying" && f.hovering,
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

export function toggleHold(session: Session) {
  const { flight: f, nav } = session;
  if (session.paused || f.crash || f.battery <= 0 || f.mode === "parked" || f.mode === "launching") return false;
  if (nav.pilot === "auto") release(nav);
  f.mode = "flying";
  f.brake = !f.brake;
  // Ignore a deflected transmitter or held key until the pilot returns to neutral.
  f.waitingForCenter = !f.brake && hasInput(session);
  return true;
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

// Recover to level by the shortest path, even after several full rotations.
function wrapAngle(angle: number) {
  const circle = 2 * Math.PI;
  return angle - Math.round(angle / circle) * circle;
}

// Limit acceleration over the whole horizontal plane, including diagonal stops.
// A position controller compensates for the breeze and leans into a stop.
function trackVelocity(f: Flight, vx: number, vz: number, acceleration: number, wind: number, dt: number) {
  const dx = vx - f.vx;
  const dz = vz - f.vz;
  const change = Math.hypot(dx, dz);
  // Ease into the requested speed so small stick corrections don't command full thrust.
  const response = dt > 0 ? (1 - Math.exp(-7 * dt)) / dt : 0;
  const gain = change > 0 ? Math.min(response, acceleration / change) : 0;
  const ax = dx * gain + (f.vx - wind) * 0.15;
  const az = dz * gain + f.vz * 0.15;
  f.vx += dx * gain * dt;
  f.vz += dz * gain * dt;
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  // Position Hold models velocity directly. Limit the visible lean as a pair on diagonals.
  const maxLean = (f.brake ? 32 : 22) * Math.PI / 180;
  const vertical = Math.max(9.81, Math.hypot(ax, az) / Math.tan(maxLean));
  const level = 1 - Math.exp(-(f.brake ? 8 : 5) * dt);
  f.pitch += (Math.atan2(az * c - ax * s, vertical) - f.pitch) * level;
  f.roll += (Math.atan2(-ax * c - az * s, vertical) - f.roll) * level;
}

// Bits follow the mesh order: front left, front right, rear left, rear right.
function damageMask(f: Flight, axis: "x" | "y" | "z", velocity: number) {
  if (Math.abs(velocity) >= 8) return 0b1111;
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  const x = axis === "y" ? f.roll * velocity : velocity * (axis === "x" ? c : s);
  const z = axis === "y" ? -f.pitch * velocity : velocity * (axis === "x" ? -s : c);
  const lateral = x > 0 ? 0b1010 : 0b0101;
  const longitudinal = z > 0 ? 0b1100 : 0b0011;
  if (Math.abs(velocity) < 4 && Math.min(Math.abs(x), Math.abs(z)) > 0.1)
    return lateral & longitudinal;
  return Math.abs(x) > Math.abs(z) ? lateral : longitudinal;
}

function impact(f: Flight, axis: "x" | "y" | "z", velocity: number) {
  const speed = Math.abs(velocity);
  if (speed === 0) return false;
  if (axis === "y" && velocity < 0) {
    if (speed < 4.5) return false;
  } else if (speed < 2) {
    // A slow scrape can slide along the surface. A direct strike catches the rotors.
    const along = axis === "y" ? Math.hypot(f.vx, f.vz) : Math.hypot(f.vy, axis === "x" ? f.vz : f.vx);
    if (along > speed) return false;
  }
  const spin = Math.sign(velocity) * Math.min(8, 2 + speed * 0.6);
  const brokenArms = damageMask(f, axis, velocity);
  f.crash = { speed, brokenArms, spin, age: 0, startY: f.y, settled: false };
  f.mode = "crashed";
  f.vx = f.vz = f.spin = 0;
  f.vy = Math.min(0, f.vy);
  f.position = f.altitude = null;
  f.hovering = f.brake = f.waitingForCenter = false;
  f.warningTime = 0;
  return true;
}

function advanceWreck(f: Flight, crash: Crash, hit: CollisionTest, dt: number) {
  if (crash.settled) return;
  crash.age += dt;
  const floor = ground(f.x, f.z, f.location);
  f.vy -= 9.81 * dt;
  const nextY = Math.max(floor, f.y + f.vy * dt);
  const blocked = hit(f.x, nextY, f.z);
  if (!blocked) f.y = nextY;
  if (blocked || f.y <= floor) {
    f.vy = 0;
    const settle = 1 - Math.exp(-10 * dt);
    f.pitch *= 1 - settle;
    f.roll += (Math.sign(crash.spin) * 0.38 - f.roll) * settle;
    crash.settled =
      crash.age >= 1.2 &&
      Math.abs(f.pitch) < 0.01 &&
      Math.abs(f.roll - Math.sign(crash.spin) * 0.38) < 0.01;
  } else {
    f.pitch = wrapAngle(f.pitch + crash.spin * 0.48 * dt);
    f.roll = wrapAngle(f.roll + crash.spin * dt);
  }
}

function advanceFlight(
  f: Flight,
  sticks: Sticks,
  hit: CollisionTest,
  dt: number,
  auto: Guidance | undefined,
  craft: Aircraft,
  controlMode: ControlMode = "Position Hold",
) {
  if (f.crash) {
    advanceWreck(f, f.crash, hit, dt);
    return;
  }
  f.warningTime = Math.max(0, f.warningTime - dt);
  const indoor = f.location === "indoor";
  const { throttle } = sticks;
  if (throttle > launchThreshold && f.mode === "parked") launch(f);
  if (f.mode === "parked") return;
  f.elapsed += dt;
  if (f.battery <= 0) f.mode = "landing";
  else if (throttle < 0 || (throttle > 0 && f.mode === "landing")) f.mode = "flying";
  if (f.mode === "launching" && f.y - ground(f.x, f.z, f.location) >= 2.25) {
    f.mode = "flying";
    if (!auto && controlMode === "Manual (Acro)") f.vy = 0;
  }
  const flying = !auto && f.mode === "flying";
  if (!flying) f.brake = f.waitingForCenter = false;
  const locked = f.brake || f.waitingForCenter;
  const positionHold = flying && (locked || controlMode === "Position Hold");
  const acro = flying && !locked && controlMode === "Manual (Acro)";
  const horizontal = f.mode !== "landing" && f.y - ground(f.x, f.z, f.location) > 0.06;
  const forward = horizontal ? sticks.pitch : 0;
  const right = horizontal ? sticks.roll : 0;
  const turn = horizontal ? sticks.yaw : 0;
  const speed = (indoor ? craft.speed * 0.32 : craft.speed) / Math.max(1, Math.hypot(forward, right));
  // Lock each axis after braking so releasing a stick never pulls the drone backwards.
  if (!positionHold || forward || right) f.position = null;
  else if (!f.position && Math.hypot(f.vx, f.vz) < 0.025) {
    f.position = { x: f.x, z: f.z };
    f.vx = f.vz = 0;
  }
  if (!flying || acro || throttle) f.altitude = null;
  else if (f.altitude === null && Math.abs(f.vy) < 0.02) {
    f.altitude = f.y;
    f.vy = 0;
  }

  const wind = indoor ? 0 : 0.8; // Steady eastward breeze in m/s.
  const drag = 1 - Math.exp(-4.2 * dt);
  f.spin += ((auto?.spin ?? turn * craft.turn) - f.spin) * (1 - Math.exp(-(f.brake ? 14 : 7) * dt));
  f.yaw += f.spin * dt;
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  if (acro) {
    // Rate control keeps the last tilt. Mid-stick thrust balances gravity only when level.
    const rate = craft.turn * (indoor ? 0.65 : 1.6);
    f.pitch = wrapAngle(f.pitch - forward * rate * dt);
    f.roll = wrapAngle(f.roll - right * rate * dt);
    const thrust = 9.81 * (1 + throttle);
    const side = -Math.sin(f.roll) * thrust;
    const ahead = -Math.sin(f.pitch) * Math.cos(f.roll) * thrust;
    const limit = craft.speed * (indoor ? 0.32 : 1);
    f.vx += (side * c + ahead * s - (f.vx - wind) * 9.81 / limit) * dt;
    f.vz += (side * s - ahead * c - f.vz * 9.81 / limit) * dt;
    f.vy += (thrust * Math.cos(f.pitch) * Math.cos(f.roll) - 9.81 - f.vy * 0.4) * dt;
    f.vy = clamp(f.vy, -8, craft.climb);
  } else {
    const vx = speed * (forward * s + right * c);
    const vz = speed * (-forward * c + right * s);
    if (positionHold) {
      const targetX = f.position ? clamp(1.5 * (f.position.x - f.x), -2, 2) : vx;
      const targetZ = f.position ? clamp(1.5 * (f.position.z - f.z), -2, 2) : vz;
      const acceleration = (locked ? 9 : 6) * (indoor ? 0.5 : 1);
      trackVelocity(f, targetX, targetZ, acceleration, wind, dt);
    } else if (flying) {
      // Altitude Hold levels the body but does not brake against ground speed.
      const level = 1 - Math.exp(-5 * dt);
      f.pitch += (Math.atan2(-forward * speed * 0.7, 9.81) - f.pitch) * level;
      f.roll += (Math.atan2(-right * speed * 0.7, 9.81) - f.roll) * level;
      const ahead = -9.81 * Math.tan(clamp(f.pitch, -0.9, 0.9));
      const side = -9.81 * Math.tan(clamp(f.roll, -0.9, 0.9));
      f.vx += (side * c + ahead * s - (f.vx - wind) * 0.7) * dt;
      f.vz += (side * s - ahead * c - f.vz * 0.7) * dt;
    } else {
      f.vx += ((auto?.vx ?? vx) - f.vx) * drag;
      f.vz += ((auto?.vz ?? vz) - f.vz) * drag;
      f.pitch += (-(auto ? Math.hypot(auto.vx, auto.vz) / 11 : forward) * 0.17 - f.pitch) * drag;
      f.roll += (-right * 0.22 - f.roll) * drag;
    }
    let lift = throttle * (throttle >= 0 ? craft.climb : 3.4) * (indoor ? 0.48 : 1);
    if (f.altitude !== null) lift = clamp(1.5 * (f.altitude - f.y), -2, 2);
    if (f.mode === "launching") lift = 3;
    if (f.mode === "landing") lift = -clamp((f.y - ground(f.x, f.z, f.location)) * 1.6, 0.65, 3.6);
    if (flying) {
      const maxChange = (locked ? 9 : 6.5) * dt;
      f.vy += clamp(lift - f.vy, -maxChange, maxChange);
    } else {
      f.vy += ((auto?.vy ?? lift) - f.vy) * (1 - Math.exp(-6 * dt));
    }
  }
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
      if (indoor && key !== "y" && impact(f, key, f[velocity])) return;
      f[velocity] = 0;
      warn(f, key === "y" ? "Altitude limit" : indoor ? "Room wall" : "Map boundary");
    } else if (hit(f.x, f.y, f.z)) {
      f[key] = previous;
      if (impact(f, key, f[velocity])) return;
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
    f.y = floor;
    if (f.vy < 0 && impact(f, "y", f.vy)) return;
    f.mode = "parked";
    f.vx = f.vy = f.vz = f.pitch = f.roll = f.spin = 0;
    f.position = f.altitude = null;
    f.brake = f.waitingForCenter = false;
  }
  f.hovering =
    f.mode === "flying" &&
    !!f.position &&
    f.altitude !== null &&
    !turn &&
    Math.abs(f.spin) < 0.02 &&
    Math.hypot(f.vx, f.vy, f.vz) < 0.04 &&
    Math.hypot(f.x - f.position.x, f.y - f.altitude, f.z - f.position.z) < 0.05;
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
    controlMode: "Position Hold" as ControlMode,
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

function hasInput(session: Session) {
  return session.keys.size > 0 || moving(session.touch) || moving(session.pad);
}

export function tick(session: Session, delta: number) {
  if (session.paused || !session.hit) return;
  const f = session.flight;
  if (f.waitingForCenter && !hasInput(session)) f.waitingForCenter = false;
  const locked = f.brake || f.waitingForCenter;
  const sticks = locked ? centered() : pilotInput(session.keys, session.touch, session.pad);
  const manual = !locked && hasInput(session);
  if (session.flight.mode === "parked" && sticks.throttle > launchThreshold && session.flight.battery > 0) {
    session.nav.report = "";
  }
  let remaining = clamp(delta, 0, 0.2);
  session.light += (Number(session.time === "Night") - session.light) * (1 - Math.exp(-5 * remaining));
  while (remaining > 1e-6) {
    const dt = Math.min(1 / 90, remaining);
    const { flight: f, nav, hit } = session;
    if (f.crash) {
      advanceWreck(f, f.crash, hit, dt);
      remaining -= dt;
      continue;
    }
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
    advanceFlight(f, sticks, hit, dt, auto, session.craft, session.controlMode);
    if (f.crash) release(nav);
    else finish(f, nav);
    remaining -= dt;
  }
  session.onFrame();
}
