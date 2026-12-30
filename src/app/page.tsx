'use client';

import Terms from "@/components/term";
import TaskStrip, { CoachContext, useCoach } from "@/components/coach";
import CoreMap from "@/components/core-map";
import Debrief from "@/components/debrief";
import Core from "@/components/displays/core";
import FlowDiagram from "@/components/displays/flow-diagram";
import Grid from "@/components/displays/grid";
import Guide from "@/components/displays/guide";
import Instructor from "@/components/displays/instructor";
import Overview from "@/components/displays/overview";
import Primary from "@/components/displays/primary";
import ReactivityBalance from "@/components/displays/reactivity";
import Safety from "@/components/displays/safety";
import Trends from "@/components/displays/trends";
import EventLog from "@/components/event-log";
import Menu from "@/components/menu";
import { useProgress } from "@/simulation/progress";
import RodIndicator from "@/components/rod-indicator";
import RodPanel from "@/components/rod-panel";
import StatusMatrix from "@/components/status-matrix";
import SwitchPanel from "@/components/switch-panel";
import Tooltip from "@/components/tooltip";
import TurbinePanel from "@/components/turbine-panel";
import { formatClock, formatTime } from "@/simulation/clock";
import type { ControlId, Mission } from "@/simulation/missions";
import { Plant, ScenarioId, SCENARIOS } from "@/simulation/plant";
import { RATED_THERMAL } from "@/simulation/epr";
import { ROD_BANKS } from "@/simulation/reactor";
import { useSimulation } from "@/simulation/use-simulation";
import { type ReactNode, useState } from "react";

const DISPLAYS = [
  { label: "Guide", component: Guide },
  { label: "Overview", component: Overview },
  { label: "Flow", component: FlowDiagram },
  { label: "Core", component: Core },
  { label: "Primary", component: Primary },
  { label: "Trends", component: Trends },
  { label: "Reactivity", component: ReactivityBalance },
  { label: "Grid", component: Grid },
  { label: "Safety", component: Safety },
  { label: "Instructor", component: Instructor },
];

const SPEEDS = [0, 1, 10, 60, 600];
const TONES = { good: "text-lime", warn: "text-yellow", bad: "text-red" };

const tab = (label: string) => DISPLAYS.findIndex((d) => d.label === label);

export default function Home() {
  const [display, setDisplay] = useState(tab("Guide"));
  /** "first" until something has been started: then there is no plant to go back to. */
  const [menu, setMenu] = useState<"first" | "open" | null>("first");
  const { plant, act, start, training, begin, answer, next, leave, ...clock } = useSimulation(DISPLAYS[display].label, menu !== null);
  const progress = useProgress();

  const play = (mission: Mission) => {
    begin(mission);
    setDisplay(tab("Overview"));
    setMenu(null);
  };
  const explore = (scenario: ScenarioId) => {
    start(scenario);
    setDisplay(tab("Guide"));
    setMenu(null);
  };

  return (
    <CoachContext value={training}>
      <ControlRoom {...{ plant, act, start, display, setDisplay }} {...clock} onMenu={() => setMenu("open")}
        covered={menu !== null || !!training?.over || plant.meltdown}
        strip={<TaskStrip plant={plant} training={training} onAnswer={answer} onNext={next} />} />
      {menu ? <Menu progress={progress} onMission={play} onScenario={explore} onClose={menu === "open" ? () => setMenu(null) : null} />
        : training?.over ? <Debrief training={training} onMission={play} onMenu={() => setMenu("open")} onStay={leave} />
          : plant.meltdown && <Meltdown plant={plant} onScenario={explore} onMenu={() => setMenu("open")} />}
      <Tooltip />
    </CoachContext>
  );
}

function Meltdown({ plant, onScenario, onMenu }: { plant: Plant; onScenario: (s: ScenarioId) => void; onMenu: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-10" role="alertdialog" aria-label="Core meltdown">
      <div className="bg-[#777777] border-2 border-[outset] border-black p-6 w-[480px] text-center fit">
        <p className="scrn text-red text-3xl p-4">CORE MELTDOWN</p>
        <p className="mt-4">
          The fuel reached {Math.round(plant.reactor.peakFuelTemp)} K at {formatClock(plant.time)}.
          Even a shut down core makes decay heat. If nothing carries it away, it melts.
        </p>
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button className="btn !px-1" onClick={() => onScenario(plant.scenario)}>Try again</button>
          <button className="btn !px-1" onClick={onMenu}>Menu</button>
        </div>
      </div>
    </div>
  );
}

type Simulation = ReturnType<typeof useSimulation>;
type RoomProps = Pick<Simulation, "plant" | "act" | "start" | "speed" | "setSpeed" | "sound" | "setSound"> & {
  display: number;
  setDisplay: (display: number) => void;
  onMenu: () => void;
  /** Something lies on top, so nothing here may take clicks or keys. */
  covered: boolean;
  strip: ReactNode;
};

function ControlRoom({ plant, act, start, speed, setSpeed, sound, setSound, display, setDisplay, onMenu, covered, strip }: RoomProps) {
  const [range, setRange] = useState(0);
  const coach = useCoach();
  const Display = DISPLAYS[display].component;
  const status = plant.statusText;
  const { reactor } = plant;

  return (
    <main className="control-room mx-auto" inert={covered}>
      <div className="flex justify-between items-center w-full gap-4">
        <button className="btn !px-3" data-tip={`Missions, challenges and free play. Now: ${SCENARIOS.find((s) => s.id === plant.scenario)?.label}`} onClick={onMenu}>Menu</button>
        <div className={`scrn p-4 w-44 text-center ${TONES[status.tone]}`}>{status.text}</div>
        {strip}
        <div className="flex items-center gap-4">
          <div {...coach("clock", "flex")} data-tip="1x is real time. The clock goes back to 1x when something goes wrong.">
            {SPEEDS.map((s) => (
              <button key={s} className={`btn !px-3 ${speed === s ? "selected" : ""}`} onClick={() => setSpeed(s)}>
                {s === 0 ? "Pause" : `${s}x`}
              </button>
            ))}
          </div>
          <div className="scrn p-4 w-24 shrink-0 text-center text-lime whitespace-nowrap" data-tip="Time in the plant">{formatTime(plant.time)}</div>
          <div {...coach("mwe", "scrn p-4 w-28 text-center text-lime font-bold whitespace-nowrap")}><Terms>{`${Math.round(plant.electricPower)} MWe`}</Terms></div>
          <div
            {...coach("mwth", "scrn p-4 w-32 text-center text-red font-bold whitespace-nowrap")}
            data-tip={`Thermal power: heat produced by the reactor\nRated capacity: ${RATED_THERMAL} MWth\nNow at ${Math.round((reactor.thermalPower / RATED_THERMAL) * 100)}%`}
          >
            {Math.round(reactor.thermalPower)} MWth
          </div>
        </div>
      </div>

      <div className="flex justify-between items-stretch mt-4">
        <div className="flex flex-col">
          <div {...coach("alarms")}><StatusMatrix cells={plant.alarms()} columns={4} /></div>
          <EventLog entries={plant.log} />
          <div className="grid grid-cols-2 mt-2 gap-1">
            <button className="btn !px-1" onClick={() => act((p) => p.clearLog())}>Clear log</button>
            <button {...coach("silence", "btn !px-1")} onClick={() => act((p) => p.silence("warning"))}>Silence warnings</button>
            <button {...coach("silence", "btn !px-1")} onClick={() => act((p) => p.silence("all"))}>Silence all</button>
            <button
              {...coach("reset", `btn !px-1 ${reactor.scrammed || plant.turbine.tripped ? "text-darkred" : ""}`)}
              data-tip="Reset reactor and turbine trips once their cause is gone"
              onClick={() => act((p) => p.reset())}
            >
              Reset trips
            </button>
          </div>
        </div>

        <div className="flex flex-col w-[910px]">
          <div className="flex">
            <RodPanel plant={plant} act={act} />
            <SwitchPanel plant={plant} act={act} />
          </div>
          <div className="mt-4 h-80">
            <Display plant={plant} act={act} start={start} range={range} setRange={setRange} />
          </div>
          <div className="flex mt-4 w-full gap-1">
            {DISPLAYS.map((d, i) => (
              <button key={d.label} {...coach(d.label as ControlId, `btn w-20 !px-0 flex-1 text-[15px] ${i === display ? "selected" : ""} ${d.component === Safety && plant.needsDiagnosis ? "text-darkred" : ""}`)} onClick={() => setDisplay(i)}>
                {d.label}
              </button>
            ))}
          </div>
          <TurbinePanel plant={plant} act={act} sound={sound} setSound={setSound} />
        </div>

        <div className="flex flex-col">
          <div className="scrn p-4 flex justify-evenly mb-4">
            {ROD_BANKS.map(({ name }, bank) => (
              <RodIndicator
                key={name}
                label={name}
                targetValue={Math.round(reactor.targets[bank] * 20)}
                currentValues={reactor.rods[bank].map((p) => Math.round(p * 20))}
              />
            ))}
          </div>
          <CoreMap plant={plant} />
        </div>
      </div>
    </main>
  );
}
