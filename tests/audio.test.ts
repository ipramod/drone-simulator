import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { defaults, flightMix, readSettings } from "../src/audio/mix.ts";
import { newFlight, telemetry } from "../src/sim/flight.ts";

const hover = { ...telemetry(newFlight()), mode: "flying" as const };

test("motors respond to lift and wind builds with speed", () => {
  const level = flightMix(hover, 11);
  const climbing = flightMix({ ...hover, speed: 3, vertical: 3 }, 11);
  const descending = flightMix({ ...hover, speed: 3, vertical: -3 }, 11);
  const fast = flightMix({ ...hover, speed: 11 }, 11);

  assert.ok(level.rotor > 0);
  assert.equal(level.wind, 0);
  assert.ok(climbing.frequency > level.frequency);
  assert.ok(descending.frequency < level.frequency);
  assert.ok(fast.wind > climbing.wind);
});

test("battery alerts start at 15% and all continuous sounds stop when the motors cut", () => {
  assert.equal(flightMix({ ...hover, battery: 16 }, 11).lowBattery, false);
  assert.equal(flightMix({ ...hover, battery: 15 }, 11).lowBattery, true);
  for (const mode of ["parked", "crashed", "landing"] as const) {
    const battery = mode === "landing" ? 0 : 10;
    const mix = flightMix({ ...hover, speed: 6, mode, battery }, 11);
    assert.equal(mix.rotor, 0);
    assert.equal(mix.wind, 0);
    assert.equal(mix.lowBattery, false);
  }
});

test("muting preserves both levels and invalid preferences use safe defaults", () => {
  const saved = { effects: 0, music: 93, muted: true };
  assert.deepEqual(readSettings(JSON.stringify(saved)), saved);
  assert.deepEqual(readSettings(null), defaults);
  assert.deepEqual(readSettings("{"), defaults);
  assert.deepEqual(readSettings('{"effects":101,"music":-2,"muted":"true"}'), defaults);
});

test("the original sound clips have complete, non-silent PCM data", () => {
  for (const file of ["crash", "rotor-break", "hangar-music"]) {
    const url = new URL(`../public/audio/${file}.wav`, import.meta.url);
    const wav = readFileSync(url);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    assert.equal(wav.readUInt32LE(4), wav.length - 8);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.ok(wav.subarray(44).some((byte) => byte !== 0));
  }
});
