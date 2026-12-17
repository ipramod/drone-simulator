const paths = {
  sound: <path d="M3 9h4l5-4v14l-5-4H3z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12" />,
  muted: <path d="M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6" />,
  hold: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v5m0 10v5M2 12h5m10 0h5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7.4 5.5h9.2c3 0 4.7 3.6 5.5 9.6.5 4-2.1 5.2-4.5 2.6L15.2 15H8.8l-2.4 2.7C4 20.3 1.4 19.1 1.9 15.1c.8-6 2.5-9.6 5.5-9.6Z" />
      <path d="M5.5 10.6h4M7.5 8.6v4M15.2 11.8h.1M17.8 9.4h.1" />
    </>
  ),
  rotate: <path d="M3 12c0-3 4-5 9-5s9 2 9 5-4 5-9 5a15 15 0 0 1-7-1.6M3 8v5h5" />,
  check: <path d="m4 12 5 5L20 6" strokeWidth="2.6" />,
  haze: <path d="M3 13h18M5 17h14M8 21h8M7 9a5 5 0 0 1 10 0M3 7H1m22 0h-2M5 3 4 2m15 1 1-1" />,
  fog: <path d="M4 12a4 4 0 0 1 2-7.5 6 6 0 0 1 11 2 3.5 3.5 0 0 1 3 5.5M3 16h13m3 0h2M5 20h2m3 0h9" />,
  pilot: <path d="M3 10.5 21 3l-7.5 18-2-8.5L3 10.5Z" />,
  drone: (
    <>
      <path d="m5 5 14 14M5 19 19 5" />
      {[5.8, 18.2].map((x) => [5.8, 18.2].map((y) => <circle key={x * 100 + y} cx={x} cy={y} r="4.45" />))}
      <rect x="9.5" y="9.5" width="5" height="5" rx="1.6" fill="currentColor" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="13.5" r="8" />
      <path d="M12 9v5l3 1.6M9.5 2h5M12 2v3m6 2 1.5-1.5" />
    </>
  ),
  pause: <path d="M8 5v14m8-14v14" strokeWidth="3.5" />,
  play: <path d="m6 4 13 8-13 8z" fill="currentColor" />,
  full: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
  shrink: <path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5" />,
  camera: (
    <>
      <rect x="2" y="6" width="14" height="12" rx="2.5" />
      <path d="m16 10 6-3v10l-6-3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4.25" />
      <path d="M12 2v1.7M12 20.3V22M2 12h1.7m16.6 0H22M4.8 4.8l1.3 1.3m11.8 11.8 1.3 1.3m0-14.4-1.3 1.3M6.1 17.9l-1.3 1.3" />
    </>
  ),
  moon: <path d="M20.9 13.3A9 9 0 1 1 10.7 3.1a7.6 7.6 0 0 0 10.2 10.2Z" />,
  reset: (
    <>
      <path d="M3 10A9 9 0 1 1 5 18M3 4v6h6" />
    </>
  ),
  keys: (
    <>
      <rect x="1.5" y="5" width="21" height="14" rx="2.5" />
      <path d="M5 9h.1M8.5 9h.1M12 9h.1M15.5 9h.1M19 9h.1M5 12h.1M8.5 12h.1M12 12h.1M15.5 12h.1M19 12h.1M8 15.5h8" />
    </>
  ),
  takeoff: <path d="M12 17V3m-6 6 6-6 6 6M4 20h16" strokeWidth="2.35" />,
  land: <path d="M12 3v13m-6-6 6 6 6-6M4 20h16" strokeWidth="2.35" />,
  altitude: <path d="m5 10 7-6 7 6M5 17l7-6 7 6M3 21h18" />,
  speed: (
    <>
      <path d="M3.5 18a10 10 0 1 1 17 0H3.5ZM12 14l5-5" />
      <circle cx="12" cy="14" r="1.15" />
    </>
  ),
  distance: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 6H17a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8.5" />
    </>
  ),
  pin: (
    <>
      <path d="M19.5 9.5c0 5.5-7.5 12-7.5 12s-7.5-6.5-7.5-12a7.5 7.5 0 1 1 15 0Z" />
      <circle cx="12" cy="9.5" r="2.4" />
    </>
  ),
  close: <path d="M5 5l14 14M19 5 5 19" />,
  expand: <path d="M4 14v6h6m10-10V4h-6M4 20l6-6m10-10-6 6" />,
  up: <path d="M12 20V4m-7 7 7-7 7 7" />,
  down: <path d="M12 4v16m-7-7 7 7 7-7" />,
  left: <path d="M20 12H4m7-7-7 7 7 7" />,
  right: <path d="M4 12h16m-7-7 7 7-7 7" />,
};
export type IconName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
