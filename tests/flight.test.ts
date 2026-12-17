import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  boundary,
  toggleHold,
  checkBoxes,
  launch,
  newFlight,
  newSession,
  step,
  telemetry,
  tick,
  type Session,
} from "../src/sim/flight.ts";
import { returnHome, startCourse } from "../src/sim/navigation.ts";
import { ground, water } from "../src/sim/terrain.ts";
import { predict } from "../src/sim/regression.ts";
import { landscape } from "../src/view/landscape.ts";

const { obstacles } = landscape();
const hit = checkBoxes(obstacles);
function session() {
  const s = newSession();
  s.hit = hit;
  return s;
}
function run(s: Session, seconds: number, ...keys: string[]) {
  s.keys = new Set(keys);
  for (let i = 0; i < Math.round(seconds * 60); i++) tick(s, 1 / 60);
}

test("takeoff, braking into hover, battery use and manual landing", () => {
  const s = session();
  const f = s.flight;
  run(s, 1, "KeyW");
  assert.deepEqual(f, newFlight());
  launch(f);
  run(s, 2);
  assert.equal(f.mode, "flying");
  assert.ok(f.y > 2.2 && f.y < 3);
  assert.ok(f.battery < 100);
  run(s, 0.9, "KeyW");
  run(s, 2);
  assert.ok(f.z < -4 && telemetry(f).speed < 0.01);
  run(s, 2, "ShiftLeft");
  assert.equal(f.mode, "parked");
  assert.equal(telemetry(f).y, 0);
  assert.ok(f.distance > 8);
});

test("Position Hold banks gently in each direction and levels out on release", () => {
  for (const key of ["KeyW", "KeyS", "KeyA", "KeyD"]) {
    const s = session();
    s.hit = () => false;
    const f = s.flight;
    Object.assign(f, { mode: "flying", y: 5 });
    run(s, 0.8, key);
    const lean = Math.hypot(f.pitch, f.roll);
    assert.ok(lean > 0.1 && lean < 0.4);
    assert.equal(f.y, 5);
    run(s, 2);
    assert.ok(f.hovering && Math.hypot(f.pitch, f.roll) < 0.02);
    assert.equal(f.y, 5);
  }
});

test("small stick corrections use less acceleration than a full deflection", () => {
  const s = session();
  Object.assign(s.flight, { mode: "flying", y: 5 });
  s.pad.roll = 0.03;
  run(s, 1 / 60);
  assert.ok(s.flight.vx > 0 && s.flight.vx < 0.05);
});

test("position hold corrects drift and lets the pilot turn or climb in place", () => {
  const s = session();
  const f = s.flight;
  launch(f);
  run(s, 3);
  assert.equal(telemetry(f).hovering, true);
  assert.equal(telemetry(f).vertical, 0);
  const { x, y, z } = f;
  f.x += 1;
  f.z -= 1;
  f.y += 0.5;
  run(s, 0.1);
  assert.equal(telemetry(f).hovering, false);
  run(s, 5);
  assert.ok(Math.hypot(f.x - x, f.y - y, f.z - z) < 0.01);
  run(s, 0.5, "KeyE", "Space");
  assert.equal(f.hovering, false);
  run(s, 2);
  assert.ok(f.hovering && f.y > y + 1 && f.yaw > 0);
  assert.ok(Math.hypot(f.x - x, f.z - z) < 0.01);
});

test("Hold stays locked through new input and requires neutral after release", () => {
  const s = session();
  const f = s.flight;
  launch(f);
  run(s, 2);
  s.pad.throttle = 0.5;
  s.touch.roll = 0.3;
  run(s, 0.5, "KeyW");
  const { z, battery, elapsed } = f;
  assert.ok(toggleHold(s));
  run(s, 1, "KeyW");
  assert.ok(f.hovering && telemetry(f).holding && z - f.z < 1);
  assert.ok(f.battery < battery && f.elapsed > elapsed);
  const position = [f.x, f.y, f.z, f.yaw];
  s.pad.throttle = s.touch.roll = 0;
  run(s, 0.2);
  s.pad.throttle = -1;
  s.touch.roll = -1;
  run(s, 1, "KeyE", "KeyW");
  assert.deepEqual([f.x, f.y, f.z, f.yaw], position);
  assert.ok(toggleHold(s));
  assert.ok(!telemetry(f).holding);
  run(s, 0.1);
  assert.ok(f.waitingForCenter);
  s.pad.throttle = 0;
  run(s, 0.1);
  assert.ok(f.waitingForCenter);
  s.touch.roll = 0;
  run(s, 0.1);
  assert.ok(!f.waitingForCenter && f.hovering);
  run(s, 0.2, "KeyW");
  assert.ok(!f.brake && !f.hovering && f.vz < -1);
});

test("hold interrupts automatic flight and powered landings but respects battery depletion", () => {
  const s = session();
  const f = s.flight;
  assert.equal(toggleHold(s), false);
  launch(f);
  run(s, 2);
  startCourse(s.nav, "manual");
  toggleHold(s);
  assert.ok(s.nav.course);
  returnHome(s.nav);
  run(s, 0.2);
  assert.equal(s.nav.pilot, "auto");
  assert.ok(toggleHold(s));
  assert.equal(s.nav.pilot, "manual");
  run(s, 1);
  assert.ok(f.hovering);
  f.mode = "landing";
  run(s, 0.2);
  assert.ok(toggleHold(s));
  run(s, 1);
  assert.ok(f.hovering);
  f.battery = 0;
  assert.equal(toggleHold(s), false);
  run(s, 5);
  assert.equal(f.mode, "parked");
  assert.equal(f.hovering, false);
});

test("centering slows the drone progressively and the brake stops it sooner", () => {
  function stop(speed: number, brake: boolean) {
    const s = session();
    s.hit = () => false;
    Object.assign(s.flight, { mode: "flying", y: 5, vz: -speed });
    if (brake) toggleHold(s);
    run(s, 0.25);
    assert.ok(s.flight.pitch > 0 && s.flight.vz < 0);
    run(s, 2);
    assert.ok(s.flight.hovering);
    assert.equal(telemetry(s.flight).holding, brake);
    return -s.flight.z;
  }
  const normal = stop(10, false);
  assert.ok(Math.abs(normal - 10 ** 2 / (2 * 6)) < 0.1);
  assert.ok(stop(10, true) < normal);
  assert.ok(stop(5, false) < normal / 2);
});

test("altitude hold drifts outdoors, stays still indoors and brake counters the breeze", () => {
  for (const location of ["indoor", "metro", "alpine"] as const) {
    const s = session();
    s.flight = newFlight(location);
    s.hit = () => false;
    s.controlMode = "Altitude Hold";
    launch(s.flight);
    run(s, 6);
    const f = s.flight;
    if (location === "indoor") assert.equal(f.x, 0);
    else assert.ok(f.x > 2);
    const y = f.y;
    toggleHold(s);
    run(s, 1);
    const x = f.x;
    run(s, 3);
    assert.equal(f.x, x);
    assert.equal(f.y, y);
    toggleHold(s);
    run(s, 2);
    if (location !== "indoor") assert.ok(f.x > x + 0.5);
  }
});

test("altitude hold allows coasting and acro retains tilt until the pilot brakes", () => {
  const s = session();
  const f = s.flight;
  s.controlMode = "Altitude Hold";
  launch(f);
  run(s, 2);
  const y = f.y;
  run(s, 0.5, "KeyW");
  run(s, 0.7);
  assert.ok(f.vz < -1 && !f.position && !f.hovering);
  assert.ok(Math.abs(f.y - y) < 0.01);
  toggleHold(s);
  run(s, 1);
  assert.ok(f.hovering);
  s.controlMode = "Manual (Acro)";
  toggleHold(s);
  run(s, 0.1, "KeyD");
  const roll = f.roll;
  run(s, 0.4);
  assert.ok(roll < 0 && f.roll === roll && !f.hovering && f.vy < 0);
  toggleHold(s);
  run(s, 1);
  assert.ok(f.hovering && Math.abs(f.roll) < 0.02);
});

test("heading changes forward direction, pause freezes motion", () => {
  const s = session();
  launch(s.flight);
  run(s, 2);
  run(s, 1, "KeyE");
  run(s, 1);
  assert.ok(Math.abs(telemetry(s.flight).heading - 90) < 3);
  run(s, 1.6, "KeyW");
  assert.ok(s.flight.x > 7);
  s.paused = true;
  const frozen = { ...s.flight };
  run(s, 1, "Space");
  assert.deepEqual(s.flight, frozen);
});

test("a slow head-on strike at the west Metro tower breaks the rotors instead of hovering", () => {
  const s = session();
  s.hit = checkBoxes(landscape("metro").obstacles);
  s.flight = newFlight("metro");
  const f = s.flight;
  Object.assign(f, { mode: "flying", x: -15, y: 17.8, z: -53.1 });
  s.pad.pitch = 0.1;
  run(s, 0.5);
  assert.equal(f.mode, "crashed");
  assert.ok(f.crash && f.crash.speed > 0 && f.crash.speed < 2);
  assert.equal(f.crash.brokenArms, 0b0011);
  assert.ok(f.y < 17.8 && !f.hovering);
  run(s, 3, "KeyW");
  assert.equal(f.mode, "crashed");
  assert.ok(f.crash.settled);
});

test("a glancing wall contact permits sideways movement and overflight", () => {
  const s = session();
  launch(s.flight);
  s.hit = checkBoxes([{ x: 0, z: -5, h: 5, w: 40, d: 1 }]);
  run(s, 2);
  s.flight.z = -3.5;
  s.pad.pitch = 0.08;
  run(s, 2, "KeyD");
  assert.equal(s.flight.crash, null);
  s.pad.pitch = 0;
  assert.ok(s.flight.z >= -3.72 && s.flight.x > 4);
  run(s, 1.5, "Space");
  run(s, 1, "KeyW");
  assert.ok(s.flight.z < -6);
});

test("a direct impact breaks the drone, ends the route and prevents relaunch until reset", () => {
  const s = session();
  s.hit = checkBoxes([{ x: 0, z: -5, h: 9, w: 40, d: 1 }]);
  startCourse(s.nav, "manual");
  launch(s.flight);
  run(s, 2);
  run(s, 1.3, "KeyW");
  const f = s.flight;
  assert.equal(f.mode, "crashed");
  assert.ok(telemetry(f).impactSpeed > 5);
  assert.equal(f.crash?.brokenArms, 0b0011);
  assert.equal(s.nav.course, false);
  assert.equal(toggleHold(s), false);
  const { rotor, elapsed, battery } = f;
  launch(f);
  run(s, 3, "Space", "KeyD");
  assert.equal(f.mode, "crashed");
  assert.ok(f.crash?.settled);
  assert.equal(f.y, ground(f.x, f.z));
  assert.deepEqual([f.rotor, f.elapsed, f.battery], [rotor, elapsed, battery]);
  s.flight = newFlight();
  launch(s.flight);
  run(s, 2);
  assert.equal(s.flight.mode, "flying");
  assert.equal(s.flight.crash, null);
});

test("a high-speed fall crashes, but an ordinary landing and a virtual boundary are safe", () => {
  const s = session();
  s.hit = () => false;
  Object.assign(s.flight, { mode: "flying", y: 0.04, vy: -7 });
  run(s, 0.1);
  assert.equal(s.flight.mode, "crashed");
  s.flight = newFlight();
  Object.assign(s.flight, { mode: "landing", y: 2 });
  run(s, 4);
  assert.equal(s.flight.mode, "parked");
  assert.equal(s.flight.crash, null);
  Object.assign(s.flight, { mode: "flying", x: boundary, y: 20, vx: 10 });
  run(s, 0.1, "KeyD");
  assert.equal(s.flight.crash, null);
  assert.equal(s.flight.warning, "Map boundary");
});

test("landing over the lake is blocked while power remains", () => {
  const s = session(),
    f = s.flight;
  Object.assign(f, { x: -30, z: -42, y: 5, mode: "landing" });
  run(s, 5);
  assert.equal(ground(f.x, f.z), water);
  assert.ok(f.y > water);
  assert.equal(f.mode, "flying");
});

test("the autopilot clears the checkpoint flag, returns and lands without collisions", () => {
  const s = session();
  launch(s.flight);
  startCourse(s.nav, "auto");
  for (let i = 0; i < 2400 && s.flight.mode !== "parked"; i++) {
    tick(s, 1 / 60);
    assert.equal(s.flight.warning, "");
  }
  assert.ok(s.nav.results.auto, s.nav.report);
  assert.ok(s.nav.results.auto.distance > 103);
  assert.ok(Math.hypot(s.flight.x, s.flight.z) < 0.5);
  assert.equal(s.flight.mode, "parked");
});

test("manual override and automatic return at low battery", () => {
  const s = session();
  Object.assign(s.flight, { x: 34, y: 3, z: -32, mode: "flying" });
  returnHome(s.nav);
  run(s, 0.25, "KeyS");
  assert.equal(s.nav.pilot, "manual");
  s.flight.battery = 9.9;
  run(s, 20);
  assert.equal(s.flight.mode, "parked");
  assert.equal(s.nav.report, "Home reached");
  assert.ok(s.flight.battery > 0);
});

test("zero charge stops powered flight", () => {
  const f = newFlight();
  f.y = 5;
  f.mode = "flying";
  f.battery = 0;
  for (let i = 0; i < 500; i++) step(f, new Set(["Space"]), () => false, 1 / 90);
  assert.equal(f.mode, "parked");
  assert.equal(f.y, 0);
});

test("model beats a constant baseline on held-out simulated flights", () => {
  const { model, results } = JSON.parse(
    readFileSync(new URL("../src/sim/battery.json", import.meta.url), "utf8"),
  );
  assert.equal(results.test, 300);
  assert.ok(results.mae < results.baseline / 2);
  assert.ok(predict(model, 0, 0) > 0);
  assert.ok(predict(model, 11, 4.5) > predict(model, 0, 0));
});

test("a manually flown round trip and an automated run can be compared", () => {
  const s = session();
  startCourse(s.nav, "manual");
  launch(s.flight);
  run(s, 2.5, "Space");
  run(s, 1 / 3, "KeyE");
  run(s, 1);
  run(s, 4.8, "KeyW");
  run(s, 2);
  assert.equal(s.nav.leg, "home");
  run(s, 4.8, "KeyS");
  run(s, 2);
  s.flight.mode = "landing";
  run(s, 6);
  assert.ok(s.nav.results.manual);
  s.flight = newFlight();
  startCourse(s.nav, "auto");
  launch(s.flight);
  run(s, 30);
  assert.ok(s.nav.results.auto);
  assert.ok(s.nav.results.manual);
});

test("the pilot can take over a low-battery return", () => {
  const s = session();
  Object.assign(s.flight, { x: 34, y: 7, z: -32, mode: "flying", battery: 9 });
  run(s, 0.3);
  assert.equal(s.nav.pilot, "auto");
  run(s, 0.3, "KeyA");
  run(s, 0.3);
  assert.equal(s.nav.pilot, "manual");
});
