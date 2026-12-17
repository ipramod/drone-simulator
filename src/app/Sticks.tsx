import { useEffect, useRef, useState, type PointerEvent } from "react";
import { centered, channels, pilotInput, stickPosition, type Channel, type Sticks } from "../sim/controls";
import type { Session } from "../sim/flight";
import { Icon } from "./Icon";

const hints = {
  throttle: {
    name: "Throttle",
    rest: "Climb / descend",
    plus: "Climb",
    minus: "Descend",
    keys: ["Space", "Shift"],
  },
  yaw: { name: "Yaw", rest: "Turn left / right", plus: "Turn right", minus: "Turn left", keys: ["Q", "E"] },
  pitch: { name: "Pitch", rest: "Forward / back", plus: "Forward", minus: "Backward", keys: ["W", "S"] },
  roll: {
    name: "Roll",
    rest: "Slide left / right",
    plus: "Slide right",
    minus: "Slide left",
    keys: ["A", "D"],
  },
};

const sides = [
  { label: "Left stick", vertical: "throttle", horizontal: "yaw" },
  { label: "Right stick", vertical: "pitch", horizontal: "roll" },
] as const;

function stickAction(session: Session, side: (typeof sides)[number], input: Sticks) {
  const { flight, nav } = session;
  const left = side.vertical === "throttle";
  if (flight.mode === "parked") return "Idle";
  if (nav.pilot === "auto") return "Auto";
  if (flight.mode === "landing") return left ? "Descend" : "Auto";
  if (flight.mode === "launching" && left) return "Climb";
  if (flight.brake) return flight.hovering ? "Locked" : "Brake";

  const x = input[side.horizontal];
  const y = input[side.vertical];
  if (Math.abs(x) > Math.abs(y)) {
    if (left) return x > 0 ? "Yaw right" : "Yaw left";
    return x > 0 ? "Roll right" : "Roll left";
  }
  if (y) return y > 0 ? hints[side.vertical].plus : hints[side.vertical].minus;
  return "Centered";
}

function AxisHint({ name, value, keyboard }: { name: Channel; value: number; keyboard: boolean }) {
  const hint = hints[name];
  const vertical = name === "pitch" || name === "throttle";
  const active = value !== 0;
  return (
    <div className={active ? "axis-hint engaged" : "axis-hint"}>
      <span className="axis-icon" aria-hidden="true">
        {vertical ? (active ? (value > 0 ? "↑" : "↓") : "↕") : active ? (value > 0 ? "→" : "←") : "↔"}
      </span>
      <strong>{hint.name}</strong>
      {keyboard && (
        <span className="axis-keys">
          {hint.keys.map((key, i) => (
            <kbd
              key={key}
              className={active && value > 0 === (vertical ? i === 0 : i === 1) ? "pressed" : ""}
            >
              {key}
            </kbd>
          ))}
        </span>
      )}
      <small>{active ? (value > 0 ? hint.plus : hint.minus) : hint.rest}</small>
    </div>
  );
}

function Legend({
  side,
  input,
  keyboard = false,
}: {
  side: (typeof sides)[number];
  input: Sticks;
  keyboard?: boolean;
}) {
  return (
    <div className="stick-legend">
      <span className="stick-name">{side.label}</span>
      <AxisHint name={side.vertical} value={input[side.vertical]} keyboard={keyboard} />
      <AxisHint name={side.horizontal} value={input[side.horizontal]} keyboard={keyboard} />
    </div>
  );
}

export function StickBasics() {
  return (
    <div className="stick-basics">
      {sides.map((side) => (
        <Legend key={side.label} side={side} input={centered()} />
      ))}
    </div>
  );
}

function Dial({ x, y }: { x: number; y: number }) {
  return (
    <span className="stick-dial" aria-hidden="true">
      <Icon name="up" size={13} />
      <Icon name="right" size={13} />
      <Icon name="down" size={13} />
      <Icon name="left" size={13} />
      <i style={{ left: 50 + x * 37 + "%", top: 50 - y * 37 + "%" }} />
    </span>
  );
}

export function StickPreview({ sticks }: { sticks: Sticks }) {
  return (
    <div className="stick-preview">
      {sides.map((side) => (
        <div key={side.label}>
          <Dial x={sticks[side.horizontal]} y={sticks[side.vertical]} />
          <Legend side={side} input={sticks} />
        </div>
      ))}
    </div>
  );
}

function TouchStick({
  session,
  side,
  input,
}: {
  session: Session;
  side: (typeof sides)[number];
  input: Sticks;
}) {
  const pointer = useRef<number | null>(null);
  const { vertical, horizontal } = side;
  useEffect(() => {
    function clear() {
      pointer.current = null;
      session.touch[horizontal] = session.touch[vertical] = 0;
    }
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("blur", clear);
      session.touch[horizontal] = session.touch[vertical] = 0;
    };
  }, [session, horizontal, vertical]);
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId !== pointer.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const next = stickPosition(
      (e.clientX - r.left - r.width / 2) / (r.width * 0.37),
      (r.top + r.height / 2 - e.clientY) / (r.height * 0.37),
    );
    session.touch[horizontal] = next.x;
    session.touch[vertical] = next.y;
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    session.touch[horizontal] = session.touch[vertical] = 0;
  }
  return (
    <button
      type="button"
      aria-label={side.label + " — " + hints[vertical].name + " and " + hints[horizontal].name}
      onPointerDown={(e) => {
        if (pointer.current !== null || e.button !== 0) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={release}
      onPointerCancel={release}
      onPointerUp={release}
    >
      <Dial x={input[horizontal]} y={input[vertical]} />
    </button>
  );
}

export function FlightSticks({
  session,
  touch,
  guide,
  keyboard,
}: {
  session: Session;
  touch: boolean;
  guide: boolean;
  keyboard: boolean;
}) {
  const [input, setInput] = useState(centered);
  useEffect(() => {
    // Keep the guide responsive even when the 3D renderer sleeps on the pad.
    let last = centered();
    let frame = 0;
    function refresh() {
      const current = session.flight.brake ? centered() : pilotInput(session.keys, session.touch, session.pad);
      if (channels.some((key) => current[key] !== last[key])) {
        last = current;
        setInput(current);
      }
      frame = requestAnimationFrame(refresh);
    }
    refresh();
    return () => cancelAnimationFrame(frame);
  }, [session]);
  return (
    <div className={touch ? "flight-sticks touch" : "flight-sticks"}>
      {sides.map((side) => {
        const action = stickAction(session, side, input);
        return (
          <div className={guide ? "stick-group glass" : "stick-group"} key={side.label}>
            <div className="stick-indicator">
              {touch ? (
                <TouchStick session={session} side={side} input={input} />
              ) : (
                <Dial x={input[side.horizontal]} y={input[side.vertical]} />
              )}
              <span className={action === "Locked" ? "stick-action hovering" : "stick-action"}>
                {action}
              </span>
            </div>
            {guide && <Legend side={side} input={input} keyboard={keyboard} />}
          </div>
        );
      })}
    </div>
  );
}
