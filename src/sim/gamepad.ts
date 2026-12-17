import { centered, channels, moving, type Channel, type Sticks } from "./controls.ts";

export const actions = ["flight", "hold", "camera", "pause"] as const;
export type Action = (typeof actions)[number];
// Some USB transmitters expose their switches as additional analog axes.
export type Trigger = number | `axis:${number}`;
export type Pad = Pick<Gamepad, "index" | "id" | "mapping" | "axes" | "buttons">;
export type Device = { index: number; key: string; name: string };
type ConnectedPad = Pad & { connected: boolean };
type PadSource = { getGamepads?: () => (ConnectedPad | null)[] };
export type Profile = {
  // Signed, one-based axis numbers let us store direction and channel together.
  axes: Record<Channel, number>;
  centers: number[];
  deadzone: number;
  buttons: Record<Action, Trigger>;
};

export function profileKey(pad: Pad) {
  return JSON.stringify(["drone.controls.v1", pad.id, pad.mapping, pad.axes.length, pad.buttons.length]);
}

export function deviceInfo(pad: Pad): Device {
  return { index: pad.index, key: profileKey(pad), name: pad.id };
}

export function scanPads(source: PadSource = navigator) {
  try {
    if (source.getGamepads) {
      const pads = Array.from(source.getGamepads()).filter((p): p is ConnectedPad => !!p?.connected);
      return { pads, issue: "" };
    }
  } catch {
    return { pads: [], issue: "Gamepad access is blocked. Open the simulator in its own browser tab." };
  }
  return { pads: [], issue: "Gamepad access is unavailable. Try Chrome or Edge on HTTPS or localhost." };
}

export function matches(device: Device, pad: Pad) {
  return device.index === pad.index && device.key === profileKey(pad);
}

export function defaults(pad: Pad, radio = pad.mapping !== "standard"): Profile {
  const button = (index: number) => (!radio && index < pad.buttons.length ? index : -1);
  return {
    axes: radio
      ? { roll: 1, pitch: 2, throttle: 3, yaw: 4 } // AETR
      : { yaw: 1, throttle: -2, roll: 3, pitch: -4 },
    centers: pad.axes.map(() => 0),
    deadzone: radio ? 0.06 : 0.12,
    buttons: {
      flight: button(0),
      hold: button(1),
      camera: button(3),
      pause: button(9),
    },
  };
}

type ReadStorage = (key: string) => string | null;

function savedProfile(pad: Pad, read: ReadStorage = (key) => localStorage.getItem(key)): Profile | undefined {
  try {
    const raw = read(profileKey(pad));
    if (raw) {
      const p: Profile = JSON.parse(raw);
      // Upgrade saved layouts without taking a button the pilot already assigned.
      if (p.buttons.hold === undefined) {
        const button = defaults(pad).buttons.hold;
        p.buttons.hold = Object.values(p.buttons).includes(button) ? -1 : button;
      }
      const axes = channels.map((name) => Math.abs(p.axes[name]));
      const buttons = actions.map((name) => p.buttons[name]).filter((b) => b !== -1);
      if (
        axes.every((n) => Number.isInteger(n) && n > 0 && n <= pad.axes.length) &&
        channels.every((name) => typeof p.axes[name] === "number") &&
        new Set(axes).size === axes.length &&
        Array.isArray(p.centers) &&
        p.centers.length === pad.axes.length &&
        p.centers.every((v) => Number.isFinite(v) && Math.abs(v) <= 1) &&
        Number.isFinite(p.deadzone) &&
        p.deadzone >= 0.02 &&
        p.deadzone <= 0.35 &&
        buttons.every((b) => {
          if (typeof b === "number") return Number.isInteger(b) && b >= 0 && b < pad.buttons.length;
          const axis = Math.abs(switchAxis(b));
          return axis > 0 && axis <= pad.axes.length && !axes.includes(axis);
        }) &&
        new Set(buttons).size === buttons.length
      )
        return p;
    }
  } catch {
    // Storage may be disabled or contain an incomplete profile.
  }
}

export function loadProfile(pad: Pad): Profile {
  return savedProfile(pad) ?? defaults(pad);
}

// Unknown radios have no standard channel order. Reuse a confirmed layout only.
export function initialController(pads: Pad[], read?: ReadStorage) {
  const candidates = pads.filter((pad) => pad.axes.length >= 4);
  if (candidates.length !== 1) return;
  const pad = candidates[0];
  const profile = savedProfile(pad, read) ?? (pad.mapping === "standard" ? defaults(pad) : undefined);
  if (profile) return { ...deviceInfo(pad), profile };
}

export function readSticks(pad: Pad, profile: Profile): Sticks {
  const sticks = centered();
  for (const name of channels) {
    const binding = profile.axes[name];
    const index = Math.abs(binding) - 1;
    const center = profile.centers[index];
    const delta = pad.axes[index] - center;
    if (!Number.isFinite(delta) || Math.abs(delta) <= profile.deadzone) continue;
    const travel = 1 - Math.sign(delta) * center - profile.deadzone;
    if (travel > 0) {
      sticks[name] = Math.sign(delta * binding) * Math.min(1, (Math.abs(delta) - profile.deadzone) / travel);
    }
  }
  return sticks;
}

function switchAxis(trigger: Trigger) {
  return typeof trigger === "string" && /^axis:-?[1-9]\d*$/.test(trigger) ? Number(trigger.slice(5)) : 0;
}

function withAxes(profile: Profile, axes: Profile["axes"]) {
  const buttons = { ...profile.buttons };
  const occupied = Object.values(axes).map(Math.abs);
  for (const name of actions) {
    if (occupied.includes(Math.abs(switchAxis(buttons[name])))) buttons[name] = -1;
  }
  return { ...profile, axes, buttons };
}

export function bindAxis(profile: Profile, name: Channel, binding: number): Profile {
  const axes = { ...profile.axes };
  const other = channels.find((key) => Math.abs(axes[key]) === Math.abs(binding));
  // Swap displaced channels so a stick never controls two directions.
  if (other) axes[other] = Math.sign(axes[other]) * Math.abs(axes[name]);
  axes[name] = binding;
  return withAxes(profile, axes);
}

export function detectAxis(start: readonly number[], current: readonly number[]) {
  let largest = 0.45,
    binding = 0;
  current.forEach((value, i) => {
    const delta = value - start[i];
    if (Math.abs(delta) > largest) {
      largest = Math.abs(delta);
      binding = Math.sign(delta) * (i + 1);
    }
  });
  return binding;
}

// A transmitter can send its four channels in any order, with either polarity.
export function calibrateRadio(pad: Pad, profile: Profile) {
  const centers = [...pad.axes];
  const axes = { ...profile.axes };
  const used = new Set<number>();
  let returning = false;
  return (current: Pad): { prompt: string; profile?: Profile } => {
    if (returning) {
      for (const index of used) {
        if (Math.abs(current.axes[index] - centers[index]) > profile.deadzone)
          return { prompt: "Return the stick to the middle." };
      }
      returning = false;
    }
    if (used.size === channels.length) {
      return {
        prompt: "Check the preview, then select Use controller.",
        profile: withAxes({ ...profile, centers }, axes),
      };
    }
    const channel = channels[used.size];
    const binding = detectAxis(centers, current.axes);
    if (binding) {
      const index = Math.abs(binding) - 1;
      if (used.has(index)) return { prompt: "That axis is already mapped. Try the other stick or direction." };
      if (Math.abs(centers[index]) > 0.4)
        return { prompt: "Start again with both sticks in the middle, including throttle." };
      axes[channel] = binding;
      used.add(index);
      returning = true;
      return { prompt: "Return the stick to the middle." };
    }
    const prompts = {
      throttle: "Push the left stick up for throttle.",
      yaw: "Move the left stick right for yaw.",
      pitch: "Push the right stick up for pitch.",
      roll: "Move the right stick right for roll.",
    };
    return { prompt: `${used.size + 1} of 4 · ${prompts[channel]}` };
  };
}

export function detectTrigger(profile: Profile, start: number[], buttons: boolean[], pad: Pad): Trigger | null {
  const button = pad.buttons.findIndex((b, i) => b.pressed && !buttons[i]);
  if (button >= 0) return button;
  const occupied = Object.values(profile.axes).map(Math.abs);
  for (const [index, value] of pad.axes.entries()) {
    if (occupied.includes(index + 1) || Math.abs(value - start[index]) < 0.6 || Math.abs(value) < 0.6) continue;
    return `axis:${Math.sign(value) * (index + 1)}`;
  }
  return null;
}

export function bindButton(profile: Profile, name: Action, index: Trigger): Profile {
  const buttons = { ...profile.buttons };
  const axis = Math.abs(switchAxis(index));
  for (const other of actions) {
    if (buttons[other] === index || (axis && Math.abs(switchAxis(buttons[other])) === axis))
      buttons[other] = -1;
  }
  buttons[name] = index;
  return { ...profile, buttons };
}

// Require neutral sticks after setup or a focus change. A held button must
// be released before it can fire, even when it was used to wake the pad.
export function createReader(profile: Profile) {
  let ready = false;
  let last: Action[] | undefined;
  return (pad: Pad, paused: boolean) => {
    const sticks = readSticks(pad, profile);
    const down = actions.filter((name) => {
      const trigger = profile.buttons[name];
      if (typeof trigger === "number") return pad.buttons[trigger]?.pressed;
      const axis = switchAxis(trigger);
      const value = pad.axes[Math.abs(axis) - 1] * Math.sign(axis);
      return value > (last?.includes(name) ? 0.3 : 0.6);
    });
    const pressed = down.filter((name) => last && !last.includes(name));
    last = down;
    if (paused) ready = false;
    else if (!moving(sticks)) ready = true;
    return {
      ready,
      sticks: ready ? sticks : centered(),
      pressed: pressed.filter((name) => ready || (paused && name === "pause")),
    };
  };
}
