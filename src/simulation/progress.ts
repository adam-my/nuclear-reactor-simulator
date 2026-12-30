import { useSyncExternalStore } from "react";

/** Most stars earned so far, by mission. */
export type Progress = Readonly<Record<string, number>>;

const KEY = "reactor-control.stars";
const NONE: Progress = {};
let progress: Progress | null = null;
const listeners = new Set<() => void>();

/** Browsers refuse access to storage in some privacy modes. The stars then last until the page is closed. */
function storage() {
  try {
    return window.localStorage;
  } catch (e) {
    if (e instanceof DOMException && e.name === "SecurityError") return null;
    throw e;
  }
}

function read(): Progress {
  if (progress) return progress;
  const text = storage()?.getItem(KEY);
  let stored: unknown = null;
  try {
    stored = text ? JSON.parse(text) : null;
  } catch (e) {
    // Damaged by something else: start again rather than show stars that nobody earned.
    if (!(e instanceof SyntaxError)) throw e;
  }
  progress = stored && typeof stored === "object"
    ? Object.fromEntries(Object.entries(stored).filter(([, stars]) => [1, 2, 3].includes(stars as number))) as Progress : NONE;
  return progress;
}

export function saveStars(mission: string, stars: number) {
  const before = read();
  if ((before[mission] ?? 0) >= stars) return;
  progress = { ...before, [mission]: stars };
  storage()?.setItem(KEY, JSON.stringify(progress));
  for (const listener of listeners) listener();
}

export function useProgress() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => NONE,
  );
}
