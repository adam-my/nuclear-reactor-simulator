import { BoronMode, Plant } from "@/simulation/plant";
import { FASTEST_RAMP, SYNC_RPM } from "@/simulation/turbine";
import { Act } from "@/simulation/use-simulation";
import Checkbox from "./checkbox";
import Slider from "./slider";

/** Load change per second. The EPR is designed for 5% per minute above half load and 2.5% below. */
const RAMPS = [
  { ramp: 0.025 / 60, label: "2.5%" },
  { ramp: 0.05 / 60, label: "5%" },
  { ramp: 0.1 / 60, label: "10%" },
  { ramp: FASTEST_RAMP, label: "Step" },
];

const BORON_MODES: { id: BoronMode; label: string; help: string }[] = [
  { id: "auto", label: "Auto", help: "Dilute or borate whenever the rods drift away from where they belong at this power, for example because of xenon." },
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
        <div className="flex items-center justify-between">
          <p data-tip="Electric power the turbine should make, in % of the rated output. The steam valves open or close at the chosen rate until it is reached.">
            Turbine load {turbine.breaker ? `(now ${Math.round(turbine.setpoint * 100)}%)` : ""}
          </p>
          <div className="flex gap-1 items-center text-sm" data-tip="How much the load may change per minute. The EPR is designed for 5% per minute above half load, 2.5% below, and steps of 10%.">
            <span>Per min</span>
            {RAMPS.map((r) => (
              <button key={r.label} className={`btn narrow !px-1.5 !py-0 ${turbine.ramp === r.ramp ? "selected" : ""}`} onClick={() => act((p) => { p.turbine.ramp = r.ramp; })}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="btn narrow whitespace-nowrap text-darkred"
            data-tip="Shut the turbine off and disconnect the generator"
            disabled={turbine.tripped}
            onClick={() => act((p) => p.tripTurbine())}
          >
            Trip
          </button>
          <button
            className={`btn narrow whitespace-nowrap ${plant.remoteDispatch ? "selected" : ""}`}
            data-tip="Let the grid operator set the load, so that output follows demand. Moving the slider takes it back."
            onClick={() => act((p) => { p.remoteDispatch = true; })}
          >
            Follow grid
          </button>
          <Slider
            horizontal
            ariaLabel="Turbine load"
            min={0}
            max={100}
            value={Math.round(turbine.target * 100)}
            onChange={(v) => act((p) => p.setLoad(v / 100))}
            disabled={turbine.tripped}
          />
          <div className="scrn text-lime w-14 h-10 shrink-0 flex items-center justify-center">{Math.round(turbine.target * 100)}%</div>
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
            data-tip="Disconnect the generator from the grid. It then only powers the plant itself (house load). With automatic rods the reactor survives this at any power."
            disabled={!turbine.breaker}
            onClick={() => act((p) => p.disconnectGrid())}
          >
            Drop
          </button>
        </div>
      </div>
      <div className="inset-panel !p-2 flex flex-col gap-1">
        <p className="flex justify-between" data-tip="Boron in the primary water absorbs neutrons evenly across the core. Use it for slow changes such as xenon, and the rods for quick ones.">
          <span>Boron{plant.boronMode === "auto" && plant.boronAction !== "hold" ? ` (${plant.boronAction})` : ""}</span><span>{Math.round(plant.reactor.boron)} ppm</span>
        </p>
        <div className="flex gap-1">
          {BORON_MODES.map((m) => (
            <button key={m.id} data-tip={m.help} className={`btn narrow !px-1.5 ${plant.boronMode === m.id ? "selected" : ""}`} onClick={() => act((p) => { p.boronMode = m.id; })}>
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
