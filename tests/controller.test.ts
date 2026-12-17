import test from "node:test";
import assert from "node:assert/strict";
import { centered, stickPosition } from "../src/sim/controls.ts";
import { clearInput, launch, newSession, tick, type Session } from "../src/sim/flight.ts";
import {
  bindAxis,
  bindButton,
  calibrateRadio,
  createReader,
  defaults,
  detectAxis,
  detectTrigger,
  deviceInfo,
  initialController,
  matches,
  profileKey,
  readSticks,
  scanPads,
} from "../src/sim/gamepad.ts";
import { startCourse } from "../src/sim/navigation.ts";

function gamepad() {
  return {
    id: "Test gamepad",
    index: 1,
    mapping: "standard" as const,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 12 }, () => ({ pressed: false, touched: false, value: 0 })),
  };
}

function advance(s: Session, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) tick(s, 1 / 60);
}

test("missing or blocked Gamepad API leaves keyboard and touch available", () => {
  const blocked = scanPads({
    getGamepads: () => {
      throw new Error("Permission denied");
    },
  });
  assert.match(blocked.issue, /blocked/);
  assert.deepEqual(blocked.pads, []);
  assert.match(scanPads({}).issue, /unavailable/);
  const s = newSession();
  s.hit = () => false;
  s.keys.add("Space");
  advance(s, 1);
  s.keys.clear();
  s.touch.pitch = stickPosition(0, 1).y;
  advance(s, 1.5);
  assert.ok(s.flight.z < -5);
  clearInput(s);
  advance(s, 2);
  assert.ok(Math.abs(s.flight.vz) < 0.01);
});

test("unplugging a device or reusing its slot cannot switch control to a different pad", () => {
  const pad = gamepad();
  const selected = deviceInfo(pad);
  const second = { ...pad, index: 2 };
  const source = { getGamepads: () => [null, pad, second] };
  const active = () => scanPads(source).pads.find((p) => matches(selected, p));
  assert.equal(active(), pad);
  pad.connected = false;
  assert.equal(active(), undefined);
  pad.id = "Replacement";
  pad.connected = true;
  assert.equal(active(), undefined);
});

test("default actions use only available gamepad buttons and leave radio switches unassigned", () => {
  const pad = gamepad();
  assert.deepEqual(defaults(pad).buttons, { flight: 0, hold: 1, camera: 3, pause: 9 });
  pad.buttons.length = 2;
  assert.deepEqual(defaults(pad).buttons, { flight: 0, hold: 1, camera: -1, pause: -1 });
  const radio = { ...pad, mapping: "" as const };
  assert.deepEqual(defaults(radio).buttons, { flight: -1, hold: -1, camera: -1, pause: -1 });
});

test("standard mapping handles tiny drift, proportional travel and calibrated endpoints", () => {
  const pad = gamepad();
  const profile = defaults(pad);
  pad.axes = [0.03, -0.11, 0.01, -0.02];
  assert.deepEqual(readSticks(pad, profile), centered());
  pad.axes = [1, -0.56, -1, -1];
  const sticks = readSticks(pad, profile);
  assert.ok(Math.abs(sticks.throttle - 0.5) < 1e-6);
  assert.equal(sticks.yaw, 1);
  assert.equal(sticks.roll, -1);
  assert.equal(sticks.pitch, 1);
  profile.centers = [0.2, -0.14, 0.1, 0.19];
  pad.axes = [...profile.centers];
  assert.deepEqual(readSticks(pad, profile), centered());
  pad.axes = [-1, 1, 1, -1];
  assert.deepEqual(readSticks(pad, profile), { yaw: -1, throttle: -1, roll: 1, pitch: 1 });
});

test("a USB radio with no buttons can learn, invert and swap axes without conflicts", () => {
  const radio = { ...gamepad(), mapping: "" as const, buttons: [], axes: [0, 0, 0, 0, 0, 0] };
  const p = defaults(radio);
  assert.deepEqual(p.axes, { roll: 1, pitch: 2, throttle: 3, yaw: 4 });
  const binding = detectAxis(radio.axes, [0, -0.08, -0.9, 0, 0.2, 0]);
  assert.equal(binding, -3);
  const remapped = bindAxis(p, "yaw", binding);
  assert.equal(remapped.axes.throttle, 4);
  radio.axes[2] = -1;
  assert.equal(readSticks(radio, remapped).yaw, 1);
  assert.equal(readSticks(radio, bindAxis(remapped, "yaw", 3)).yaw, -1);
  assert.equal(bindAxis(remapped, "roll", -6).axes.roll, -6);
});

test("guided radio setup learns channel order and direction, ignoring unused switches", () => {
  const radio = { ...gamepad(), mapping: "" as const, axes: [0.08, 0, 0, 0, -1, 0], buttons: [] };
  const wizard = calibrateRadio(radio, defaults(radio));
  const move = (index: number, value: number) => {
    radio.axes[index] = value;
    return wizard(radio);
  };
  move(1, -1);
  assert.match(wizard(radio).prompt, /middle/);
  move(1, 0);
  assert.match(move(1, 1).prompt, /already/);
  move(1, 0);
  move(5, 1);
  move(5, 0);
  move(0, -1);
  move(0, 0.08);
  move(2, -1);
  const { profile } = move(2, 0);
  assert.ok(profile);
  assert.deepEqual(profile.axes, { throttle: -2, yaw: 6, pitch: -1, roll: -3 });
  assert.deepEqual(readSticks(radio, profile), centered());
  const reader = createReader(profile);
  const s = newSession();
  s.hit = () => false;
  reader(radio, false);
  radio.axes[1] = -1;
  s.pad = reader(radio, false).sticks;
  advance(s, 2);
  radio.axes[1] = 0;
  radio.axes[0] = -1;
  s.pad = reader(radio, false).sticks;
  advance(s, 1.5);
  assert.ok(s.flight.z < -5 && s.flight.y > 3);
});

test("only a single standard gamepad or a previously configured radio connects automatically", () => {
  const pad = gamepad();
  const radio = { ...pad, mapping: "" as const, id: "USB Radio", buttons: [] };
  const profile = bindAxis(defaults(radio), "pitch", -3);
  const read = (key: string) => key === profileKey(radio) ? JSON.stringify(profile) : null;
  assert.equal(initialController([pad, radio], read), undefined);
  assert.equal(initialController([pad], read)?.key, profileKey(pad));
  assert.equal(initialController([radio], () => null), undefined);
  assert.deepEqual(initialController([radio], read)?.profile, profile);
});

test("a radio switch can operate Hold without interfering with the flight sticks", () => {
  const radio = { ...gamepad(), mapping: "" as const, axes: [0, 0, 0, 0, 1], buttons: [] };
  const profile = defaults(radio);
  const start = [...radio.axes];
  radio.axes[0] = 1;
  assert.equal(detectTrigger(profile, start, [], radio), null);
  radio.axes[4] = -1;
  assert.equal(detectTrigger(profile, start, [], radio), "axis:-5");
  const mapped = bindButton(profile, "hold", "axis:-5");
  const read = createReader(mapped);
  radio.axes[0] = 0;
  assert.deepEqual(read(radio, false).pressed, []);
  radio.axes[4] = 1;
  read(radio, false);
  radio.axes[4] = -1;
  assert.deepEqual(read(radio, false).pressed, ["hold"]);
  assert.deepEqual(read(radio, false).pressed, []);
  assert.equal(bindAxis(mapped, "yaw", 5).buttons.hold, -1);
});

test("the standard B button brakes once per press and can be reassigned", () => {
  const pad = gamepad();
  const profile = defaults(pad);
  const read = createReader(profile);
  read(pad, false);
  pad.axes[3] = -1;
  pad.buttons[1].pressed = true;
  assert.deepEqual(read(pad, false).pressed, ["hold"]);
  assert.deepEqual(read(pad, false).pressed, []);
  assert.equal(bindButton(profile, "camera", 1).buttons.hold, -1);
  assert.equal(defaults(pad, true).buttons.hold, -1);
});

test("held buttons, remapping and paused input do not cause accidental takeoffs", () => {
  const pad = gamepad();
  const profile = bindButton(defaults(pad), "flight", 3);
  assert.equal(profile.buttons.camera, -1);
  const read = createReader(profile);
  pad.buttons[3].pressed = true;
  pad.axes[1] = -1;
  assert.deepEqual(read(pad, false), { ready: false, pressed: [], sticks: centered() });
  pad.axes[1] = 0;
  assert.deepEqual(read(pad, false).pressed, []);
  pad.buttons[3].pressed = false;
  read(pad, false);
  pad.buttons[3].pressed = true;
  assert.deepEqual(read(pad, false).pressed, ["flight"]);
  assert.deepEqual(read(pad, false).pressed, []);
  pad.axes[1] = -1;
  pad.buttons[9].pressed = true;
  assert.deepEqual(read(pad, true).pressed, ["pause"]);
  assert.deepEqual(read(pad, false).sticks, centered());
  pad.axes[1] = 0;
  assert.equal(read(pad, false).ready, true);
});

test("a radio can launch by throttle, return to hover, then land", () => {
  const pad = { ...gamepad(), mapping: "" as const, buttons: [] };
  const read = createReader(defaults(pad));
  const s = newSession();
  s.hit = () => false;
  function throttle(n: number, seconds: number) {
    pad.axes[2] = n;
    s.pad = read(pad, false).sticks;
    advance(s, seconds);
  }
  throttle(0, 0.1);
  throttle(0.2, 0.5);
  assert.equal(s.flight.mode, "parked");
  throttle(0.8, 2);
  assert.equal(s.flight.mode, "flying");
  throttle(0, 2);
  assert.ok(s.flight.y > 4 && Math.abs(s.flight.vy) < 0.01);
  throttle(-1, 5);
  assert.equal(s.flight.mode, "parked");
});

test("only intentional stick movement takes over from the autopilot", () => {
  const s = newSession();
  s.hit = () => false;
  launch(s.flight);
  startCourse(s.nav, "auto");
  const pad = gamepad();
  pad.axes[2] = 0.04;
  s.pad = readSticks(pad, defaults(pad));
  advance(s, 1);
  assert.equal(s.nav.pilot, "auto");
  pad.axes[2] = 0.7;
  s.pad = readSticks(pad, defaults(pad));
  advance(s, 0.1);
  assert.equal(s.nav.pilot, "manual");
  clearInput(s);
  assert.deepEqual(s.pad, centered());
});
