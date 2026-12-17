import dynamic from "next/dynamic";
import { cameras, type Camera } from "../sim/aircraft";
import { locations } from "../sim/locations";
import { target } from "../sim/navigation";
import type { Readings, Session } from "../sim/flight";
import type { Controller } from "./useController";
import { Icon } from "./Icon";
import { FlightSticks } from "./Sticks";

export const MapView = dynamic(() => import("./Map").then((mod) => mod.MapView), { ssr: false });

const two = (n: number) => String(n).padStart(2, "0");

export function flightTime(seconds: number) {
  return two(Math.floor(seconds / 60)) + ":" + two(seconds % 60);
}

function Instruments({ stats }: { stats: Readings }) {
  const rows = [
    ["Altitude", stats.y.toFixed(1), "m"],
    ["Speed", stats.speed.toFixed(1), "m/s"],
    ["Vertical", Math.abs(stats.vertical) < 0.05 ? "0.0" : stats.vertical.toFixed(1), "m/s"],
    ["Heading", String(stats.heading).padStart(3, "0"), "°"],
    ["Home", Math.hypot(stats.x, stats.z).toFixed(1), "m"],
    ["Distance", stats.distance.toFixed(1), "m"],
    ["Time", flightTime(stats.elapsed), ""],
  ];
  return (
    <div className="telemetry glass" aria-label="Telemetry">
      {rows.map(([label, value, unit]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{value}</b>
          <small>{unit}</small>
        </div>
      ))}
    </div>
  );
}

type Props = {
  session: Session;
  stats: Readings;
  controller: Controller;
  camera: Camera;
  chooseCamera: (camera: Camera) => void;
  show: (panel: "pause" | "map" | "controller" | "controls" | "pilot" | "conditions" | "sound") => void;
  muted: boolean;
  full: boolean;
  fullscreen: () => void;
  guide: boolean;
  sticks: boolean;
  message: string;
  reset: () => void;
  hold: () => void;
  goHome: () => void;
  takeoff: () => void;
};

function flightStatus(stats: Readings, paused: boolean, assisted: boolean) {
  if (paused) return "Paused";
  if (!stats.battery) return "Battery empty";
  if (stats.mode === "parked") return stats.elapsed ? "Landed" : "Ready to fly";
  if (stats.mode === "landing") return "Landing";
  if (assisted) return "Autopilot";
  if (stats.holding) return stats.hovering ? "Hold active" : "Braking";
  if (stats.hovering) return "Auto hover";
  return stats.mode === "launching" ? "Taking off" : "In flight";
}

function flightAction(stats: Readings, assisted: boolean) {
  if (assisted && stats.battery) return ["Take control", "pilot"] as const;
  if (stats.mode === "parked" && !stats.battery) return ["Reset flight", "reset"] as const;
  if (stats.mode === "parked") return ["Take off", "takeoff"] as const;
  if (stats.mode === "landing") return ["Cancel landing", "takeoff"] as const;
  return ["Land", "land"] as const;
}

export function FlightHud({
  session,
  stats,
  controller,
  camera,
  chooseCamera,
  show,
  muted,
  full,
  fullscreen,
  guide,
  sticks,
  message,
  reset,
  hold,
  goHome,
  takeoff,
}: Props) {
  const { nav, paused } = session;
  const destination = target(session.flight, nav);
  const assisted = nav.pilot === "auto";
  const parked = stats.mode === "parked";
  const empty = stats.battery === 0;
  if (stats.mode === "crashed") {
    return (
      <div className="crash-screen">
        <section className="crash-report glass" aria-label="Crash report">
          <div role="status">
            <strong>Drone crashed</strong>
              <span>
                Impact {stats.impactSpeed < 0.1 ? "below 0.1" : `at ${stats.impactSpeed.toFixed(1)}`} m/s · Motors off
              </span>
          </div>
          <button className="action" onClick={reset}>
            <Icon name="reset" size={17} />
            Reset flight <kbd>R</kbd>
          </button>
        </section>
      </div>
    );
  }
  const [label, actionIcon] = flightAction(stats, assisted);
  const status = flightStatus(stats, paused, assisted);
  const warning =
    (session.flight.waitingForCenter && !paused ? "Release keys and center both sticks" : "") ||
    (controller.waiting && !paused ? "Center both sticks to fly" : "") ||
    message ||
    stats.warning ||
    (parked && nav.report) ||
    (!empty && stats.battery <= 15 ? "Low battery" : "");
  return (
    <div className="hud">
      <header className="flight-header">
        <div className="flight-title">
          <small>{locations[stats.location].name}</small>
          <b>{nav.course ? "Checkpoint" : session.controlMode}</b>
        </div>
        <div className="cameras" aria-label="Camera angles">
          {cameras.map((name, i) => (
            <button key={name} onClick={() => chooseCamera(name)} aria-pressed={camera === name}>
              {name}
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
        <button aria-label="Sound settings" title="Sound settings" onClick={() => show("sound")}>
          <Icon name={muted ? "muted" : "sound"} />
        </button>
        <button aria-label="Conditions" title="Conditions" onClick={() => show("conditions")}>
          <Icon name={session.time === "Night" ? "moon" : "sun"} />
        </button>
        <button
          aria-label="Controller"
          title="Controller setup"
          className={controller.active ? "linked" : ""}
          onClick={() => show("controller")}
        >
          <Icon name="gamepad" />
        </button>
        <button aria-label="Controls" title="Controls" onClick={() => show("controls")}>
          <Icon name="keys" />
        </button>
        <button className="fullscreen" aria-label="Toggle fullscreen" onClick={fullscreen}>
          <Icon name={full ? "shrink" : "full"} />
        </button>
        <button aria-label="Pause" className="pause-button" onClick={() => show("pause")}>
          <Icon name="pause" size={15} />
          <span>Pause</span>
          <kbd>Esc</kbd>
        </button>
      </header>
      <div className="flight-status glass">
        <i className={empty ? "low" : ""} />
        <strong role="status" className={status === "Auto hover" || status === "Hold active" ? "hovering" : ""}>
          {status}
        </strong>
        <span>
          <i className={stats.battery <= 15 ? "battery low" : "battery"}>
            <b style={{ width: stats.battery + "%" }} />
          </i>
          {stats.battery}%
        </span>
      </div>
      {destination && (
        <div className="destination glass">
          <Icon name="pilot" size={17} />
          {destination.name} · {destination.distance.toFixed(0)} m
          {destination.distance > 1 && (
            <span>{String(Math.round(destination.heading) % 360).padStart(3, "0")}°</span>
          )}
        </div>
      )}
      <button type="button" className="minimap glass" onClick={() => show("map")} aria-label="Expand map">
        <MapView stats={stats} />
        <span className="north">N</span>
        <span className="expand">
          <Icon name="expand" size={16} />
        </span>
      </button>
      <div className="flight-tools">
        <button className="glass" aria-label="Reset flight" title="Reset flight (R)" onClick={reset}>
          <Icon name="reset" size={16} />
          <span>Reset</span>
        </button>
        <button
          className="glass"
          aria-label="Flight modes and autopilot"
          title="Flight modes and autopilot"
          onClick={() => show("pilot")}
        >
          <Icon name="pilot" size={16} />
          <span>Autopilot</span>
        </button>
        <button
          className="glass"
          disabled={empty}
          title="Return home (H)"
          aria-label="Return home"
          onClick={goHome}
        >
          <Icon name="pin" size={16} />
          <span>Home</span>
          <kbd>H</kbd>
        </button>
        <button
          className="glass hold-button"
          disabled={empty || parked || stats.mode === "launching"}
          title={stats.holding ? "Release hold (B)" : "Brake and hold (B)"}
          aria-label={stats.holding ? "Release hold" : "Brake and hold"}
          aria-pressed={stats.holding}
          onClick={hold}
        >
          <Icon name="hold" size={16} />
          <span>{stats.holding ? "Release" : "Brake"}</span>
          <kbd>B</kbd>
        </button>
      </div>
      <Instruments stats={stats} />
      <div className="dock">
        {warning && (
          <span role="status" className={warning === "Obstacle detected" || warning === "Room wall" ? "notice glass contact" : "notice glass"}>
            {warning}
          </span>
        )}
        <button
          className={parked ? "action" : "action flying glass"}
          onClick={takeoff}
          disabled={empty && !parked}
        >
          <Icon name={actionIcon} size={19} />
          {label}
          {parked && <kbd>{empty ? "R" : "Space"}</kbd>}
        </button>
      </div>
      {!session.paused && (guide || (sticks && !parked)) && (
        <FlightSticks
          session={session}
          touch={sticks && !parked}
          guide={guide}
          keyboard={!sticks && !controller.active}
        />
      )}
    </div>
  );
}
