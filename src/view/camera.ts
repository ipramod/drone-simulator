import type { Flight, Session } from "../sim/flight.ts";
import { room } from "../sim/locations.ts";
import { ground } from "../sim/terrain.ts";

function lensPosition(f: Flight, floor: number) {
  // Rotate the lens around the same body pivot as the aircraft in the vertex shader.
  const below = 0.28 - 0.127;
  const forward = 0.377;
  const side = below * Math.sin(f.roll);
  const down = below * Math.cos(f.roll);
  const ahead = forward * Math.cos(f.pitch) + down * Math.sin(f.pitch);
  const height = 0.28 + forward * Math.sin(f.pitch) - down * Math.cos(f.pitch);
  const sin = Math.sin(f.yaw),
    cos = Math.cos(f.yaw);
  return [
    f.x + side * cos + ahead * sin,
    Math.max(floor + 0.05, f.y + height),
    f.z + side * sin - ahead * cos,
  ];
}

// A trailing view follows the flight path. At low speed, yaw takes over
// so slight wind drift cannot turn the camera away from the pilot's heading.
function followHeading(f: Flight, previous: number | undefined, delta: number) {
  const speed = Math.hypot(f.vx, f.vz);
  const target = speed > 1 ? Math.atan2(f.vx, -f.vz) : f.yaw;
  if (previous === undefined) return target;

  const diff = target - previous;
  const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
  return previous + turn * (1 - Math.exp(-5 * delta));
}

export function createCamera() {
  let lastFlight: Flight | undefined;
  let heading: number | undefined;

  return (session: Session, aspect: number, delta: number) => {
    const f = session.flight;
    const floor = ground(f.x, f.z, f.location);
    const mode = f.crash ? "Chase" : session.camera;
    const fp = mode === "FPV";
    const fixedLens = fp && session.controlMode === "Manual (Acro)";
    const indoor = f.location === "indoor";
    if (mode !== "Follow" || lastFlight !== f || f.mode === "parked") heading = undefined;
    lastFlight = f;

    let eye: number[];
    let yaw = f.yaw;
    let tilt: number;
    let zoom = 1;

    if (fp) {
      eye = lensPosition(f, floor);
      tilt = 0.076;
      zoom = 0.8;
    } else if (mode === "Top") {
      eye = [f.x, f.y + 12, f.z];
      yaw = 0;
      tilt = Math.PI / 2;
      if (indoor) zoom = Math.min(1, (room.height - f.y - 0.65) / 9);
    } else if (mode === "Ground") {
      eye = [-2, 1.4, 3];
      const range = Math.hypot(f.x - eye[0], f.z - eye[2]);
      yaw = Math.atan2(f.x - eye[0], eye[2] - f.z);
      tilt = Math.atan2(eye[1] - f.y - 0.28, range);
      zoom = Math.min(7, Math.max(1, range / 9));
    } else if (mode === "Follow") {
      heading = followHeading(f, heading, session.paused ? 0 : Math.min(delta, 0.2));
      yaw = heading;
      const dx = -Math.sin(yaw),
        dz = Math.cos(yaw);
      let back = 5;
      for (let d = 0.5; d <= back; d += 0.5) {
        if (session.hit?.(f.x + dx * d, f.y + 0.3 + d * 0.45, f.z + dz * d)) {
          back = Math.max(0.75, d - 0.5);
          break;
        }
      }
      eye = [f.x + dx * back, f.y + 0.3 + back * 0.45, f.z + dz * back];
      tilt = 0.42;
    } else {
      const clearance = Math.max(0, f.y - floor);
      const tall = Math.max(0, Math.min(1, (1.18 - aspect) * 1.6));
      const back = 2.88 + tall * 0.02 + Math.min(1, clearance * 0.25);
      const up = 1.045 + tall * 0.435 + Math.min(0.53, clearance * 0.18);
      const dx = -Math.sin(yaw) * back,
        dz = Math.cos(yaw) * back;
      let factor = 1;
      for (let i = 1; i <= 8; i++) {
        const u = i / 8;
        if (session.hit?.(f.x + dx * u, f.y + up * u, f.z + dz * u)) {
          factor = Math.max(0.19, u - 0.14);
          break;
        }
      }
      eye = [f.x + dx * factor, f.y + up * factor + 0.34 * (1 - factor), f.z + dz * factor];
      tilt = 0.13 + 0.016 * tall + Math.min(0.128, clearance * 0.036);
      if (f.crash) {
        const shake = Math.exp(-11 * f.crash.age);
        yaw += 0.045 * shake * Math.sin(86 * f.crash.age);
        tilt = Math.atan2(eye[1] - f.y - 0.1, back * factor);
        zoom = 0.81;
      } else if (f.location !== "alpine") {
        zoom = 0.79;
        tilt -= 0.038;
      }
    }

    if (indoor) {
      const edge = room.halfSize - 0.35;
      eye[0] = Math.max(-edge, Math.min(edge, eye[0]));
      eye[2] = Math.max(-edge, Math.min(edge, eye[2]));
      eye[1] = Math.min(eye[1], room.height - 0.35);
    }

    return {
      eye,
      aircraft: [f.x, f.y, f.z, floor],
      attitude: [f.yaw, f.pitch, f.roll, f.rotor],
      // The shader hides the aircraft in both FPV modes. Only the fixed lens banks with it.
      view: [aspect, tilt, session.light, fixedLens ? 2 : Number(fp)],
      environment: [
        yaw,
        zoom,
        session.time === "Morning" ? 0.45 : session.time === "Sunset" ? 1 : 0,
        indoor ? 0 : session.weather === "Fog" ? 1 : session.weather === "Haze" ? 0.32 : 0,
      ],
    };
  };
}
