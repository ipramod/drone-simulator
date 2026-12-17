import test from "node:test";
import assert from "node:assert/strict";
import { centered, pilotInput } from "../src/sim/controls.ts";
import {
  checkBoxes,
  returnReserve,
  radius,
  launch,
  newFlight,
  newSession,
  telemetry,
  tick,
} from "../src/sim/flight.ts";
import { boundary, locations, room, type LocationId } from "../src/sim/locations.ts";
import { startCourse, returnHome } from "../src/sim/navigation.ts";
import { ground, water } from "../src/sim/terrain.ts";
import { landscape } from "../src/view/landscape.ts";
import { cityPlan } from "../src/view/cityPlan.ts";

test("the guide combines keyboard, touch and gamepad per axis", () => {
  const pad = { throttle: 0.3, pitch: 0.5, roll: 0.8, yaw: -1 };
  const touch = { ...centered(), roll: -0.4 };
  assert.deepEqual(pilotInput(new Set(["KeyE", "KeyS"]), touch, pad), {
    throttle: 0.3,
    yaw: 1,
    pitch: -1,
    roll: -0.4,
  });
  assert.deepEqual(pilotInput(new Set(["ShiftRight", "KeyQ", "KeyW", "KeyA"]), touch, pad), {
    throttle: -1,
    yaw: -1,
    pitch: 1,
    roll: -1,
  });
  assert.deepEqual(pilotInput(new Set(), centered(), pad), pad);
});

test("only the three generic environments appear in the hangar", () => {
  assert.deepEqual(
    Object.values(locations).map((env) => env.name),
    ["Metro", "Alpine Valley", "Indoor Room"],
  );
});

for (const city of Object.keys(locations) as LocationId[]) {
  test(city + " scenery, landmarks, map and automatic round trip", () => {
    const { mesh, obstacles } = landscape(city);
    const hit = checkBoxes(obstacles);
    assert.ok(mesh.data.length && mesh.data.every(Number.isFinite));
    assert.equal(hit(0, 0, 0), false);
    assert.equal(ground(0, 0, city), 0);
    if (city === "metro") {
      const plan = cityPlan();
      assert.ok(plan.blocks.length > 1500);
      assert.equal(ground(-60, 0, city), water);
      for (const block of plan.blocks) {
        assert.equal(hit(block.x, block.h - 1, block.z), true);
        assert.equal(ground(block.x, block.z, city), 0);
      }
      assert.equal(hit(0, 3, -62), false);
      assert.equal(hit(0, 13, -62), true);
      assert.equal(hit(14, 25, -62), true);
      for (const y of [3, 14]) {
        const approach = newSession();
        approach.hit = hit;
        approach.flight = newFlight("metro");
        Object.assign(approach.flight, { mode: "flying", y, z: -80 });
        returnHome(approach.nav);
        for (let i = 0; i < 2400 && approach.flight.mode !== "parked"; i++) {
          tick(approach, 1 / 60);
          assert.equal(approach.flight.warning, "");
        }
        assert.equal(approach.nav.report, "Home reached");
      }
    }
    const s = newSession();
    s.flight = newFlight(city);
    s.hit = hit;
    launch(s.flight);
    startCourse(s.nav, "auto");
    for (let i = 0; i < 2400 && s.flight.mode !== "parked"; i++) {
      tick(s, 1 / 60);
      assert.equal(s.flight.warning, "");
    }
    assert.equal(telemetry(s.flight).location, city);
    assert.equal(s.nav.report, "Course complete");
    assert.ok(Math.hypot(s.flight.x, s.flight.z) < 0.5);
    if (city === "indoor") {
      Object.assign(s.flight, { mode: "flying", y: 3 });
      s.keys.add("KeyD");
      for (let i = 0; i < 600; i++) tick(s, 1 / 60);
      assert.equal(s.flight.mode, "crashed");
      assert.ok(telemetry(s.flight).impactSpeed > 0);
      assert.ok(s.flight.crash?.brokenArms);
      assert.ok(s.flight.x <= room.halfSize - radius);
      assert.ok(hit(0, 1, -7.5) && !hit(0, 3, -7.5));
      return;
    }
    assert.equal(boundary, 500);
    s.flight = newFlight(city);
    Object.assign(s.flight, { x: 499, y: 74, z: -499, mode: "flying" });
    s.keys.add("KeyD");
    for (let i = 0; i < 80; i++) tick(s, 1 / 60);
    assert.equal(s.flight.warning, "Map boundary");
    assert.ok(s.flight.x <= boundary && s.flight.x > boundary - 1);
    s.keys.clear();
    s.flight.battery = returnReserve(s.flight);
    for (let i = 0; i < 9000 && s.flight.mode !== "parked"; i++) tick(s, 1 / 60);
    assert.equal(s.nav.report, "Home reached");
    assert.ok(s.flight.battery > 0);
  });
}
