import { BoronMode, Plant } from "@/simulation/plant";
import { SYNC_RPM } from "@/simulation/turbine";
import { Act } from "@/simulation/use-simulation";
import Checkbox from "./checkbox";
import Slider from "./slider";

const BORON_MODES: { id: BoronMode; label: string; help: string }[] = [
  { id: "dilute", label: "Dilute", help: "Replace primary water with pure water. Less boron absorbs fewer neutrons, so power rises. Keeps going until you press Hold." },
  { id: "hold", label: "Hold", help: "Keep the boron concentration as it is." },
  { id: "borate", label: "Borate", help: "Add boric acid. More boron absorbs more neutrons, so power falls. Keeps going until you press Hold." },
];

type Props = {
  plant: Plant;
  act: Act;
  sound: boolean;
  setSound: (on: boolean) => void;
};

export default function TurbinePanel({ plant, act, sound, setSound }: Props) {
  const { turbine } = plant;
  return (
    <div className="flex mt-4 gap-2">
      <div className="inset-panel !p-2 flex-1 flex flex-col gap-1">
        <p data-tip="How far the steam valve of the turbine is open">Turbine governor</p>
        <div className="flex items-center gap-5">
          <button
            className="btn narrow whitespace-nowrap text-darkred"
            data-tip="Shut the turbine off and disconnect the generator"
            disabled={turbine.tripped}
            onClick={() => act((p) => p.tripTurbine())}
          >
            Trip turbine
          </button>
          <Slider
            horizontal
            ariaLabel="Turbine governor"
            min={0}
            max={100}
            value={Math.round(turbine.demand * 100)}
            onChange={(v) => act((p) => p.setGovernor(v / 100))}
            disabled={turbine.tripped}
          />
          <div className="scrn text-lime w-16 h-10 flex items-center justify-center">{Math.round(turbine.demand * 100)}%</div>
        </div>
      </div>
      <div className="inset-panel !p-2 flex flex-col gap-1">
        <p>Grid connection</p>
        <div className="flex gap-1">
          <button
            className="btn narrow"
            data-tip={`Connect the generator to the grid. Needs ${SYNC_RPM} rpm and matching phase, see the Grid tab.`}
            disabled={turbine.breaker}
            onClick={() => act((p) => p.connectGrid())}
          >
            Sync
          </button>
          <button
            className="btn narrow text-darkred"
            data-tip="Disconnect the generator from the grid. At high power the turbine then overspeeds and trips."
            disabled={!turbine.breaker}
            onClick={() => act((p) => p.disconnectGrid())}
          >
            Drop
          </button>
        </div>
      </div>
      <div className="inset-panel !p-2 flex flex-col gap-1">
        <p className="flex justify-between" data-tip="Boron in the primary water absorbs neutrons evenly across the core. Use it for slow changes such as xenon, and the rods for quick ones.">
          <span>Boron</span><span>{Math.round(plant.reactor.boron)} ppm</span>
        </p>
        <div className="flex gap-1">
          {BORON_MODES.map((m) => (
            <button key={m.id} data-tip={m.help} className={`btn narrow ${plant.boronMode === m.id ? "selected" : ""}`} onClick={() => act((p) => { p.boronMode = m.id; })}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="inset-panel !p-2 w-40 flex flex-col justify-between text-sm">
        <div data-tip="SCRAM automatically when a safety limit is crossed. Turn it off at your own risk.">
          <Checkbox label="Auto protection" checked={plant.autoProtection} onChange={(on) => act((p) => { p.autoProtection = on; })} />
        </div>
        <div data-tip="Equipment breaks and the weather changes while you are on the grid.">
          <Checkbox label="Random events" checked={plant.randomEvents} onChange={(on) => act((p) => { p.randomEvents = on; })} />
        </div>
        <Checkbox label="Alarm sound" checked={sound} onChange={setSound} />
      </div>
    </div>
  );
}
