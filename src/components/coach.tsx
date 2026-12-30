import Terms from "@/components/term";
import { guide } from "@/simulation/guide";
import type { ControlId, ReadoutId, Training } from "@/simulation/missions";
import type { Plant } from "@/simulation/plant";
import { createContext, type ReactNode, useContext } from "react";

const READOUTS: readonly string[] = ["mwe", "mwth", "tavg", "alarms", "Guide"] satisfies ReadoutId[];

/** The mission being played, or null in free play, where everything works. */
export const CoachContext = createContext<Training | null>(null);

/** Gives a control the look and behaviour that fits the present task: locked, lit up or normal. */
export function useCoach() {
  const training = useContext(CoachContext);
  return (id: ControlId | ReadoutId, className = "") => {
    if (!training) return { className };
    const { mission, task, explaining, over } = training;
    const locked = !READOUTS.includes(id) && !(mission.controls as readonly string[]).includes(id);
    const spot = !over && !explaining && task.spot.includes(id);
    return { className: `${className} ${locked ? "locked" : ""} ${spot ? "spot" : ""}`, inert: locked };
  };
}

/** Earned stars filled, the others hollow. */
export function Stars({ earned, total = 3 }: { earned: number; total?: number }) {
  return (
    <span className="whitespace-nowrap" role="img" aria-label={`${earned} of ${total} stars`}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} viewBox="0 0 20 20" className="inline w-5 h-5 mx-px align-[-4px]">
          <path d="M10 1.5 12.6 7.2 18.8 7.9 14.2 12.1 15.5 18.3 10 15.2 4.5 18.3 5.8 12.1 1.2 7.9 7.4 7.2Z" fill={i < earned ? "yellow" : "none"} stroke="yellow" strokeWidth={1.2} />
        </svg>
      ))}
    </span>
  );
}

function Strip({ heading, right, children }: { heading: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="scrn flex-1 h-16 px-3 flex items-center gap-3 text-white" role="status">
      <div className="flex-1 text-[15px] leading-[18px]" data-task>
        <p className="text-lime">{heading}</p>
        {children}
      </div>
      {right}
    </div>
  );
}

const BUTTON = "btn bg-[#777777] text-black !px-3 !py-2 whitespace-nowrap";

type Props = { plant: Plant; training: Training | null; onAnswer: (choice: number) => void; onNext: () => void };

/** Always on the screen: what to do now, whichever tab is open. */
export default function TaskStrip({ plant, training, onAnswer, onNext }: Props) {
  if (!training) {
    const { title, steps } = guide(plant);
    const open = steps.findIndex((s) => !s.done);
    if (open < 0) return <Strip heading={title}>Every step is done. The plant is yours: try something, or pick a mission from the menu.</Strip>;
    return (
      <Strip heading={`${title}, ${open + 1} of ${steps.length}: ${steps[open].title}`}>
        <p className="text-yellow"><Terms>{steps[open].how}</Terms></p>
      </Strip>
    );
  }
  const { task, explaining, wrong, mission, index } = training;
  const heading = `${mission.title}, ${index + 1} of ${mission.tasks.length}: ${task.title}`;
  if (explaining && task.kind !== "read") {
    return (
      <Strip heading={wrong ? <span className="text-yellow">Not quite: {task.kind === "ask" && task.choices[task.answer].toLowerCase()}</span> : task.kind === "ask" ? "Right!" : `Done: ${task.title}`}
        right={<button className={`${BUTTON} spot`} onClick={onNext}>Next</button>}>
        <p><Terms>{task.why}</Terms></p>
      </Strip>
    );
  }
  return (
    <Strip heading={heading} right={
      task.kind === "ask" ? <div className="flex gap-2">{task.choices.map((c, i) => <button key={c} className={BUTTON} onClick={() => onAnswer(i)}>{c}</button>)}</div>
        : task.kind === "read" ? <button className={`${BUTTON} spot`} onClick={onNext}>Next</button>
          : <Stars earned={1 + training.lost.filter((l) => !l).length} />
    }>
      <p className="text-yellow"><Terms>{task.text}</Terms></p>
    </Strip>
  );
}
