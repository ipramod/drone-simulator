import { mkdirSync, writeFileSync } from "node:fs";

// Offline synthesis keeps the music and impacts reproducible without sample packs.
const folder = new URL("../public/audio/", import.meta.url);
mkdirSync(folder, { recursive: true });

const { cos, exp, sin, PI } = Math;
const tau = PI * 2;
const beat = 0.8;
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

class Track {
  rate: number;
  samples: Float64Array;
  private seed = 20261217;

  constructor(seconds: number, rate = 24000) {
    this.rate = rate;
    this.samples = new Float64Array(Math.round(seconds * rate));
  }

  noise() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  // Wrap note tails into the start of the loop to keep the transition seamless.
  add(start: number, duration: number, voice: (time: number, progress: number) => number) {
    const offset = Math.round(this.rate * start);
    const length = this.rate * duration;
    for (let i = 0; i < length; i++) {
      this.samples[(offset + i) % this.samples.length] += voice(i / this.rate, i / length);
    }
  }

  save(name: string) {
    const { rate, samples } = this;
    const data = Buffer.alloc(44 + samples.length * 2);
    data.write("RIFF", 0);
    data.writeUInt32LE(data.length - 8, 4);
    data.write("WAVEfmt ", 8);
    data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20); // PCM
    data.writeUInt16LE(1, 22); // Mono
    data.writeUInt32LE(rate, 24);
    data.writeUInt32LE(rate * 2, 28);
    data.writeUInt16LE(2, 32);
    data.writeUInt16LE(16, 34);
    data.write("data", 36);
    data.writeUInt32LE(data.length - 44, 40);
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    samples.forEach((value, i) => data.writeInt16LE(Math.round((value / peak) * 28500), 44 + 2 * i));
    writeFileSync(new URL(name + ".wav", folder), data);
    console.log(`${name}.wav · ${samples.length / rate} s`);
  }
}

function hangar() {
  const track = new Track(32 * beat, 16000);
  const chords = [
    [38, 54, 57, 61, 64], [35, 50, 54, 57, 61], [31, 50, 54, 57, 59], [33, 52, 55, 59, 62],
    [38, 54, 57, 61, 64], [35, 50, 54, 57, 61], [31, 50, 54, 57, 62], [33, 52, 57, 59, 61],
  ];
  chords.forEach((chord, bar) => {
    chord.forEach((note, i) => {
      const volume = i === 0 ? 0.41 : 0.118;
      const frequency = hz(note);
      track.add(bar * 4 * beat + i * 0.045, 5.45, (t, x) => {
        const a = tau * frequency * t;
        const pad = 0.68 * sin(a + 0.2 * sin(3 * t)) + 0.38 * sin(a * 1.0042);
        const shimmer = 0.16 * sin(a * 2.002) + 0.066 * sin(a * 3 + 0.14 * sin(5 * t));
        return volume * sin(PI * x) ** 1.8 * (pad + shimmer);
      });
    });
  });

  const melody = [
    [0, 69], [1.5, 73], [2.5, 76], [4, 78], [5.5, 73], [7, 69],
    [8, 71], [9, 69], [10.5, 66], [12, 64], [14, 69], [15.5, 71],
    [16, 73], [18, 76], [18.5, 81], [20, 78], [21.5, 76], [22, 73],
    [24, 71], [25.5, 74], [26, 69], [28, 64], [29.5, 69], [30.5, 73],
  ];
  melody.forEach(([at, note], index) => {
    const frequency = hz(note);
    track.add(at * beat, 4.4, (t, x) => {
      const a = tau * frequency * t;
      const envelope = (1 - exp(-t * 60)) * exp(-t * 1.62) * (1 - x);
      const tone = sin(a + 0.08 * sin(5 * t)) + 0.23 * sin(a * 2.002) * exp(-t * 2);
      const attack = 0.125 * sin(a * 3.01) * exp(-t * 4) + 0.07 * sin(a * 5.04) * exp(-t * 11);
      return (0.19 + 0.058 * cos(index * 1.9)) * envelope * (tone + attack);
    });
  });

  const dry = track.samples.slice();
  const echoes = [
    [0.057, 0.09], [0.133, 0.063], [0.209, 0.06], [0.4, 0.13],
    [0.6, 0.185], [1.2, 0.074], [1.8, 0.037], [2.4, 0.015],
  ];
  for (const [delay, level] of echoes) {
    const offset = Math.round(delay * track.rate);
    for (let i = 0; i < dry.length; i++) track.samples[(i + offset) % dry.length] += level * dry[i];
  }
  track.save("hangar-music");
}

function crash() {
  const track = new Track(1.06);
  const impacts = [[0, 1], [0.078, 0.48], [0.21, 0.28], [0.36, 0.14], [0.49, 0.077], [0.59, 0.038]];
  for (const [start, volume] of impacts) {
    let low = 0;
    let mid = 0;
    track.add(start, 0.46, (t, x) => {
      const noise = track.noise();
      low += 0.071 * (noise - low);
      mid += 0.4 * (noise - mid);
      const thud = 0.76 * sin(tau * (67 * t + 4.6 * (1 - exp(-t * 46)))) * exp(-t * 18);
      const body = 0.35 * sin(tau * 164 * t) * exp(-t * 34) + 1.95 * low * exp(-t * 12);
      const crack = 0.93 * (mid - low) * exp(-t * 34) + 0.7 * (noise - mid) * exp(-t * 74);
      return volume * (1 - exp(-t * 1300)) * (1 - x) * (thud + body + crack);
    });
  }
  for (let i = 0; i < 22; i++) {
    const start = 0.015 + (0.5 + 0.5 * track.noise()) ** 2 * 0.64;
    const frequency = 300 + 800 * (1 + track.noise());
    track.add(start, 0.18, (t, x) =>
      0.1 * (1 - x) * exp(-t * 65 - start * 4) * (sin(tau * frequency * t) + track.noise()),
    );
  }
  track.save("crash");
}

function rotorBreak() {
  const track = new Track(0.79);
  const fragments = [
    [0, 1, 2180], [0.021, 0.77, 1630], [0.053, 0.64, 1210], [0.098, 0.49, 1460],
    [0.165, 0.31, 2090], [0.275, 0.23, 2420], [0.37, 0.19, 1625], [0.457, 0.13, 1900],
    [0.52, 0.079, 2250], [0.568, 0.04, 2780],
  ];
  for (const [start, volume, frequency] of fragments) {
    let previous = 0;
    track.add(start, 0.19, (t, x) => {
      const a = tau * frequency * t;
      const noise = track.noise();
      const snap = (noise - previous) * 0.38 * exp(-t * 165);
      previous = noise;
      const click = exp(-t * 110) * (sin(0.47 * a) * 0.57 + sin(a) * 0.4);
      const ring = 0.24 * sin(a * 1.742) * exp(-t * 32) + 0.12 * sin(a * 2.23) * exp(-t * 50);
      return volume * (1 - x) * (1 - exp(-4200 * t)) * (snap + click + ring);
    });
  }
  track.save("rotor-break");
}

crash();
rotorBreak();
hangar();
