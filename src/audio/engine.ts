import type { Readings } from "../sim/flight.ts";
import { flightMix, type SoundSettings } from "./mix.ts";

export type Scene = "hangar" | "flight" | "quiet";

async function clip(context: AudioContext, name: string) {
  const response = await fetch(`/audio/${name}.wav`);
  if (!response.ok) throw new Error(`Could not load ${name}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

export class SimulatorAudio {
  readonly context = new AudioContext();
  private effects = this.gain(this.context.destination);
  private music = this.gain(this.context.destination);
  private rotor = this.gain(this.effects);
  private wind = this.gain(this.effects);
  private motors: OscillatorNode[] = [];
  private impact?: AudioBuffer;
  private debris?: AudioBuffer;
  private playing = new Set<AudioScheduledSourceNode>();
  private crashed = false;
  private nextAlert = 0;

  constructor() {
    const ctx = this.context;
    // Each motor has a slightly different speed. The second harmonic is
    // strongest because two blades pass the listener per revolution.
    const wave = ctx.createPeriodicWave(
      new Float32Array(9),
      new Float32Array([0, 0.32, 1, 0.18, 0.4, 0.09, 0.23, 0.04, 0.12]),
    );
    for (const detune of [-33, -8, 13, 29]) {
      const motor = ctx.createOscillator();
      motor.setPeriodicWave(wave);
      motor.detune.value = detune;
      motor.frequency.value = 30;
      motor.connect(this.rotor);
      motor.start();
      this.motors.push(motor);
    }

    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const air = ctx.createBiquadFilter();
    air.type = "lowpass";
    air.frequency.value = 1250;
    air.connect(this.wind);
    const blades = ctx.createBiquadFilter();
    blades.type = "bandpass";
    blades.frequency.value = 1650;
    blades.Q.value = 0.6;
    blades.connect(this.rotor);
    const source = this.loop(noise, air);
    source.connect(blades);

    // Load independently so one missing clip cannot silence the live sounds.
    clip(ctx, "crash").then((data) => (this.impact = data)).catch(console.warn);
    clip(ctx, "rotor-break").then((data) => (this.debris = data)).catch(console.warn);
    clip(ctx, "hangar-music").then((data) => {
      if (ctx.state !== "closed") this.loop(data, this.music);
    }).catch(console.warn);
  }

  private gain(output: AudioNode, level = 0) {
    const node = this.context.createGain();
    node.gain.value = level;
    node.connect(output);
    return node;
  }

  private loop(buffer: AudioBuffer, output: AudioNode) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(output);
    source.start();
    return source;
  }

  private play(source: AudioScheduledSourceNode, time: number) {
    this.playing.add(source);
    source.onended = () => this.playing.delete(source);
    source.start(time);
  }

  private hit(speed: number) {
    const level = Math.min(1, 0.55 + speed / 22);
    const strike = (buffer: AudioBuffer | undefined, volume: number, delay: number) => {
      if (!buffer) return;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gain(this.effects, level * volume));
      this.play(source, this.context.currentTime + delay);
    };
    strike(this.impact, 0.9, 0);
    strike(this.debris, 0.54, 0.045);
  }

  private alert() {
    const now = this.context.currentTime;
    for (const offset of [0, 0.18]) {
      const tone = this.context.createOscillator();
      const envelope = this.gain(this.effects);
      const start = now + offset;
      tone.frequency.value = 880;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(0.12, start + 0.01);
      envelope.gain.linearRampToValueAtTime(0, start + 0.11);
      tone.connect(envelope);
      this.play(tone, start);
      tone.stop(start + 0.12);
    }
  }

  update(scene: Scene, flight: Readings, topSpeed: number, volume: SoundSettings) {
    const now = this.context.currentTime;
    const audible = !volume.muted && !document.hidden;
    const active = audible && scene === "flight" && volume.effects > 0;
    const music = audible && scene === "hangar" ? volume.music / 100 : 0;
    const mix = flightMix(flight, topSpeed);
    const crashed = flight.mode === "crashed";
    const ramp = (param: AudioParam, value: number, seconds: number) =>
      param.setTargetAtTime(value, now, seconds);

    ramp(this.music.gain, music, audible ? 0.16 : 0.012);
    ramp(this.effects.gain, active ? volume.effects / 100 : 0, 0.012);
    ramp(this.wind.gain, active ? mix.wind : 0, crashed ? 0.01 : 0.18);
    ramp(this.rotor.gain, active ? mix.rotor : 0, crashed ? 0.006 : 0.1);
    for (const motor of this.motors) {
      ramp(motor.frequency, mix.frequency, flight.mode === "launching" ? 0.23 : 0.11);
    }

    if (!active || flight.mode === "parked" || (this.crashed && !crashed)) {
      for (const source of this.playing) source.stop();
      this.playing.clear();
    }
    if (active && crashed && !this.crashed) this.hit(flight.impactSpeed);
    this.crashed = crashed;

    if (!mix.lowBattery) this.nextAlert = 0;
    else if (active && now >= this.nextAlert) {
      this.alert();
      this.nextAlert = now + 8;
    }
  }
}
