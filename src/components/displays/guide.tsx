import Terms from "@/components/term";
import { CoachContext } from "@/components/coach";
import { guide, type GuideStep } from "@/simulation/guide";
import type { Training } from "@/simulation/missions";
import { Plant } from "@/simulation/plant";
import { useContext, useState } from "react";

const ABBREVIATIONS = [
  "RCP: reactor coolant pump",
  "FWV: feedwater valve",
  "ACP: auxiliary coolant pump",
  "MFWP: main feedwater pump",
  "MSIV: main steam isolation valve",
  "EFWP: emergency feedwater pump",
  "MSB: main steam bypass (automatic)",
  "CWP: circulating water pump",
  "MSRT: main steam relief train",
  "EDG: diesel generator (powers ACP, EFWP)",
  "P1 to P5: control rod banks",
  "AO: axial offset, top against bottom",
];

const ACCIDENT_ABBREVIATIONS = [
  "SI: safety injection",
  "MHSI: medium head injection, below 85 bar",
  "LHSI: low head injection, below 20 bar",
  "RHR: residual heat removal",
  "IRWST: water tank in the containment",
  "EBS: extra borating system",
  "MSRT: main steam relief train",
  "MSB: main steam bypass (automatic)",
  "EFWP: emergency feedwater pump",
  "PSV: pressurizer safety valve",
  "CHRS: containment heat removal (spray)",
  "RCP: reactor coolant pump",
];

/** The tasks so far, to read again. Explanations of the open one would give the answer away. */
function missionSteps({ mission, index, explaining }: Training): { title: string; steps: GuideStep[] } {
  const steps = mission.tasks.map((t, i) => {
    const done = i < index || (i === index && explaining);
    return { title: t.title, how: i <= index ? t.text : "Comes later.", why: done && t.kind !== "read" ? t.why : "", done };
  });
  return { title: mission.title, steps };
}

export default function Guide({ plant }: { plant: Plant }) {
  const training = useContext(CoachContext);
  const { title, steps } = training ? missionSteps(training) : guide(plant);
  const open = steps.findIndex((s) => !s.done);
  const [picked, setPicked] = useState<number | null>(null);
  const current = picked ?? (open < 0 ? steps.length - 1 : open);
  const step = steps[current];

  return (
    <div className="scrn h-full flex text-white">
      <div className="w-72 p-3 flex flex-col gap-1 border-r border-dotted border-[#888]">
        <p className="mb-1">{title}</p>
        {steps.map((s, i) => (
          <button
            key={s.title}
            onClick={() => setPicked(i === picked ? null : i)}
            className={`text-left text-sm px-2 py-1.5 border border-dotted cursor-pointer ${i === current ? "border-white" : "border-transparent"} ${s.done ? "text-lime" : i === open ? "text-yellow" : "text-[#999]"}`}
          >
            [{s.done ? "X" : i === open ? ">" : " "}] {i + 1}. {s.title}
          </button>
        ))}
      </div>
      <div className="flex-1 p-4 flex flex-col gap-2">
        <p className="text-lg">{step.title}</p>
        <p className="text-sm text-yellow"><Terms>{step.how}</Terms></p>
        <p className="text-sm"><Terms>{step.why}</Terms></p>
        <div className="mt-auto text-xs text-[#ccc] leading-4 grid grid-cols-2 gap-x-4">
          {(plant.scenario === "leak" || plant.scenario === "tube" ? ACCIDENT_ABBREVIATIONS : ABBREVIATIONS).map((text) => <p key={text}><Terms>{text}</Terms></p>)}
        </div>
      </div>
    </div>
  );
}
