export const channels = ["throttle", "yaw", "pitch", "roll"] as const;
export type Channel = (typeof channels)[number];
export type Sticks = Record<Channel, number>;
export const centered = (): Sticks => ({ throttle: 0, yaw: 0, pitch: 0, roll: 0 });

export function moving(sticks: Sticks) {
  return channels.some((name) => sticks[name] !== 0);
}

// Both stick sources use positive values for climb, clockwise turn, forward and right.
// The guide and the flight model must show and use the same input, even when
// the pilot switches between keys, touch and a controller during one flight.
export function pilotInput(keys: ReadonlySet<string>, touch: Sticks, pad: Sticks): Sticks {
  const manual = (positive: string, negative: string, channel: Channel) => {
    const plus = keys.has(positive);
    const minus = keys.has(negative);
    return plus || minus ? Number(plus) - Number(minus) : touch[channel] || pad[channel];
  };
  const down = keys.has("ShiftLeft") || keys.has("ShiftRight");
  return {
    throttle: keys.has("Space") ? 1 : down ? -1 : touch.throttle || pad.throttle,
    yaw: manual("KeyE", "KeyQ", "yaw"),
    pitch: manual("KeyW", "KeyS", "pitch"),
    roll: manual("KeyD", "KeyA", "roll"),
  };
}

export function stickPosition(x: number, y: number) {
  const distance = Math.hypot(x, y);
  if (distance <= 0.06) return { x: 0, y: 0 };
  const scale = Math.min(1, (distance - 0.06) / 0.94) / distance;
  return { x: x * scale, y: y * scale };
}
