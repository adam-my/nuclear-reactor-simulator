import Terms from "@/components/term";
import { HEAVY_BANKS, MIN_AUTO_POWER, temperatureProgram } from "@/simulation/control";
import { Plant, RodMode } from "@/simulation/plant";
import { CONTROL_BANKS, ROD_BANKS } from "@/simulation/reactor";
import { TOTAL_STEAM } from "@/simulation/steam-generator";
import { Act } from "@/simulation/use-simulation";
import { useCoach } from "./coach";
import Slider from "./slider";

const MODES: { id: RodMode; label: string; help: string }[] = [
  { id: "auto", label: "Auto", help: "The rods hold the neutron flux below 25% load and the mean coolant temperature above. Needs more than 15% reactor power. Moving a rod by hand switches this off." },
  { id: "sequence", label: "Sequence", help: "You move all banks as one: P1 goes in first, and each bank follows when the one before is half way in." },
  { id: "bank", label: "Bank", help: "You move each bank on its own." },
];

const DRIVES = [
  { command: "withdraw", label: "Withdraw", help: "Pull the banks out in sequence until you press Stop. Power rises." },
  { command: "stop", label: "Stop", help: "Stop the rod drives where they are." },
  { command: "insert", label: "Insert", help: "Drive the banks in in sequence until you press Stop. Power falls." },
] as const;

const OFFSET_MODES = [
  { on: true, label: "Auto", help: "P3 to P5 keep the power evenly spread between the top and the bottom of the core." },
  { on: false, label: "Hand", help: "You keep the power evenly spread by moving P3 to P5, see the Core tab. P1 and P2 still hold the temperature." },
];

type Props = { plant: Plant; act: Act };

export default function RodPanel({ plant, act }: Props) {
  const { reactor } = plant;
  const locked = reactor.scrammed;
  const auto = plant.rodMode === "auto";
  const load = plant.turbine.steamFlow / TOTAL_STEAM;
  // At low load the bypass sets the temperature and the rods hold the power.
  const target = load < MIN_AUTO_POWER ? "" : ` / ${temperatureProgram(load).toFixed(1)}`;
  const demand = plant.rodDemand;
  const coach = useCoach();
  return (
    <div className="flex flex-col">
      <div className="flex gap-2">
        <div className="flex flex-col inset-panel !p-3">
          <div {...coach("rods", "flex items-end")}>
            <div className="flex flex-col items-end justify-between text-sm whitespace-nowrap" style={{ height: '160px' }}>
              {[0, 25, 50, 75, 100].map((p) => <div key={p}>{p}% &mdash;</div>)}
            </div>
            {CONTROL_BANKS.map((bank) => {
              const insertion = Math.round(demand[bank] * 100);
              const { name, clusters } = ROD_BANKS[bank];
              const mine = auto && !plant.offsetControl && (HEAVY_BANKS as readonly number[]).includes(bank);
              return (
                <div key={bank} data-tip={`Bank ${name}: ${clusters} ${plant.rodSet.isGrey(bank) ? "grey rod clusters. Some of their rods are plain steel, so they absorb about half as much as black ones and dent the power less." : "black rod clusters"}`}>
                  <Slider
                    label={<span className={mine ? "font-bold" : ""}>{name}: {insertion}</span>}
                    ariaLabel={`Bank ${name}`}
                    min={0}
                    max={100}
                    // Knob down = rods down, matching the scale on the left
                    value={100 - insertion}
                    onChange={(v) => act((p) => p.setRodTarget(bank, 1 - v / 100))}
                    disabled={locked}
                  />
                </div>
              );
            })}
          </div>
          <p {...coach("tavg", "mt-1 flex justify-between")} data-tip="Mean coolant temperature, and the target for this turbine load. The EPR keeps it constant above 60% load. Below 25% the bypass valves set it.">
            <span>Rod control</span>
            <span><Terms>{`Tavg ${plant.coolantTemp.toFixed(1)}${target} K`}</Terms></span>
          </p>
          <div {...coach("modes", "flex gap-2 mt-1")}>
            {MODES.map((m) => (
              <button key={m.id} data-tip={m.help} className={`btn flex-1 !px-2 !py-2 ${plant.rodMode === m.id ? "selected" : ""}`} onClick={() => act((p) => p.setRodMode(m.id))}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col inset-panel !p-2 w-26">
          <div {...coach("drives")}>
            <p className="text-center mb-1">Rod drives</p>
            {DRIVES.map((d) => (
              <button key={d.command} data-tip={d.help} className="btn mb-1 !px-1 !py-2 w-full" disabled={locked} onClick={() => act((p) => p.driveRods(d.command))}>
                {d.label}
              </button>
            ))}
          </div>
          <div {...coach("offset", "mt-auto")}>
          <p className="text-center mb-1" data-tip="Axial offset: how the power is split between the top and the bottom of the core. Works while rod control is on Auto.">AO control</p>
          <div className="flex gap-1">
            {OFFSET_MODES.map((m) => (
              <button
                key={m.label}
                data-tip={m.help}
                className={`btn flex-1 !px-1 !py-2 ${auto && plant.offsetControl === m.on ? "selected" : ""}`}
                disabled={!auto}
                onClick={() => act((p) => p.setOffsetControl(m.on))}
              >
                {m.label}
              </button>
            ))}
          </div>
          </div>
        </div>
      </div>
      <div className="inset-panel !p-2 mt-2 flex-1 flex gap-2" data-tip="Inter workstation console: hard-wired buttons that work even when every screen is dark.">
        <button {...coach("trips", "btn flex-1 !px-1 text-darkred font-bold leading-5")} disabled={locked} data-tip="Drop all rods at once. The turbine trips too." onClick={() => act((p) => p.scram())}>
          REACTOR TRIP
        </button>
        <button {...coach("trips", "btn flex-1 !px-1 text-darkred leading-5")} disabled={plant.turbine.tripped} data-tip="Shut the turbine off and disconnect the generator." onClick={() => act((p) => p.tripTurbine())}>
          TURBINE TRIP
        </button>
        <button
          {...coach("breaker", "btn flex-1 !px-1 text-darkred leading-5")}
          disabled={!plant.turbine.breaker}
          data-tip="Disconnect the generator from the grid. It then only powers the plant itself (house load). With automatic rods the reactor survives this at any power."
          onClick={() => act((p) => p.disconnectGrid())}
        >
          OPEN BREAKER
        </button>
      </div>
    </div>
  );
}
