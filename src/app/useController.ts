import { useEffect, useEffectEvent, useRef, useState } from "react";
import { centered } from "../sim/controls";
import {
  createReader,
  deviceInfo,
  initialController,
  matches,
  scanPads,
  type Action,
  type Device,
  type Profile,
} from "../sim/gamepad";
import type { Session } from "../sim/flight";

type Selection = Device & { profile: Profile };

export function useController(session: Session, onAction: (action: Action) => void, onLoss: () => void) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [issue, setIssue] = useState("");
  const [active, setActive] = useState<Selection | null>(null);
  const [waiting, setWaiting] = useState(false);
  // Never silently switch devices after a disconnect or an explicit choice.
  const autoSelect = useRef(true);
  const run = useEffectEvent(onAction);
  const lost = useEffectEvent(() => {
    disable();
    onLoss();
  });

  useEffect(() => {
    let read: ReturnType<typeof createReader> | undefined;
    let frame = 0;
    let previous = "";
    let closed = false;
    function disconnect() {
      if (closed) return;
      closed = true;
      lost();
    }
    function refresh(event?: GamepadEvent) {
      const { pads, issue } = scanPads();
      setIssue(issue);
      const next = pads.map(deviceInfo);
      const signature = JSON.stringify(next);
      if (signature !== previous) {
        setDevices(next);
        if (autoSelect.current && pads.some((p) => p.axes.length >= 4)) {
          autoSelect.current = false;
          const selection = initialController(pads);
          if (!active && selection) setActive(selection);
        }
        previous = signature;
      }
      if (
        active &&
        ((event?.type === "gamepaddisconnected" && event.gamepad.index === active.index) ||
          !pads.some((p) => matches(active, p)))
      )
        disconnect();
    }
    function blur() {
      session.pad = centered();
      read = undefined;
    }
    function poll() {
      if (!active || closed) return;
      if (!document.hidden && document.hasFocus()) {
        const pad = scanPads().pads.find((p) => matches(active, p));
        if (!pad) return disconnect();
        read ??= createReader(active.profile);
        const sample = read(pad, session.paused);
        session.pad = sample.sticks;
        setWaiting(!sample.ready && !session.paused);
        for (const name of sample.pressed) run(name);
      } else if (read) blur();
      frame = requestAnimationFrame(poll);
    }
    refresh();
    if (active) frame = requestAnimationFrame(poll);
    const timer = window.setInterval(refresh, 750);
    window.addEventListener("gamepadconnected", refresh);
    window.addEventListener("gamepaddisconnected", refresh);
    window.addEventListener("blur", blur);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("gamepadconnected", refresh);
      window.removeEventListener("gamepaddisconnected", refresh);
      window.removeEventListener("blur", blur);
      session.pad = centered();
    };
  }, [active, session]);

  function enable(device: Device, profile: Profile) {
    autoSelect.current = false;
    setActive({ ...device, profile });
    try {
      localStorage.setItem(device.key, JSON.stringify(profile));
    } catch {
      // Keep the profile in memory when saving in the browser is unavailable.
    }
  }

  function disable() {
    autoSelect.current = false;
    session.pad = centered();
    setActive(null);
    setWaiting(false);
  }
  return { devices, active, waiting, issue, enable, disable };
}

export type Controller = ReturnType<typeof useController>;
