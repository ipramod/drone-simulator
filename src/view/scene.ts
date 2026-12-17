import type { Session } from "../sim/flight";
import type { LocationId } from "../sim/locations";
import { shadowMap } from "./shadowMap";
import { drone } from "./drone";
import { landscape } from "./landscape";
import type { Aircraft } from "../sim/aircraft";

export function createScene(craft: Aircraft, location: LocationId) {
  const { mesh, obstacles } = landscape(location);
  const model = drone(craft, true);
  const data = new Float32Array(mesh.data.length + model.data.length);
  data.set(mesh.data);
  data.set(model.data, mesh.data.length);
  return { data, obstacles, shade: shadowMap(data) };
}

export interface ViewProps {
  session: Session;
  onReady: () => void;
  onError: () => void;
}
