import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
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
  run(s, 0.45, "KeyW");
  run(s, 2);
  assert.ok(f.z < -4 && telemetry(f).speed < 0.01);
  run(s, 2, "ShiftLeft");
  assert.equal(f.mode, "parked");
  assert.equal(telemetry(f).y, 0);
  assert.ok(f.distance > 8);
});

test("heading changes forward direction, pause freezes motion", () => {
  const s = session();
  launch(s.flight);
  run(s, 2);
  run(s, 1, "KeyE");
  run(s, 1);
  assert.ok(Math.abs(telemetry(s.flight).heading - 90) < 3);
  run(s, 1, "KeyW");
  assert.ok(s.flight.x > 7);
  s.paused = true;
  const frozen = { ...s.flight };
  run(s, 1, "Space");
  assert.deepEqual(s.flight, frozen);
});

test("a wall stops forward motion but permits sideways movement and overflight", () => {
  const s = session();
  launch(s.flight);
  s.hit = checkBoxes([{ x: 0, z: -5, h: 5, w: 40, d: 1 }]);
  run(s, 2);
  run(s, 2, "KeyW", "KeyD");
  assert.ok(s.flight.z >= -3.72 && s.flight.x > 4);
  run(s, 1.5, "Space");
  run(s, 1, "KeyW");
  assert.ok(s.flight.z < -6);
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
  run(s, 1);
  assert.equal(s.nav.leg, "home");
  run(s, 4.8, "KeyS");
  run(s, 1);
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
