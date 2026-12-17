import { useEffect, useState } from "react";
import { centered, channels, moving, type Channel } from "../sim/controls";
import {
  actions,
  bindAxis,
  bindButton,
  defaults,
  detectAxis,
  loadProfile,
  matches,
  readSticks,
  scanPads,
  type Pad,
  type Profile,
} from "../sim/gamepad";
import { Icon } from "./Icon";
import { StickPreview } from "./Sticks";
import type { Controller } from "./useController";

const prompts = { throttle: "climb", yaw: "turn right", pitch: "fly forward", roll: "move right" };
const labels = { flight: "Take off / land", camera: "Camera", pause: "Pause / resume" };

function Mapping({ pad, initial, save }: { pad: Pad; initial?: Profile; save: (p: Profile) => void }) {
  const [profile, setProfile] = useState(() => initial ?? loadProfile(pad));
  const [preview, setPreview] = useState(() => readSticks(pad, profile));
  const [pressed, setPressed] = useState<number[]>([]);
  const [learn, setLearn] = useState<{ name: Channel; start: number[] } | null>(null);
  const [tip, setTip] = useState("");
  const current = () => scanPads().pads.find((p) => p.index === pad.index && p.id === pad.id);

  useEffect(() => {
    function sample() {
      const p = current();
      if (!p) return;
      setPreview(readSticks(p, profile));
      setPressed(p.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
      if (learn) {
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
  }, [pad, profile, learn]);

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
  return (
    <>
      <StickPreview sticks={preview} />
      <div className="profile-tools">
        <button
          onClick={() => {
            setProfile(defaults(pad, false));
            setLearn(null);
            setTip("Gamepad layout selected.");
          }}
        >
          Gamepad
        </button>
        <button
          onClick={() => {
            setProfile(defaults(pad, true));
            setLearn(null);
            setTip("Radio layout selected.");
          }}
        >
          Radio · AETR
        </button>
        <button disabled={!!learn} onClick={calibrate}>
          Set center
        </button>
      </div>
      <p className="setup-tip" role="status">
        {learn
          ? `Move one stick to ${prompts[learn.name]}.`
          : tip || "Center both sticks, including throttle. Use Learn to remap a direction."}
      </p>
      {channels.map((name) => (
        <div key={name} className="mapping-row">
          <b>{name}</b>
          <output>{Math.round(preview[name] * 100)}%</output>
          <button
            disabled={!!learn}
            title="Reverse direction"
            aria-label={`Reverse ${name}`}
            onClick={() => setProfile(bindAxis(profile, name, -profile.axes[name]))}
          >
            Axis {Math.abs(profile.axes[name])} {profile.axes[name] < 0 ? "−" : "+"}
          </button>
          <button
            aria-label={`Learn ${name}`}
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
      {pad.buttons.length > 0 && (
        <details className="button-map">
          <summary>
            Button mapping <span>{pressed.map((n) => "B" + (n + 1)).join(" ")}</span>
          </summary>
          {actions.map((name) => (
            <label key={name}>
              {labels[name]}
              <select
                value={profile.buttons[name]}
                onChange={(e) => setProfile(bindButton(profile, name, Number(e.target.value)))}
              >
                <option value={-1}>Unassigned</option>
                {pad.buttons.map((_, i) => (
                  <option key={i} value={i}>
                    Button {i + 1}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </details>
      )}
      {invalid && <p>Center the sticks and select Set center again.</p>}
      <button
        className="action resume"
        disabled={invalid || !!learn || moving(preview)}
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
            <li>Pair a gamepad or connect a USB radio in joystick mode.</li>
            <li>Keep this tab active and press a controller button or move a stick.</li>
          </ol>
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
