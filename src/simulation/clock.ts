/** The simulator has a single clock: every time in the model is in real seconds. */
export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Date and time in the plant, `t` seconds after the shift started at noon. */
export function formatClock(t: number) {
  return new Date(Date.UTC(2025, 0, 1, 12) + t * 1000).toISOString().slice(0, 19).replace("T", " ");
}

export const formatTime = (t: number) => formatClock(t).slice(11);

/** "45 s", "12 min" or "1 h 30 min". */
export function formatDuration(seconds: number) {
  if (seconds < MINUTE) return `${Math.ceil(seconds)} s`;
  const minutes = Math.ceil(seconds / MINUTE);
  const [h, min] = [Math.floor(minutes / 60), minutes % 60];
  return [h > 0 && `${h} h`, min > 0 && `${min} min`].filter(Boolean).join(" ");
}

/** Time since an event, as h:mm:ss. */
export function formatElapsed(seconds: number) {
  const t = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(t / HOUR)}:${two(Math.floor((t % HOUR) / MINUTE))}:${two(t % MINUTE)}`;
}
