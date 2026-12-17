import { centered, channels, moving, type Channel, type Sticks } from "./controls.ts";

export const actions = ["flight", "camera", "pause"] as const;
export type Action = (typeof actions)[number];
export type Pad = Pick<Gamepad, "index" | "id" | "mapping" | "axes" | "buttons">;
export type Device = { index: number; key: string; name: string };
type ConnectedPad = Pad & { connected: boolean };
type PadSource = { getGamepads?: () => (ConnectedPad | null)[] };
export type Profile = {
  // Signed, one-based axis numbers let us store direction and channel together.
  axes: Record<Channel, number>;
  centers: number[];
  deadzone: number;
  buttons: Record<Action, number>;
};

export function profileKey(pad: Pad) {
  return JSON.stringify(["drone.controls.v1", pad.id, pad.mapping, pad.axes.length, pad.buttons.length]);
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
  return {
    axes: radio
      ? { roll: 1, pitch: 2, throttle: 3, yaw: 4 } // AETR
      : { yaw: 1, throttle: -2, roll: 3, pitch: -4 },
    centers: pad.axes.map(() => 0),
    deadzone: radio ? 0.06 : 0.12,
    buttons: {
      flight: !radio && pad.buttons.length > 0 ? 0 : -1,
      camera: !radio && pad.buttons.length > 3 ? 3 : -1,
      pause: !radio && pad.buttons.length > 9 ? 9 : -1,
    },
  };
}

export function loadProfile(pad: Pad): Profile {
  try {
    const raw = localStorage.getItem(profileKey(pad));
    if (raw) {
      const p: Profile = JSON.parse(raw);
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
        buttons.every((b) => Number.isInteger(b) && b >= 0 && b < pad.buttons.length) &&
        new Set(buttons).size === buttons.length
      )
        return p;
    }
  } catch {
    // Storage may be disabled or contain an incomplete profile.
  }
  return defaults(pad);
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

export function bindAxis(profile: Profile, name: Channel, binding: number): Profile {
  const axes = { ...profile.axes };
  const other = channels.find((key) => Math.abs(axes[key]) === Math.abs(binding));
  // Swap displaced channels so a stick never controls two directions.
  if (other) axes[other] = Math.sign(axes[other]) * Math.abs(axes[name]);
  axes[name] = binding;
  return { ...profile, axes };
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

export function bindButton(profile: Profile, name: Action, index: number): Profile {
  const buttons = { ...profile.buttons };
  for (const other of actions) {
    if (buttons[other] === index) buttons[other] = -1;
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
    const down = actions.filter((name) => pad.buttons[profile.buttons[name]]?.pressed);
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
