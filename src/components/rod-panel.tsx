import Terms from "@/components/term";
import { MIN_AUTO_POWER, temperatureProgram } from "@/simulation/control";
import { Plant, RodMode } from "@/simulation/plant";
import { TOTAL_STEAM } from "@/simulation/steam-generator";
import { fullName } from "@/simulation/glossary";
import { Act } from "@/simulation/use-simulation";
import Slider from "./slider";

const MODES: { id: RodMode; label: string; help: string }[] = [
  { id: "auto", label: "Auto", help: "The rods follow the turbine load: they keep the mean coolant temperature on target. Needs more than 15% reactor power. Moving a rod by hand switches this off." },
  { id: "linked", label: "Linked", help: "You move all three groups together." },
  { id: "independent", label: "Independent", help: "You move each group on its own." },
];

type Props = { plant: Plant; act: Act };

export default function RodPanel({ plant, act }: Props) {
  const { reactor } = plant;
  const locked = reactor.scrammed;
  const load = plant.turbine.steamFlow / TOTAL_STEAM;
  // At low load the bypass sets the temperature and the rods hold the power.
  const target = load < MIN_AUTO_POWER ? "" : ` / ${temperatureProgram(load).toFixed(1)}`;
  return (
    <div className="flex flex-col">
      <div className="flex gap-4">
        <div className="flex flex-col inset-panel">
          <div className="flex items-end">
            <div className="flex flex-col items-end justify-between text-sm whitespace-nowrap" style={{ height: '160px' }}>
              {[0, 25, 50, 75, 100].map((p) => <div key={p}>{p}% &mdash; </div>)}
            </div>
            {[0, 1, 2].map((bank) => {
              const insertion = Math.round(reactor.targets[bank] * 100);
              return (
                <Slider
                  key={bank}
                  label={<Terms>{`G${bank + 1}: ${insertion}%`}</Terms>}
                  min={0}
                  max={100}
                  // Knob down = rods down, matching the scale on the left
                  value={100 - insertion}
                  onChange={(v) => act((p) => p.setRodTarget(bank, 1 - v / 100))}
                  disabled={locked}
                />
              );
            })}
          </div>
          <p className="mt-2 flex justify-between" data-tip="Mean coolant temperature, and the target for this turbine load. The EPR keeps it constant above 60% load. Below 25% the bypass valves set it.">
            <span>Control mode</span>
            <span><Terms>{`Tavg ${plant.coolantTemp.toFixed(1)}${target} K`}</Terms></span>
          </p>
          <div className="flex justify-center gap-2 mt-2">
            {MODES.map((m) => (
              <button key={m.id} data-tip={m.help} className={`btn !px-3 ${plant.rodMode === m.id ? "selected" : ""}`} onClick={() => act((p) => p.setRodMode(m.id))}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col inset-panel w-28">
          <p className="text-center mb-2">Rod presets</p>
          {[25, 33, 50, 60, 62].map((p) => (
            <button
              key={p}
              className="btn mb-1 w-full"
              disabled={locked}
              onClick={() => act((plant) => plant.setAllRods(p / 100))}
            >
              {p}%
            </button>
          ))}
        </div>
      </div>
      <button data-tip={fullName("SCRAM")} className="btn w-full text-darkred mt-4 font-bold text-xl flex-1" onClick={() => act((p) => p.scram())}>SCRAM</button>
    </div>
  );
}
