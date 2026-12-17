import { useEffect, useRef, useState } from "react";
import { fleet, times, weather, type Aircraft, type Time, type Weather } from "../sim/aircraft";
import { locations, type LocationId } from "../sim/locations";
import { controlModes, type ControlMode } from "../sim/flight";
import { preview } from "../view/preview";
import type { Controller } from "./useController";
import { Icon } from "./Icon";
import { StickBasics } from "./Sticks";

export type ModeChoice = "Free flight" | "Checkpoint" | "Autopilot";
export type Setup = {
  location: LocationId;
  craft: Aircraft;
  time: Time;
  weather: Weather;
  mode: ModeChoice;
  controlMode: ControlMode;
};
export const defaultSetup: Setup = {
  location: "metro",
  craft: fleet[0],
  time: "Midday",
  weather: "Clear",
  mode: "Free flight",
  controlMode: "Position Hold",
};

export function ControlModeSelect({ setup, change }: { setup: Setup; change: (setup: Setup) => void }) {
  return (
    <label className="control-mode">
      <span>Control mode</span>
      <select
        value={setup.controlMode}
        onChange={(e) => change({ ...setup, controlMode: e.target.value as ControlMode })}
      >
        {controlModes.map((mode) => <option key={mode}>{mode}</option>)}
      </select>
    </label>
  );
}

function Model({ craft, small = false }: { craft: Aircraft; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<{ id: number; x: number } | null>(null);
  const [angle, setAngle] = useState(0.61);
  const render = useRef<ReturnType<typeof preview> | null>(null);
  useEffect(() => {
    render.current = preview(craft);
    return () => {
      render.current = null;
    };
  }, [craft]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => render.current?.(ref.current!, angle, small ? 0.37 : 0.255));
    return () => cancelAnimationFrame(raf);
  }, [craft, angle, small]);
  return (
    <canvas
      ref={ref}
      width={small ? 360 : 1440}
      height={small ? 180 : 720}
      aria-hidden={small}
      aria-label={small ? undefined : "Rotate " + craft.name}
      tabIndex={small ? undefined : 0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          setAngle((a) => a + (e.key === "ArrowLeft" ? -0.2 : 0.2));
        }
      }}
      onPointerDown={(e) => {
        if (small) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointer.current = { id: e.pointerId, x: e.clientX };
      }}
      onPointerMove={(e) => {
        if (pointer.current?.id !== e.pointerId) return;
        const delta = (e.clientX - pointer.current.x) * 0.011;
        pointer.current.x = e.clientX;
        setAngle((a) => a - delta);
      }}
      onLostPointerCapture={() => {
        pointer.current = null;
      }}
    />
  );
}

function LocationArt({ id }: { id: LocationId }) {
  return (
    <svg viewBox="0 0 100 52" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={id}>
      {id === "indoor" ? (
        <>
          <path fill="#bb895e" d="M0 0h100v52H0z" />
          <path fill="#5d5248" d="M0 0h100v36H0z" />
          <path fill="#9acbe1" stroke="#efd6a4" strokeWidth="2" d="M29 5h42v24H29zM50 5v24M29 17h42" />
          <path fill="#23848c" d="M23 25h54v17H23z" />
          <path fill="#13505e" d="M19 30h8v6h46v-6h8v14H19z" />
          <path fill="#ebbd76" d="M7 22l3-12h10l3 12h-7v15h-2V22Z" />
        </>
      ) : (
        <>
          <circle cx="72" cy="14" r="9" fill="#ffe5a0" />
          <path fill="#304663" opacity=".42" d="M0 41V26h9v6h5V20h8v11h39v-5h15v9h7V18h9v12h8v11Z" />
          {id === "alpine" && (
            <>
              <path fill="#6e8ba0" d="M0 39 24 10 38 26 55 5 88 41Z" />
              <path fill="#e9f5f7" d="m14 22 10-12 10 12-10-5-3 5-2-4Zm28 0L55 5l17 19-14-8-4 6-4-6Z" />
              <path fill="#305865" d="M0 27 48 41l52-17v21H0Z" />
            </>
          )}
          {id === "metro" && (
            <>
              <path
                fill="#213652"
                d="M0 42V29h9v-9h11v10h8V11h4V6h10v14h16V8h4V3h8v27h7v-9h10v12h6v-7h7v16H58V24H42v18Z"
              />
              <path
                stroke="#ffc780"
                strokeWidth="2"
                strokeDasharray="4 3"
                d="M32 13h9m-9 5h9m-9 5h9m-9 5h9m20-15h9m-9 5h9m-9 5h9m-9 5h9"
              />
            </>
          )}
          <path fill="#23607a" d="M0 42h100v10H0Z" />
          <path stroke="#fff" opacity=".4" d="M8 45h32m22 4h23m-40-3h26" />
        </>
      )}
    </svg>
  );
}

function SceneIcon({ time }: { time: Time }) {
  return (
    <span className={"time-sky " + time}>
      <i />
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 25 17 8 23 13 32 6 54 22 78 0 100 22V36H0Z" fill="#435875" opacity=".65" />
        <path d="M0 18 21 27 40 15 68 30 88 17 100 22V36H0Z" fill="#1c3146" />
      </svg>
    </span>
  );
}

export function Conditions({ setup, change }: { setup: Setup; change: (next: Setup) => void }) {
  return (
    <>
      <h3 className="section-label">Time of day</h3>
      <div className="choices times">
        {times.map((time) => (
          <button key={time} aria-pressed={setup.time === time} onClick={() => change({ ...setup, time })}>
            <SceneIcon time={time} />
            {time}
          </button>
        ))}
      </div>
      {setup.location !== "indoor" && (
        <>
          <h3 className="section-label">Weather</h3>
          <div className="choices weather">
            {weather.map((w, i) => (
              <button
                key={w}
                aria-pressed={setup.weather === w}
                onClick={() => change({ ...setup, weather: w })}
              >
                <Icon name={i === 0 ? "sun" : i === 1 ? "haze" : "fog"} size={17} />
                {w}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

type Props = {
  setup: Setup;
  change: (next: Setup) => void;
  controller: Controller;
  open: (name: "controls" | "controller" | "sound") => void;
  muted: boolean;
  start: () => void;
  fullscreen: () => void;
  full: boolean;
};

export function Hangar({ setup, change, controller, open, start, fullscreen, full, muted }: Props) {
  const { craft, mode } = setup;
  const { active, devices, issue } = controller;
  const device = active ?? devices[0];
  return (
    <div className="hangar">
      <header className="hangar-header">
        <h1>
          <Icon name="drone" size={28} />
          Drone Simulator
        </h1>
        <button onClick={() => open("sound")} aria-label="Sound settings" title="Sound settings">
          <Icon name={muted ? "muted" : "sound"} />
        </button>
        <button onClick={() => open("controls")} aria-label="Controls">
          <Icon name="keys" />
          <span>Controls</span>
        </button>
        <button aria-label="Toggle fullscreen" onClick={fullscreen}>
          <Icon name={full ? "shrink" : "full"} size={17} />
        </button>
      </header>
      <aside>
        <div className="setup-scroll">
          <h2>Flight setup</h2>
          <h3 className="section-label">
            Environment <span>{locations[setup.location].size}</span>
          </h3>
          <div className="choices places">
            {(Object.keys(locations) as LocationId[]).map((id) => (
              <button
                key={id}
                aria-pressed={setup.location === id}
                onClick={() => change({ ...setup, location: id })}
              >
                <LocationArt id={id} />
                {locations[id].name}
              </button>
            ))}
          </div>
          <div className="mission">
            <label>
              <span>Flight mode</span>
              <select
                value={mode}
                aria-label="Flight mode"
                onChange={(e) => change({ ...setup, mode: e.target.value as ModeChoice })}
              >
                <option>Free flight</option>
                <option>Checkpoint</option>
                <option>Autopilot</option>
              </select>
            </label>
            <ControlModeSelect setup={setup} change={change} />
            <p>
              {mode === "Free flight"
                ? locations[setup.location].description
                : mode === "Checkpoint"
                  ? "Fly to the yellow flag, then return and land on the helipad."
                  : "Move a stick or use the flight keys to take over."}
            </p>
          </div>
          <h3 className="section-label">Flight controls</h3>
          <button
            className={"device-card" + (active ? " linked" : "")}
            onClick={() => open("controller")}
            aria-label={active ? "Edit controller" : "Set up controller"}
          >
            <Icon name="gamepad" size={24} />
            <span role="status">
              <b>
                {active
                  ? "Controller active"
                  : device
                    ? "Set up controller"
                    : issue
                      ? "Controller unavailable"
                      : "Connect controller"}
              </b>
              <small>
                {device ? device.name : issue ? "Use keyboard or touch" : "USB drone remote or gamepad"}
              </small>
            </span>
            <strong>{active ? "Edit" : "Set up"}</strong>
          </button>
          <StickBasics />
          <Conditions setup={setup} change={change} />
        </div>
        <div className="launch">
          <button className="action" onClick={start}>
            <Icon name="takeoff" />
            Start flying
          </button>
        </div>
      </aside>
      <section className="showroom">
        <div
          className={"stage " + setup.time + " " + (setup.location === "indoor" ? "Clear" : setup.weather)}
        >
          <div className="hangar-bg" />
          <div className="worktop" />
          <div className="model">
            <div className="plinth">
              <i />
            </div>
            <Model craft={craft} />
          </div>
          <span className="stage-tag">
            <Icon name="rotate" size={15} />
            Drag to rotate
          </span>
          <div className="specs">
            <h2>{craft.name}</h2>
            <div>
              <span>
                Top speed
                <b>
                  {craft.speed} <small>m/s</small>
                </b>
              </span>
              <span>
                Turn rate
                <b>
                  {Math.round((craft.turn * 180) / Math.PI)} <small>°/s</small>
                </b>
              </span>
              <span>
                Climb rate
                <b>
                  {craft.climb} <small>m/s</small>
                </b>
              </span>
            </div>
          </div>
        </div>
        <div className="fleet">
          <h3>Choose your drone</h3>
          <div className="choices">
            {fleet.map((item) => (
              <button
                key={item.id}
                aria-pressed={craft.id === item.id}
                onClick={() => change({ ...setup, craft: item })}
              >
                {item.id === craft.id && <Icon name="check" size={15} />}
                <Model craft={item} small />
                <b>{item.name}</b>
                <small>{item.role}</small>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
