export const boundary = 500;
export const mapExtent = boundary + 60;
export const river = { west: -192, east: -48, crossings: [-288, -48, 192, 408] };
export const room = { halfSize: 16, height: 10 };

export const locations = {
  metro: {
    name: "Metro",
    size: "1 km × 1 km",
    checkpoint: { x: 26, z: -46 },
    description: "Fly under the skybridge and explore towers, markets and the riverfront.",
  },
  alpine: {
    name: "Alpine Valley",
    size: "1 km × 1 km",
    checkpoint: { x: 26, z: -46 },
    description: "Follow the lake road through pine forests and mountain villages.",
  },
  indoor: {
    name: "Indoor Room",
    size: "32 m × 32 m",
    checkpoint: { x: 8, z: -10 },
    description: "Practise precise turns around furniture and shelves with slower controls.",
  },
};
export type LocationId = keyof typeof locations;
