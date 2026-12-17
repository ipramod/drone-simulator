import { type Session, tick } from "../sim/flight";
import { room, type LocationId } from "../sim/locations";
import { ground } from "../sim/terrain";
import { shadowMap } from "./shadowMap";
import { drone } from "./drone";
import { landscape } from "./landscape";
import type { Aircraft } from "../sim/aircraft";

export function createScene(craft: Aircraft, location: LocationId) {
  const { mesh, obstacles } = landscape(location);
  const model = drone(craft, true);
  const data = new Float32Array(mesh.data.length + model.data.length);
  data.set(mesh.data);
  data.set(model.data, mesh.data.length);
  return { data, obstacles, shade: shadowMap(data) };
}

export interface ViewProps {
  session: Session;
  onReady: () => void;
  onError: () => void;
}

export function frame(session: Session, aspect: number, delta: number) {
  tick(session, delta);
  const f = session.flight,
    fp = !f.crash && session.camera === "FPV";
  const floor = ground(f.x, f.z, f.location);
  const clearance = Math.max(0, f.y - floor);
  const tall = Math.max(0, Math.min(1, (1.18 - aspect) * 1.6));
  const back = fp ? -0.25 : 2.88 + tall * 0.02 + Math.min(1, clearance * 0.25);
  const up = fp ? 0.272 : 1.045 + tall * 0.435 + Math.min(0.53, clearance * 0.18);
  // Pull the chase camera in when a solid object would hide the aircraft.
  let factor = 1;
  const dx = -Math.sin(f.yaw) * back,
    dz = Math.cos(f.yaw) * back;
  if (!fp && session.hit) {
    for (let i = 1; i <= 8; i++) {
      const u = i / 8;
      if (session.hit(f.x + dx * u, f.y + up * u, f.z + dz * u)) {
        factor = Math.max(0.19, u - 0.14);
        break;
      }
    }
  }
  let eye = [f.x + dx * factor, f.y + up * factor + 0.34 * (1 - factor), f.z + dz * factor];
  let yaw = f.yaw;
  let tilt = fp ? 0.076 : 0.13 + 0.016 * tall + Math.min(0.128, clearance * 0.036);
  let zoom = 1;
  // Keep nearby buildings and furniture visible on takeoff.
  if (f.location !== "alpine" && session.camera === "Chase") {
    zoom = 0.79;
    tilt -= 0.038;
  }
  if (session.camera === "Top") {
    eye = [f.x, f.y + 12, f.z];
    yaw = 0;
    tilt = Math.PI / 2;
  } else if (session.camera === "Ground") {
    eye = [-2, 1.4, 3];
    const range = Math.hypot(f.x - eye[0], f.z - eye[2]);
    yaw = Math.atan2(f.x - eye[0], eye[2] - f.z);
    tilt = Math.atan2(eye[1] - f.y - 0.28, range);
    zoom = Math.min(7, Math.max(1, range / 9));
  } else if (session.camera === "Follow") {
    // A north-facing follow view keeps the landscape steady through yaw turns.
    yaw = 0;
    let back = 5;
    for (let i = 1; i <= 10; i++) {
      if (session.hit?.(f.x, f.y + 0.3 + i * 0.225, f.z + i * 0.5)) {
        back = Math.max(0.75, (i - 1) * 0.5);
        break;
      }
    }
    eye = [f.x, f.y + 0.3 + back * 0.45, f.z + back];
    tilt = 0.42;
  }
  if (f.crash) {
    // Pull back from FPV and keep the wreck in view as it falls.
    const shake = Math.exp(-11 * f.crash.age);
    yaw = f.yaw + 0.045 * shake * Math.sin(86 * f.crash.age);
    eye = [f.x + dx * factor, f.y + up * factor + 0.34 * (1 - factor), f.z + dz * factor];
    tilt = Math.atan2(eye[1] - f.y - 0.1, back * factor);
    zoom = 0.81;
  }
  if (f.location === "indoor") {
    const edge = room.halfSize - 0.35;
    eye[0] = Math.max(-edge, Math.min(edge, eye[0]));
    eye[2] = Math.max(-edge, Math.min(edge, eye[2]));
    if (!f.crash && session.camera === "Top") zoom = Math.min(1, (room.height - f.y - 0.65) / 9);
    eye[1] = Math.min(eye[1], room.height - 0.35);
  }
  return {
    eye,
    aircraft: [f.x, f.y, f.z, floor],
    attitude: [f.yaw, f.pitch, f.roll, f.rotor],
    view: [aspect, tilt, session.light, Number(fp)],
    environment: [
      yaw,
      zoom,
      session.time === "Morning" ? 0.45 : session.time === "Sunset" ? 1 : 0,
      f.location === "indoor" ? 0 : session.weather === "Fog" ? 1 : session.weather === "Haze" ? 0.32 : 0,
    ],
  };
}
