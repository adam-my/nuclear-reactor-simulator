import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Plant, ScenarioId } from "./plant";
import type { RodSet } from "./reactor";

const TICK = 100; // ms

export type Act = (command: (plant: Plant) => void) => void;
/** Starts a scenario over. Keeps the present control rods unless others are given. */
export type Start = (scenario: ScenarioId, rodSet?: RodSet) => void;

function beep(context: AudioContext, frequency: number) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "square";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.03, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);
  osc.connect(gain).connect(context.destination);
  osc.start();
  osc.stop(context.currentTime + 0.15);
}

/** The plant is mutated in place, so every change must go through `act` to trigger a render. */
export function useSimulation() {
  const [plant, setPlant] = useState(() => new Plant("standby"));
  const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(true);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      // A throttled background tab must not cause a giant jump.
      const elapsed = Math.min(1, (now - last) / 1000);
      last = now;
      if (speed === 0) return;
      // Give the operator time to react when something goes wrong.
      if (plant.advanceUntilAlert(elapsed * speed)) setSpeed(1);
      refresh();
    }, TICK);
    return () => clearInterval(timer);
  }, [plant, speed]);

  // Browsers only allow audio after the first interaction.
  useEffect(() => {
    const unlock = () => (audio.current ??= new AudioContext());
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (!sound || speed === 0) return;
    let beat = 0;
    const timer = setInterval(() => {
      beat++;
      const level = plant.meltdown ? null : plant.buzzer;
      if (!audio.current || !level) return;
      if (level === "error") beep(audio.current, 880);
      else if (beat % 3 === 0) beep(audio.current, 440);
    }, 700);
    return () => clearInterval(timer);
  }, [plant, sound, speed]);

  const act = useCallback<Act>((command) => {
    if (!plant.meltdown) command(plant);
    refresh();
  }, [plant]);

  const start = useCallback<Start>((scenario, rodSet) => {
    setPlant((old) => {
      const next = new Plant(scenario, rodSet ?? old.rodSet);
      next.autoProtection = old.autoProtection;
      next.randomEvents = old.randomEvents;
      return next;
    });
    setSpeed(1);
  }, []);

  return { plant, act, start, speed, setSpeed, sound, setSound };
}
