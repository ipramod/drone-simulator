import { type Session } from "../sim/flight";
import { type Pilot } from "../sim/navigation";
import { predict } from "../sim/regression";
import battery from "../sim/battery.json";
import { Icon } from "./Icon";

type Props = { session: Session; course: (pilot: Pilot) => void; goHome: () => void };

export function FlightPanel({ session, course, goHome }: Props) {
  const { flight: f, nav } = session;
  const used = predict(battery.model, Math.hypot(f.vx, f.vz), f.vy);
  const canReturn = f.battery > 0 && (f.mode !== "parked" || Math.hypot(f.x, f.z) > 1);
  return (
    <div className="flight-panel">
      <p>
        Fly within 3 m of the yellow flag and land back on the pad. Starting a new run resets your flight.
      </p>
      <div className="options">
        <button className="action" onClick={() => course("auto")}>
          <Icon name="pilot" size={17} />
          Autopilot
        </button>
        <button className="manual" onClick={() => course("manual")}>
          Fly manually
        </button>
      </div>
      {canReturn && (
        <button className="home" onClick={goHome}>
          Return home and land
        </button>
      )}
      {(nav.results.manual || nav.results.auto) && (
        <>
          <h3>Last completed runs</h3>
          <table>
            <thead>
              <tr>
                <th>Mode</th>
                <th>Time</th>
                <th>Distance</th>
                <th>Battery</th>
              </tr>
            </thead>
            <tbody>
              {(["manual", "auto"] as const).map((id) => {
                const r = nav.results[id];
                if (!r) return null;
                return (
                  <tr key={id}>
                    <td>{id === "auto" ? "Autopilot" : "Manual"}</td>
                    <td>{r.time.toFixed(1)} s</td>
                    <td>{r.distance.toFixed(1)} m</td>
                    <td>{r.used.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      <h3>Battery forecast</h3>
      <p>
        Estimated use over the next 10 seconds{" "}
        {f.mode === "parked" ? "in a hover" : "at this speed and climb rate"} · <b>{used.toFixed(2)}%</b>
      </p>
    </div>
  );
}
