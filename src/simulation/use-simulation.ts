import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { type Mission, Training } from "./missions";
import { Plant, ScenarioId } from "./plant";
import type { RodSet } from "./reactor";
import { saveStars } from "./progress";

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

/**
 * The plant is mutated in place, so every change must go through `act` to trigger a render.
 * @param display the tab that the operator has open  @param menu the menu covers the control room, so time stands still
 */
export function useSimulation(display: string, menu: boolean) {
  const [plant, setPlant] = useState(() => new Plant("standby"));
  const [training, setTraining] = useState<Training | null>(null);
  const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(true);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const audio = useRef<AudioContext | null>(null);
  const halted = speed === 0 || menu || !!training?.over;

  useEffect(() => {
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      // A throttled background tab must not cause a giant jump.
      const elapsed = Math.min(1, (now - last) / 1000);
      last = now;
      if (halted) return;
      // Give the operator time to react when something goes wrong.
      if (plant.advanceUntilAlert(elapsed * speed)) setSpeed(1);
      refresh();
    }, TICK);
    return () => clearInterval(timer);
  }, [plant, speed, halted]);

  // After every render, because both the plant and the open tab can complete a task.
  useEffect(() => {
    if (!training?.observe(plant, { display })) return;
    if (training.explaining) {
      setSpeed((s) => Math.min(s, 1));
      if (sound && audio.current) beep(audio.current, 1320);
    }
    refresh();
  });

  // Browsers only allow audio after the first interaction.
  useEffect(() => {
    const unlock = () => (audio.current ??= new AudioContext());
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (!sound || halted) return;
    let beat = 0;
    const timer = setInterval(() => {
      beat++;
      const level = plant.meltdown ? null : plant.buzzer;
      if (!audio.current || !level) return;
      if (level === "error") beep(audio.current, 880);
      else if (beat % 3 === 0) beep(audio.current, 440);
    }, 700);
    return () => clearInterval(timer);
  }, [plant, sound, halted]);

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
    setTraining(null);
    setSpeed(1);
  }, []);

  const begin = useCallback((mission: Mission) => {
    const next = new Plant(mission.scenario);
    mission.setup?.(next);
    setPlant(next);
    setTraining(new Training(mission));
    setSpeed(1);
  }, []);

  const answer = (choice: number) => {
    training?.answer(choice);
    refresh();
  };

  const next = () => {
    training?.next();
    if (training?.finished) saveStars(training.mission.id, training.stars);
    refresh();
  };

  /** Goes on without a mission, in the plant as it is. */
  const leave = () => setTraining(null);

  return { plant, act, start, training, begin, answer, next, leave, speed, setSpeed, sound, setSound };
}
