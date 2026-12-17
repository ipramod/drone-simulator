import { useEffect, useState } from "react";
import { SimulatorAudio, type Scene } from "../audio/engine";
import { defaults, readSettings, type SoundSettings } from "../audio/mix";
import type { Readings } from "../sim/flight";

const storageKey = "drone-simulator.sound";

export function useSound(scene: Scene, stats: Readings, topSpeed: number) {
  const [settings, setSettings] = useState(defaults);
  const [engine, setEngine] = useState<SimulatorAudio | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    try {
      setSettings(readSettings(localStorage.getItem(storageKey)));
    } catch {
      // Private browsing can disable storage.
    }

    let audio: SimulatorAudio | undefined;
    // Browsers require a user gesture before audio can start.
    function enable() {
      try {
        if (!audio) {
          audio = new SimulatorAudio();
          setEngine(audio);
        }
        if (audio.context.state !== "running") {
          void audio.context.resume().then(() => setUnavailable(false), () => setUnavailable(true));
        }
      } catch {
        setUnavailable(true);
      }
    }

    window.addEventListener("click", enable, true);
    window.addEventListener("keydown", enable, true);
    return () => {
      window.removeEventListener("click", enable, true);
      window.removeEventListener("keydown", enable, true);
      if (audio) void audio.context.close();
    };
  }, []);

  useEffect(() => {
    if (!engine) return;
    const sync = () => engine.update(scene, stats, topSpeed, settings);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [engine, scene, stats, topSpeed, settings]);

  function change(next: SoundSettings) {
    setSettings(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep changes for this session when storage is blocked.
    }
  }

  return { settings, change, unavailable };
}

export function SoundPanel({ settings, change, unavailable }: ReturnType<typeof useSound>) {
  if (unavailable) return <p role="status">Audio is unavailable in this browser.</p>;
  return (
    <>
      <label className="sticks-toggle">
        <input
          type="checkbox"
          checked={settings.muted}
          onChange={(e) => change({ ...settings, muted: e.currentTarget.checked })}
        />
        Mute all sounds
      </label>
      {(["effects", "music"] as const).map((key) => (
        <label className="sound-level" key={key}>
          {key === "music" ? "Hangar music" : "Flight sounds"}
          <span aria-hidden="true">{settings[key]}%</span>
          <input
            type="range"
            min="0"
            max="100"
            value={settings[key]}
            aria-valuetext={settings[key] + "%"}
            onChange={(e) => change({ ...settings, [key]: e.currentTarget.valueAsNumber })}
          />
        </label>
      ))}
    </>
  );
}
