"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { clearInput, flightCodes, launch, newFlight, newSession, telemetry, toggleHold } from "../sim/flight";
import { release, returnHome, startCourse, type Pilot } from "../sim/navigation";
import { locations } from "../sim/locations";
import { cameras, type Camera } from "../sim/aircraft";
import { Icon } from "./Icon";
import { SoundPanel, useSound } from "./SoundPanel";
import { FlightPanel } from "./FlightPanel";
import { useController } from "./useController";
import { ControllerPanel } from "./ControllerPanel";
import { FlightHud, MapView, flightTime } from "./FlightHud";
import { Hangar, Conditions, ControlModeSelect, defaultSetup, type Setup } from "./Hangar";

const FlightView = dynamic(() => import("../view/FlightView"), { ssr: false });
const titles = {
  sound: "Sound settings",
  controls: "Flight controls",
  controller: "Controller setup",
  pause: "Flight paused",
  map: "Flight map",
  pilot: "Flight modes",
  conditions: "Flight conditions",
};
type Panel = keyof typeof titles | null;
const help = [
  ["Throttle · Take off / climb", "Space"],
  ["Throttle · Descend / land", "Shift"],
  ["Yaw · Turn left / right", "Q", "E"],
  ["Pitch · Fly forward / back", "W", "S"],
  ["Roll · Slide left / right", "A", "D"],
  ["Change camera", "C", "1–5"],
  ["Brake and hold / release", "B"],
  ["Return home", "H"],
  ["Reset flight", "R"],
  ["Pause / resume", "Esc"],
];

export default function Simulator() {
  const [session] = useState(newSession);
  const [stats, setStats] = useState(() => telemetry(session.flight));
  const [panel, setPanel] = useState<Panel>(null);
  const [inHangar, setInHangar] = useState(true);
  const [setup, setSetup] = useState(defaultSetup);
  const [sticks, setSticks] = useState(false);
  const [guide, setGuide] = useState(true);
  const [camera, setCamera] = useState<Camera>("Chase");
  useEffect(() => {
    setSticks(matchMedia("(any-pointer: coarse)").matches);
  }, []);
  const [full, setFull] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const sound = useSound(
    inHangar ? "hangar" : loaded && !failed && !panel ? "flight" : "quiet",
    stats,
    setup.craft.speed,
  );
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const ready = useCallback(() => setLoaded(true), []);
  const error = useCallback(() => setFailed(true), []);
  const chooseCamera = useCallback(
    (next: Camera) => {
      session.camera = next;
      setCamera(next);
    },
    [session],
  );
  const toggleCamera = useCallback(() => {
    chooseCamera(cameras[(cameras.indexOf(session.camera) + 1) % cameras.length]);
  }, [session, chooseCamera]);
  const show = useCallback(
    (next: Panel) => {
      session.paused = !!next;
      clearInput(session);
      setPanel(next);
    },
    [session],
  );
  function configure(next: Setup) {
    session.controlMode = next.controlMode;
    session.craft = next.craft;
    session.time = next.time;
    session.weather = next.weather;
    setSetup(next);
  }
  const start = useCallback(() => {
    session.light = Number(session.time === "Night");
    if (session.flight.location !== setup.location) session.nav.results = {};
    session.flight = newFlight(setup.location);
    release(session.nav);
    launch(session.flight);
    if (setup.mode !== "Free flight")
      startCourse(session.nav, setup.mode === "Autopilot" ? "auto" : "manual");
    setStats(telemetry(session.flight));
    setMessage("");
    setInHangar(false);
    show(null);
  }, [session, setup.location, setup.mode, show]);

  function back() {
    setInHangar(true);
    setLoaded(false);
    setFailed(false);
    setMessage("");
    show(null);
  }
  const reset = useCallback(() => {
    release(session.nav);
    session.flight = newFlight(session.flight.location);
    setStats(telemetry(session.flight));
    show(null);
    setMessage("Flight reset");
  }, [session, show]);
  const hold = useCallback(() => {
    if (toggleHold(session)) {
      setStats(telemetry(session.flight));
      setMessage(session.flight.brake ? "Hold on · Press B to release" : "Hold released");
    }
  }, [session]);
  useEffect(() => {
    if (panel === "pause" && message === "Controller disconnected") return;
    if (message) {
      const timer = setTimeout(() => setMessage(""), 1600);
      return () => clearTimeout(timer);
    }
  }, [message, panel]);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [panel]);

  useEffect(() => {
    let last = 0;
    session.onFrame = () => {
      const now = performance.now();
      // Always publish the landing before the renderer goes idle.
      if (session.flight.mode !== "parked" && now - last < 65) return;
      last = now;
      const f = session.flight;
      if (f.mode !== "parked" || f.warningTime > 0 || f.elapsed > 0)
        setStats((old) =>
          old.mode === "parked" && f.mode === "parked" && !old.warning && f.warningTime === 0
            ? old
            : telemetry(f),
        );
    };
    function keyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (inHangar) {
        if (
          e.code === "Space" &&
          !e.repeat &&
          !panel &&
          !document.activeElement?.matches("select, input, button:focus-visible")
        ) {
          e.preventDefault();
          start();
        }
        return;
      }
      if (!loaded || failed) return;
      if (session.flight.crash && !panel) {
        if (e.code === "KeyR" && !e.repeat) reset();
        return;
      }
      if (e.code === "Escape") {
        e.preventDefault();
        if (!e.repeat) show(panel ? null : "pause");
        return;
      }
      if (panel) return;
      if (
        e.code === "Space" &&
        document.activeElement instanceof HTMLButtonElement &&
        document.activeElement.matches(":focus-visible")
      )
        return;
      if (/^Digit[1-5]$/.test(e.code)) {
        chooseCamera(cameras[Number(e.code.slice(-1)) - 1]);
        return;
      }
      if (e.code === "KeyH" && !e.repeat && session.flight.battery > 0) {
        goHome();
        return;
      }
      if (!flightCodes.includes(e.code) && !["KeyC", "KeyR", "KeyB"].includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === "KeyC") toggleCamera();
      else if (e.code === "KeyB") hold();
      else if (e.code === "KeyR") reset();
      else {
        if (e.code === "Space") {
          session.nav.report = "";
          launch(session.flight);
        }
        session.keys.add(e.code);
      }
    }
    function keyUp(e: KeyboardEvent) {
      session.keys.delete(e.code);
    }
    function blur() {
      clearInput(session);
    }
    function hide() {
      blur();
      if (!inHangar && document.hidden && session.flight.mode !== "parked" && !session.paused) show("pause");
    }
    function changed() {
      setFull(!!document.fullscreenElement);
    }
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("fullscreenchange", changed);
    };
  }, [session, show, reset, hold, toggleCamera, panel, loaded, failed, start, inHangar, chooseCamera]);

  function takeoff() {
    const f = session.flight;
    if (f.crash) return reset();
    if (session.nav.pilot === "auto" && f.battery > 0) {
      release(session.nav);
      f.mode = "flying";
      setMessage("Manual control");
      return;
    }
    session.nav.report = "";
    if (!f.battery) reset();
    else if (f.mode === "parked") launch(f);
    else f.mode = f.mode === "landing" ? "flying" : "landing";
    setStats(telemetry(session.flight));
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setMessage("Fullscreen unavailable in this browser");
    }
  }

  function course(pilot: Pilot) {
    session.flight = newFlight(session.flight.location);
    launch(session.flight);
    startCourse(session.nav, pilot);
    setStats(telemetry(session.flight));
    setMessage("");
    show(null);
  }
  function goHome() {
    if (session.flight.crash) return;
    if (session.flight.mode === "parked") launch(session.flight);
    else session.flight.mode = "flying";
    returnHome(session.nav);
    show(null);
  }
  const controller = useController(
    session,
    (action) => {
      if (inHangar) {
        if (!panel && action === "flight") start();
        return;
      }
      if (!loaded || failed) return;
      if (session.flight.crash && !panel) {
        if (action === "flight") reset();
        return;
      }
      if (action === "pause" && (panel === null || panel === "pause")) show(panel ? null : "pause");
      else if (!panel && action === "camera") toggleCamera();
      else if (!panel && action === "hold") hold();
      else if (
        !panel &&
        action === "flight" &&
        (session.flight.battery > 0 || session.flight.mode === "parked")
      )
        takeoff();
    },
    () => {
      if (!inHangar && !panel && session.flight.mode !== "parked") show("pause");
      setMessage("Controller disconnected");
    },
  );
  return (
    <main
      onClick={(e) => {
        if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      }}
    >
      {inHangar ? (
        <Hangar
          setup={setup}
          change={configure}
          controller={controller}
          open={show}
          muted={sound.settings.muted}
          start={start}
          fullscreen={fullscreen}
          full={full}
        />
      ) : (
        <>
          <div className="scene">
            {!failed && <FlightView session={session} onReady={ready} onError={error} />}
          </div>
          {loaded && !failed && (
            <FlightHud
              session={session}
              stats={stats}
              controller={controller}
              camera={camera}
              chooseCamera={chooseCamera}
              show={show}
              muted={sound.settings.muted}
              full={full}
              fullscreen={fullscreen}
              guide={guide}
              sticks={sticks}
              message={message}
              reset={reset}
              hold={hold}
              goHome={goHome}
              takeoff={takeoff}
            />
          )}
          {(!loaded || failed) && (
            <div className="loading">
              <div className="glass">
                {failed ? (
                  <>
                    <h2>3D view unavailable</h2>
                    <p>Enable WebGL 2 and hardware acceleration, then reload the page.</p>
                    <button className="action" onClick={back}>
                      Back to hangar
                    </button>
                  </>
                ) : (
                  <>
                    <Icon name="drone" size={38} />
                    Loading {locations[setup.location].name}…
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
      <dialog
        className={panel === "controller" ? "controller-dialog" : panel === "map" ? "map-dialog" : ""}
        ref={dialog}
        aria-labelledby="panel-title"
        onCancel={(e) => {
          e.preventDefault();
          show(null);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) show(null);
        }}
      >
        <div className="panel">
          <div className="heading">
            <h2 id="panel-title">
              {panel === "map" ? locations[setup.location].name : panel && titles[panel]}
            </h2>
            <button className="close" aria-label="Close" onClick={() => show(null)}>
              <Icon name="close" />
            </button>
          </div>
          {panel === "sound" && <SoundPanel {...sound} />}
          {panel === "controls" && (
            <>
              <ControlModeSelect setup={setup} change={configure} />
              <p>
                {setup.controlMode === "Position Hold"
                  ? "Center both sticks to slow down and hover. Move either stick to fly again."
                  : setup.controlMode === "Altitude Hold"
                    ? "Center the throttle to keep your altitude. The drone coasts and drifts with the wind."
                    : "Use the sticks to rotate the drone. Level it yourself and adjust thrust to stay airborne."}
                {" "}Press B to brake faster and lock the controls. Press B again to release.
              </p>
              <label className="sticks-toggle">
                <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.currentTarget.checked)} />
                Show flight guide
              </label>
              <label className="sticks-toggle">
                <input
                  type="checkbox"
                  checked={sticks}
                  onChange={(e) => setSticks(e.currentTarget.checked)}
                />
                Show on-screen sticks
              </label>
              <button className="home" onClick={() => show("controller")}>
                Set up a controller
              </button>
              {help.map(([text, ...keys]) => (
                <div className="shortcut" key={text}>
                  <span>{text}</span>
                  {keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </div>
              ))}
            </>
          )}
          {panel === "controller" && <ControllerPanel controller={controller} close={() => show(null)} />}
          {panel === "conditions" && <Conditions setup={setup} change={configure} />}
          {panel === "pilot" && <FlightPanel session={session} course={course} goHome={goHome} />}
          {panel === "map" && (
            <>
              <MapView large stats={stats} />
              <p>
                {locations[setup.location].size} · North is up. The arrow shows your heading, H marks home and
                the yellow dot marks the checkpoint.
              </p>
            </>
          )}
          {panel === "pause" && (
            <>
              <p>
                Flight time {flightTime(stats.elapsed)} · {stats.distance.toFixed(1)} m travelled
              </p>
              {message === "Controller disconnected" && (
                <p role="status">
                  Controller disconnected. Resume with keyboard or touch, or reconnect in Controller setup.
                </p>
              )}
              <button className="action resume" onClick={() => show(null)}>
                <Icon name="play" size={17} />
                Resume flight
              </button>
              <button className="restart" onClick={reset}>
                <Icon name="reset" size={18} />
                Reset flight
              </button>
              <button className="home" onClick={() => show("controller")}>
                Controller setup
              </button>
              <button className="home" onClick={back}>
                Back to hangar
              </button>
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
