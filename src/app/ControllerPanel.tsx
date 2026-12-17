import { useEffect, useState } from "react";
import { centered, channels, moving, type Channel } from "../sim/controls";
import {
  actions,
  bindAxis,
  bindButton,
  calibrateRadio,
  defaults,
  detectAxis,
  detectTrigger,
  loadProfile,
  matches,
  readSticks,
  scanPads,
  type Action,
  type Pad,
  type Profile,
} from "../sim/gamepad";
import { Icon } from "./Icon";
import { StickPreview } from "./Sticks";
import type { Controller } from "./useController";

const prompts = { throttle: "climb", yaw: "turn right", pitch: "fly forward", roll: "move right" };
const labels = { flight: "Take off / land", hold: "Brake / release", camera: "Camera", pause: "Pause / resume" };

function Mapping({ pad, initial, save }: { pad: Pad; initial?: Profile; save: (p: Profile) => void }) {
  const [profile, setProfile] = useState(() => initial ?? loadProfile(pad));
  const [preview, setPreview] = useState(() => readSticks(pad, profile));
  const [pressed, setPressed] = useState<number[]>([]);
  const [learn, setLearn] = useState<{ name: Channel; start: number[] } | null>(null);
  const [wizard, setWizard] = useState<ReturnType<typeof calibrateRadio> | null>(null);
  const [trigger, setTrigger] = useState<{ name: Action; axes: number[]; buttons: boolean[] } | null>(null);
  const [tip, setTip] = useState("");
  const current = () => scanPads().pads.find((p) => p.index === pad.index && p.id === pad.id);

  useEffect(() => {
    function sample() {
      const p = current();
      if (!p) return;
      setPreview(readSticks(p, profile));
      setPressed(p.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
      if (wizard) {
        const result = wizard(p);
        setTip(result.prompt);
        if (result.profile) {
          setProfile(result.profile);
          setWizard(null);
        }
      } else if (trigger) {
        const binding = detectTrigger(profile, trigger.axes, trigger.buttons, p);
        if (binding !== null) {
          setProfile(bindButton(profile, trigger.name, binding));
          setTrigger(null);
        }
      } else if (learn) {
        const binding = detectAxis(learn.start, p.axes);
        if (binding) {
          setProfile(bindAxis(profile, learn.name, binding));
          setLearn(null);
          setTip("Mapped. Return the stick to center.");
        }
      }
    }
    sample();
    const timer = window.setInterval(sample, 33);
    return () => clearInterval(timer);
  }, [pad, profile, learn, wizard, trigger]);

  function calibrate() {
    const p = current();
    if (!p) return;
    if (channels.some((name) => Math.abs(p.axes[Math.abs(profile.axes[name]) - 1]) > 0.4)) {
      setTip("Move all four axes near the middle before centering.");
      return;
    }
    setProfile({ ...profile, centers: [...p.axes] });
    setTip("Center saved for this setup.");
  }
  const invalid = channels.some((name) => Math.abs(profile.centers[Math.abs(profile.axes[name]) - 1]) > 0.4);
  if (wizard) {
    return (
      <div className="radio-setup">
        <h3>Calibrate sticks · Mode 2</h3>
        <p role="status">{tip}</p>
        <button className="restart" onClick={() => {
          setWizard(null);
          setTip("");
        }}>Cancel calibration</button>
      </div>
    );
  }
  return (
    <>
      <div className="radio-setup">
        <p>Using a drone remote? Center both sticks, including the throttle.</p>
        <button className="home" disabled={!!learn || !!trigger} onClick={() => {
          const device = current();
          if (!device) return;
          setTip("");
          setWizard(() => calibrateRadio(device, profile));
        }}>Calibrate sticks</button>
      </div>
      <StickPreview sticks={preview} />
      <div className="profile-tools">
        <button
          disabled={!!trigger}
          onClick={() => {
            setProfile(defaults(pad, false));
            setLearn(null);
            setTip("Gamepad layout selected.");
          }}
        >
          Gamepad
        </button>
        <button
          disabled={!!trigger}
          onClick={() => {
            setProfile(defaults(pad, true));
            setLearn(null);
            setTip("Radio layout selected.");
          }}
        >
          Radio · AETR
        </button>
        <button disabled={!!learn || !!trigger} onClick={calibrate}>
          Set center
        </button>
      </div>
      <p className="setup-tip" role="status">
        {learn
          ? `Move one stick to ${prompts[learn.name]}.`
          : tip || "Move a stick to check its direction. Use Learn to remap a single axis."}
      </p>
      {channels.map((name) => (
        <div key={name} className="mapping-row">
          <b>{name}</b>
          <output>{Math.round(preview[name] * 100)}%</output>
          <button
            disabled={!!learn || !!trigger}
            title="Reverse direction"
            aria-label={`Reverse ${name}`}
            onClick={() => setProfile(bindAxis(profile, name, -profile.axes[name]))}
          >
            Axis {Math.abs(profile.axes[name])} {profile.axes[name] < 0 ? "−" : "+"}
          </button>
          <button
            aria-label={`Learn ${name}`}
            disabled={!!trigger}
            aria-pressed={learn?.name === name}
            onClick={() => {
              setTip("");
              setLearn(learn?.name === name ? null : { name, start: [...(current() ?? pad).axes] });
            }}
          >
            {learn?.name === name ? "Cancel" : "Learn"}
          </button>
        </div>
      ))}
      <label className="deadzone">
        Dead zone
        <input
          type="range"
          min="2"
          max="35"
          value={Math.round(profile.deadzone * 100)}
          onChange={(e) => setProfile({ ...profile, deadzone: Number(e.target.value) / 100 })}
        />
        <output>{Math.round(profile.deadzone * 100)}%</output>
      </label>
      {(pad.buttons.length > 0 || pad.axes.length > 4) && (
        <details className="button-map" onToggle={(e) => {
          if (!e.currentTarget.open) setTrigger(null);
        }}>
          <summary>
            Buttons and switches <span>{pressed.map((n) => "B" + (n + 1)).join(" ")}</span>
          </summary>
          <p role="status">
            {trigger ? `Press a button or flip a switch for ${labels[trigger.name]}.` :
              "Select Learn, then press a button or flip a switch to its active position."}
          </p>
          {actions.map((name) => (
            <div key={name} className="trigger-row">
              <span>{labels[name]}</span>
              <select
                aria-label={labels[name]}
                disabled={!!trigger}
                value={profile.buttons[name]}
                onChange={(e) => setProfile(bindButton(profile, name, Number(e.target.value)))}
              >
                <option value={-1}>Unassigned</option>
                {typeof profile.buttons[name] === "string" && (
                  <option disabled value={profile.buttons[name]}>
                    Switch {profile.buttons[name].slice(5)}
                  </option>
                )}
                {pad.buttons.map((_, i) => (
                  <option key={i} value={i}>
                    Button {i + 1}
                  </option>
                ))}
              </select>
              <button
                disabled={!!learn}
                aria-label={`Learn ${labels[name]}`}
                aria-pressed={trigger?.name === name}
                onClick={() => {
                  const device = current();
                  if (!device) return;
                  setTrigger(trigger?.name === name ? null : {
                    name,
                    axes: [...device.axes],
                    buttons: device.buttons.map((b) => b.pressed),
                  });
                }}
              >
                {trigger?.name === name ? "Cancel" : "Learn"}
              </button>
            </div>
          ))}
        </details>
      )}
      {invalid && <p>Center the sticks and select Set center again.</p>}
      <button
        className="action resume"
        disabled={invalid || !!learn || !!trigger || moving(preview)}
        onClick={() => save(profile)}
      >
        <Icon name="gamepad" />
        {moving(preview) ? "Center sticks to continue" : "Use controller"}
      </button>
    </>
  );
}

export function ControllerPanel({ controller, close }: { controller: Controller; close: () => void }) {
  const { devices, active, issue, enable, disable } = controller;
  const [index, setIndex] = useState(active?.index);
  const device = devices.find((d) => d.index === index) ?? devices[0];
  const pad = device && scanPads().pads.find((p) => matches(device, p));
  return (
    <div className="controller-panel">
      <div className="pad-status" role="status">
        <Icon name="gamepad" size={27} />
        <div>
          <strong>
            {pad
              ? active && matches(active, pad)
                ? "Controller active"
                : "Controller detected"
              : issue
                ? "Controller unavailable"
                : "Waiting for a controller"}
          </strong>
          {pad && (
            <small>
              {pad.axes.length} axes · {pad.buttons.length} buttons
            </small>
          )}
        </div>
      </div>
      {pad ? (
        <>
          <select
            aria-label="Choose controller"
            value={device.index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {devices.map((d) => (
              <option key={d.index} value={d.index}>
                {d.index + 1} · {d.name}
              </option>
            ))}
          </select>
          {pad.axes.length >= 4 ? (
            <Mapping
              key={device.index + device.key}
              pad={pad}
              initial={active && matches(active, pad) ? active.profile : undefined}
              save={(profile) => {
                enable(device, profile);
                close();
              }}
            />
          ) : (
            <p>Four analog axes are required. Try joystick mode or choose another device.</p>
          )}
        </>
      ) : issue ? (
        <p>{issue}</p>
      ) : (
        <>
          <StickPreview sticks={centered()} />
          <ol>
            <li>Connect your drone remote with a USB data cable and choose Joystick or Simulator mode on the remote. You can also pair a gamepad.</li>
            <li>Keep this tab active. Move a stick or press a controller button, then center both sticks.</li>
            <li>When the remote appears, select Calibrate sticks and follow the prompts.</li>
          </ol>
          <p>The remote must appear as a game controller on your computer. On Windows, check it in joy.cpl.</p>
        </>
      )}
      <button
        className="restart"
        onClick={() => {
          disable();
          close();
        }}
      >
        <Icon name="keys" />
        {active ? "Disable controller" : "Use keyboard or touch"}
      </button>
    </div>
  );
}
