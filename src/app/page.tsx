'use client';

import Terms from "@/components/term";
import CoreMap from "@/components/core-map";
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
import RodIndicator from "@/components/rod-indicator";
import RodPanel from "@/components/rod-panel";
import StatusMatrix from "@/components/status-matrix";
import SwitchPanel from "@/components/switch-panel";
import Tooltip from "@/components/tooltip";
import TurbinePanel from "@/components/turbine-panel";
import { formatClock, formatTime } from "@/simulation/clock";
import { SCENARIOS } from "@/simulation/plant";
import { RATED_THERMAL } from "@/simulation/epr";
import { ROD_BANKS } from "@/simulation/reactor";
import { useSimulation } from "@/simulation/use-simulation";
import { useState } from "react";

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

export default function Home() {
  const { plant, act, start, speed, setSpeed, sound, setSound } = useSimulation();
  const [display, setDisplay] = useState(0);
  const [range, setRange] = useState(0);
  const Display = DISPLAYS[display].component;
  const status = plant.statusText;
  const { reactor } = plant;

  return (
    <>
    <main className="control-room mx-auto">
      <div className="flex justify-between items-center w-full gap-4">
        <div className="flex items-center gap-4">
          <div className={`scrn p-4 w-44 text-center ${TONES[status.tone]}`}>{status.text}</div>
          <div className="flex">
            {SCENARIOS.map((s) => (
              <button key={s.id} className="btn !px-3" data-tip={`Start over. ${s.help}`} onClick={() => start(s.id)}>{s.label}</button>
            ))}
          </div>
        </div>
        <h1 className="flex-1 text-center text-3xl">Reactor Control</h1>
        <div className="flex items-center gap-4">
          <div className="flex" data-tip="1x is real time. The clock goes back to 1x when something goes wrong.">
            {SPEEDS.map((s) => (
              <button key={s} className={`btn !px-3 ${speed === s ? "selected" : ""}`} onClick={() => setSpeed(s)}>
                {s === 0 ? "Pause" : `${s}x`}
              </button>
            ))}
          </div>
          <div className="scrn p-4 w-24 shrink-0 text-center text-lime whitespace-nowrap" data-tip="Time in the plant">{formatTime(plant.time)}</div>
          <div className="scrn p-4 w-28 text-center text-lime font-bold whitespace-nowrap"><Terms>{`${Math.round(plant.electricPower)} MWe`}</Terms></div>
          <div
            className="scrn p-4 w-32 text-center text-red font-bold whitespace-nowrap"
            data-tip={`Thermal power: heat produced by the reactor\nRated capacity: ${RATED_THERMAL} MWth\nNow at ${Math.round((reactor.thermalPower / RATED_THERMAL) * 100)}%`}
          >
            {Math.round(reactor.thermalPower)} MWth
          </div>
        </div>
      </div>

      <div className="flex justify-between items-stretch mt-4">
        <div className="flex flex-col">
          <StatusMatrix cells={plant.alarms()} columns={4} />
          <EventLog entries={plant.log} />
          <div className="grid grid-cols-2 mt-2 gap-1">
            <button className="btn !px-1" onClick={() => act((p) => p.clearLog())}>Clear log</button>
            <button className="btn !px-1" onClick={() => act((p) => p.silence("warning"))}>Silence warnings</button>
            <button className="btn !px-1" onClick={() => act((p) => p.silence("all"))}>Silence all</button>
            <button
              className={`btn !px-1 ${reactor.scrammed || plant.turbine.tripped ? "text-darkred" : ""}`}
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
              <button key={d.label} className={`btn w-20 !px-0 flex-1 text-[15px] ${i === display ? "selected" : ""} ${d.component === Safety && plant.needsDiagnosis ? "text-darkred" : ""}`} onClick={() => setDisplay(i)}>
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

      {plant.meltdown && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-10" role="alertdialog" aria-label="Core meltdown">
          <div className="bg-[#777777] border-2 border-[outset] border-black p-6 w-[480px] text-center">
            <p className="scrn text-red text-3xl p-4">CORE MELTDOWN</p>
            <p className="mt-4">
              The fuel reached {Math.round(reactor.peakFuelTemp)} K at {formatClock(plant.time)}.
              Even a shut down core makes decay heat. If nothing carries it away, it melts.
            </p>
            <div className="grid grid-cols-3 gap-2 mt-4">
              {SCENARIOS.map((s) => (
                <button key={s.id} className="btn !px-1" onClick={() => start(s.id)}>{s.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
    <Tooltip />
    </>
  );
}
