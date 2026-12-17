export const fleet = [
  {
    id: "alpine",
    name: "Alpine X4",
    role: "All-rounder",
    speed: 11,
    turn: 1.55,
    climb: 4.5,
    paint: 0xf4f6fa,
    trim: 0xffb312,
  },
  {
    id: "swift",
    name: "Swift R",
    role: "Sport",
    speed: 16,
    turn: 2.35,
    climb: 6,
    paint: 0x353e4c,
    trim: 0xff502c,
  },
  {
    id: "scout",
    name: "Scout Mini",
    role: "Trainer",
    speed: 7,
    turn: 1.2,
    climb: 3,
    paint: 0xffb721,
    trim: 0x191e29,
  },
  {
    id: "atlas",
    name: "Atlas Pro",
    role: "Cinema",
    speed: 9,
    turn: 1,
    climb: 4,
    paint: 0x35455a,
    trim: 0x3ce3c4,
  },
] as const;
export type Aircraft = (typeof fleet)[number];
export const cameras = ["Chase", "FPV", "Ground", "Follow", "Top"] as const;
export type Camera = (typeof cameras)[number];
export const times = ["Morning", "Midday", "Sunset", "Night"] as const;
export const weather = ["Clear", "Haze", "Fog"] as const;
export type Time = (typeof times)[number];
export type Weather = (typeof weather)[number];
