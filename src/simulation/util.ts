export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

export const approach = (value: number, target: number, maxStep: number) =>
  value + clamp(target - value, -maxStep, maxStep);

/** First-order lag towards `target` with time constant `tau`. */
export const lag = (value: number, target: number, tau: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-dt / tau));
