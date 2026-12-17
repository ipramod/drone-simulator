import type { Readings } from "../sim/flight.ts";

export type SoundSettings = { effects: number; music: number; muted: boolean };
export const defaults: SoundSettings = { effects: 65, music: 25, muted: false };

export function readSettings(raw: string | null): SoundSettings {
  const level = (v: unknown, fallback: number) =>
    typeof v === "number" && v >= 0 && v <= 100 ? v : fallback;
  try {
    const data = JSON.parse(raw ?? "{}");
    return {
      effects: level(data.effects, defaults.effects),
      music: level(data.music, defaults.music),
      muted: data.muted === true,
    };
  } catch {
    return defaults;
  }
}

// Use the aircraft's motion so autopilot and every input device sound alike.
export function flightMix(flight: Readings, topSpeed: number) {
  const { mode, speed, vertical, battery } = flight;
  const running = mode !== "parked" && mode !== "crashed" && battery > 0;
  const airflow = Math.min(1, speed / 16);
  const load = Math.min(1, speed / topSpeed);
  const climb = Math.max(-1, Math.min(1, vertical / 5));
  const power = 1 + 0.24 * climb + 0.14 * load;
  return {
    frequency: running ? (132 - topSpeed * 2) * power : 30,
    rotor: running ? 0.135 * power : 0,
    wind: running ? 0.43 * airflow ** 1.5 : 0,
    lowBattery: running && battery <= 15,
  };
}
