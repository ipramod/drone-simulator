import { writeFileSync } from "node:fs";
import { newFlight, step } from "../src/sim/flight.ts";
import { random } from "../src/sim/terrain.ts";
import { predict, type Model } from "../src/sim/regression.ts";

const rand = random(517);
const model: Model = {
  hidden: Array.from({ length: 12 }, () => [rand() - 0.5, rand() * 2 - 1, rand() * 0.45]),
  output: Array.from({ length: 12 }, () => rand() - 0.5),
  bias: 2,
};

// Each example is a new 10-second simulated flight. Labels come only from
// the before/after battery readings. The test flights use a separate seed.
function flights(count: number, seed: number) {
  const sample = random(seed);
  const choices = ["KeyW", "KeyD", "KeyS", "KeyA", "Space", "ShiftLeft"];
  return Array.from({ length: count }, () => {
    const f = newFlight();
    f.mode = "flying";
    f.y = 34;
    const rates = choices.map(() => sample() ** 2);
    let speed = 0,
      climb = 0;
    for (let i = 0; i < 20; i++) {
      const keys = new Set(choices.filter((_, j) => sample() < rates[j]));
      for (let t = 0; t < 45; t++) {
        step(f, keys, () => false, 1 / 90);
        speed += Math.hypot(f.vx, f.vz);
        climb += f.vy;
      }
    }
    return { speed: speed / 900, climb: climb / 900, used: 100 - f.battery };
  });
}
const train = flights(1200, 3201);
const test = flights(300, 9867);
for (let epoch = 0; epoch < 140; epoch++) {
  const rate = 0.018 / (1 + epoch * 0.04);
  for (const { speed, climb, used } of train) {
    const delta = (predict(model, speed, climb) - used) * rate;
    model.bias -= delta;
    for (let k = 0; k < model.hidden.length; k++) {
      const row = model.hidden[k];
      const activation = (row[0] * speed) / 11 + (row[1] * climb) / 4.5 + row[2];
      if (activation <= 0) continue;
      const grad = delta * model.output[k];
      model.output[k] -= delta * activation;
      row[0] -= (grad * speed) / 11;
      row[1] -= (grad * climb) / 4.5;
      row[2] -= grad;
    }
  }
}
const mean = train.reduce((a, r) => a + r.used, 0) / train.length;
const mae = (fn: (speed: number, climb: number) => number) =>
  test.reduce((sum, row) => sum + Math.abs(fn(row.speed, row.climb) - row.used), 0) / test.length;
const results = {
  train: train.length,
  test: test.length,
  mae: mae((s, c) => predict(model, s, c)),
  baseline: mae(() => mean),
};
console.log(results);
writeFileSync(
  new URL("../src/sim/battery.json", import.meta.url),
  JSON.stringify({ model, results }, null, 2) + "\n",
);
