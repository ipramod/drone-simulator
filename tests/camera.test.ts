import test from "node:test";
import assert from "node:assert/strict";
import { newFlight, newSession, tick, type Session } from "../src/sim/flight.ts";
import { createCamera } from "../src/view/camera.ts";

function airborne(camera: Session["camera"]) {
  const session = newSession();
  session.camera = camera;
  session.hit = () => false;
  session.flight.mode = "flying";
  session.flight.y = 6;
  return session;
}

const dt = 1 / 60;
const aspect = 16 / 9;

test("FPV moves with the drone and turns with the nose during flight", () => {
  const s = airborne("FPV");
  const camera = createCamera();
  const start = camera(s, aspect, dt);
  assert.equal(start.view[3], 1);
  assert.ok(start.eye[2] < s.flight.z);

  s.keys.add("KeyW");
  s.keys.add("Space");
  for (let i = 0; i < 60; i++) tick(s, dt);
  const forward = camera(s, aspect, dt);
  assert.ok(forward.eye[2] < start.eye[2] - 1);
  assert.ok(forward.eye[1] > start.eye[1] + 1);
  assert.ok(forward.attitude[1] < 0);

  s.keys.clear();
  s.keys.add("KeyE");
  for (let i = 0; i < 60; i++) tick(s, dt);
  const turned = camera(s, aspect, dt);
  assert.equal(turned.environment[0], s.flight.yaw);
  assert.ok(turned.eye[0] > s.flight.x);
});

test("assisted FPV keeps the horizon level during movement and braking", () => {
  for (const mode of ["Position Hold", "Altitude Hold"] as const) {
    const s = airborne("FPV");
    s.controlMode = mode;
    const camera = createCamera();
    const level = camera(s, aspect, dt);
    s.keys.add("KeyW");
    s.keys.add("KeyD");
    for (let i = 0; i < 40; i++) tick(s, dt);
    const moving = camera(s, aspect, dt);
    assert.ok(moving.attitude[1] < 0 && moving.attitude[2] < 0);
    assert.ok(moving.eye[0] > level.eye[0] && moving.eye[2] < level.eye[2]);
    assert.deepEqual(moving.view, level.view);
    s.keys.clear();
    for (let i = 0; i < 20; i++) tick(s, dt);
    assert.deepEqual(camera(s, aspect, dt).view, level.view);
  }
});

test("switching to Acro couples the FPV lens to the body without changing the flight", () => {
  const s = airborne("FPV");
  const camera = createCamera();
  Object.assign(s.flight, { yaw: 0.6, pitch: -0.4, roll: 0.3 });
  const assisted = camera(s, aspect, dt);
  s.controlMode = "Manual (Acro)";
  const acro = camera(s, aspect, dt);
  assert.equal(assisted.view[3], 1);
  assert.equal(acro.view[3], 2);
  assert.deepEqual(assisted.eye, acro.eye);
  assert.deepEqual(assisted.attitude, acro.attitude);
  assert.deepEqual(assisted.environment, acro.environment);
  s.camera = "Chase";
  assert.equal(camera(s, aspect, dt).view[3], 0);
});

test("FPV mounts the lens below the body and rotates it through pitch and roll", () => {
  const s = airborne("FPV");
  const camera = createCamera();
  const level = camera(s, aspect, dt);
  assert.ok(level.eye[1] < s.flight.y + 0.28);
  s.flight.pitch = -0.4;
  assert.ok(camera(s, aspect, dt).eye[1] < level.eye[1]);
  s.flight.roll = -0.3;
  assert.ok(camera(s, aspect, dt).eye[0] < level.eye[0]);
});

test("Follow turns smoothly into a slide, then faces the nose at hover", () => {
  const s = airborne("Follow");
  const camera = createCamera();
  camera(s, aspect, dt);
  s.flight.vx = 5;
  const first = camera(s, aspect, dt);
  assert.ok(first.environment[0] > 0 && first.environment[0] < 0.2);
  for (let i = 0; i < 60; i++) camera(s, aspect, dt);
  assert.ok(camera(s, aspect, dt).eye[0] < -4.9);
  s.flight.vx = 0;
  s.flight.yaw = Math.PI;
  for (let i = 0; i < 60; i++) camera(s, aspect, dt);
  assert.ok(camera(s, aspect, dt).eye[2] < -4.9);
});

test("Follow checks obstructions behind the current direction of travel", () => {
  const s = airborne("Follow");
  s.flight.vx = 4;
  s.hit = (x) => x <= -2;
  const { eye } = createCamera()(s, aspect, dt);
  assert.ok(eye[0] < 0 && eye[0] > -2);
  assert.ok(Math.abs(eye[2]) < 1e-6);
});

test("Follow takes the short turn across south and resets on camera or flight changes", () => {
  const s = airborne("Follow");
  const camera = createCamera();
  s.flight.yaw = Math.PI - 0.02;
  camera(s, aspect, dt);
  s.flight.yaw = -Math.PI + 0.02;
  assert.ok(camera(s, aspect, dt).environment[0] > Math.PI - 0.02);

  s.camera = "FPV";
  camera(s, aspect, dt);
  s.flight.yaw = 1;
  s.camera = "Follow";
  assert.equal(camera(s, aspect, dt).environment[0], 1);
  s.flight = newFlight();
  s.flight.mode = "launching";
  assert.equal(camera(s, aspect, dt).environment[0], 0);
});
