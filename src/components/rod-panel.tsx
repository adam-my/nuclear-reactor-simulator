import Terms from "@/components/term";
import { Plant } from "@/simulation/plant";
import { fullName } from "@/simulation/glossary";
import { Act } from "@/simulation/use-simulation";
import Slider from "./slider";

type Props = { plant: Plant; act: Act };

export default function RodPanel({ plant, act }: Props) {
  const { reactor } = plant;
  const locked = reactor.scrammed;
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
          <p className="mt-2">Control mode</p>
          <div className="flex justify-center gap-2 mt-2">
            <button className={`btn w-32 ${plant.linkedRods ? "selected" : ""}`} onClick={() => act((p) => { p.linkedRods = true; })}>
              Linked
            </button>
            <button className={`btn w-32 ${plant.linkedRods ? "" : "selected"}`} onClick={() => act((p) => { p.linkedRods = false; })}>
              Independent
            </button>
          </div>
        </div>
        <div className="flex flex-col inset-panel w-28">
          <p className="text-center mb-2">Rod presets</p>
          {[25, 33, 50, 67, 75].map((p) => (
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
