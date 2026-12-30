import { type Mission, MISSIONS } from "@/simulation/missions";
import { type ScenarioId, SCENARIOS } from "@/simulation/plant";
import { Stars } from "./coach";
import type { Progress } from "@/simulation/progress";

const LEVELS: { title: string; text: string; scenarios: ScenarioId[] }[] = [
  { title: "Challenges", text: "For trained operators. Every control works, and a checklist helps.", scenarios: ["split", "xenon", "leak", "tube"] },
  { title: "Free play", text: "No stars to earn. Do what you like, break what you like.", scenarios: ["standby", "power", "blackout"] },
];

type Props = {
  progress: Progress;
  onMission: (mission: Mission) => void;
  onScenario: (scenario: ScenarioId) => void;
  /** Back to the running plant, if there is one worth going back to. */
  onClose: (() => void) | null;
};

export default function Menu({ progress, onMission, onScenario, onClose }: Props) {
  const next = MISSIONS.find((m) => !progress[m.id]);
  const earned = MISSIONS.reduce((total, m) => total + (progress[m.id] ?? 0), 0);
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-10" role="dialog" aria-label="Menu">
      <div className="bg-[#777777] border-2 border-[outset] border-black p-6 w-[1180px] fit">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-4xl">Reactor Control</h1>
            <p className="mt-1">You run a nuclear power plant. New here? Start with mission 1: it takes four minutes, and you need no knowledge at all.</p>
          </div>
          {onClose && <button className="btn !px-3" onClick={onClose}>Back to the plant</button>}
        </div>
        <div className="flex gap-6 mt-5">
          <div className="flex-[3]">
            <p className="flex justify-between text-xl mb-2"><span>Operator course</span><span className="text-base">{earned} of {3 * MISSIONS.length} stars</span></p>
            {MISSIONS.map((m, i) => (
              <button key={m.id} className={`btn w-full !px-3 !py-2 mb-2 flex items-center gap-4 text-left ${m === next ? "spot" : ""}`} onClick={() => onMission(m)}>
                <span className="scrn text-lime w-11 h-11 flex items-center justify-center text-xl shrink-0">{i + 1}</span>
                <span className="flex-1 leading-5">
                  <span className="font-bold">{m.title}</span> <span className="text-sm">({m.minutes} min)</span><br />
                  {m.summary}<br />
                  <span className="text-sm">You learn: {m.teaches}</span>
                </span>
                <span className="scrn px-2 py-1"><Stars earned={progress[m.id] ?? 0} /></span>
              </button>
            ))}
          </div>
          <div className="flex-[2]">
            {LEVELS.map(({ title, text, scenarios }) => (
              <div key={title} className="mb-5">
                <p className="text-xl">{title}</p>
                <p className="text-sm mb-2">{text}</p>
                {SCENARIOS.filter((s) => scenarios.includes(s.id)).map((s) => (
                  <button key={s.id} className="btn w-full !px-3 !py-1.5 mb-1 text-left leading-5" onClick={() => onScenario(s.id)}>
                    <span className="font-bold">{s.label}</span><br /><span className="text-sm">{s.help}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
