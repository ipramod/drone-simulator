export interface Model {
  hidden: number[][];
  output: number[];
  bias: number;
}

// Inputs are planar speed and signed climb rate, normalised to flight limits.
export function predict(model: Model, speed: number, climb: number) {
  let result = model.bias;
  for (let i = 0; i < model.hidden.length; i++) {
    const [a, b, c] = model.hidden[i];
    result += model.output[i] * Math.max(0, (a * speed) / 11 + (b * climb) / 4.5 + c);
  }
  return result;
}
