import Terms from "@/components/term";
import { formatDuration, formatElapsed } from "@/simulation/clock";
import { type Condition, stateFunctions, strategy } from "@/simulation/diagnosis";
import { Pump } from "@/simulation/fluid";
import { NORMAL_RATE_PER_HOUR, PARTIAL_COOLDOWN, Plant, SI_PRESSURE } from "@/simulation/plant";
import { RHR_PRESSURE, RHR_TEMP } from "@/simulation/safeguards";
import { Act } from "@/simulation/use-simulation";

const CONDITIONS: Record<Condition, { word: string; color: string }> = {
  good: { word: "OK", color: "text-lime" },
  degraded: { word: "DEGRADED", color: "text-yellow" },
  bad: { word: "LOST", color: "text-red" },
};

type ToggleProps = { label: string; name: string; on: boolean; lamp: string; tip: string; onClick: () => void; wide?: boolean };

/** Push button that stays in, with a lamp for what the machine really does. */
function Toggle({ label, name, on, lamp, tip, onClick, wide }: ToggleProps) {
  return (
    <button
      className="btn narrow !h-8 !px-1.5 flex items-center justify-center gap-1.5 text-sm"
      style={{ minWidth: wide ? 72 : 44, ...(on ? { backgroundColor: "#5e5e5e", borderStyle: "inset" } : {}) }}
      aria-pressed={on} aria-label={name} data-tip={tip} onClick={onClick}
    >
      {label}<span className="lamp" style={{ backgroundColor: lamp }} />
    </button>
  );
}

function pumpLamp(pump: Pump) {
  if (pump.fault > 0 || (pump.on && !pump.powered)) return "red";
  return pump.speed > 0.95 ? "lime" : pump.speed < 0.05 ? "black" : "yellow";
}

function pumpState(pump: Pump) {
  if (pump.fault > 0) return `Out of service, ${formatDuration(pump.fault)} left`;
  if (pump.on && !pump.powered) return "No power";
  return pump.on ? "Running" : "Stopped";
}

/** Automatic diagnosis (AD) on the left, the safeguard systems on the right. */
export default function Safety({ plant, act }: { plant: Plant; act: Act }) {
  const { safeguards, sgs, pressurizer, containment } = plant;
  const plan = strategy(plant);
  const injecting = (flow: number) => `${Math.round(flow)} kg/s`;
  const readings: [string, string, string][] = [
    ["Margin to boiling", `${Math.round(plant.saturationMargin)} K`, "ΔTsat: how many kelvins the core outlet is below the boiling point. The most important number after an accident."],
    ["Primary pressure", `${pressurizer.pressure.toFixed(0)} bar`, `SI starts below ${SI_PRESSURE} bar, MHSI delivers below 85 bar, the accumulators below 47 bar, LHSI below 20 bar.`],
    ["Pressurizer level", `${Math.round(pressurizer.level * 100)}%`, "Zero means that the water level is somewhere in the pipes or in the vessel."],
    ["Primary water", `${Math.round(pressurizer.water / 1000)} t`, "About 290 t at full power, more when it is cold. The core sticks out of the water below 62 t."],
    ["Injection", injecting(safeguards.injection), `MHSI ${injecting(safeguards.mhsiFlow)}\nAccumulators ${injecting(safeguards.accumulatorFlow)}\nLHSI ${injecting(safeguards.lhsiFlow)}\nEBS ${injecting(safeguards.ebsFlow)}`],
    ["IRWST", `${Math.round(safeguards.irwst / 1000)} t, ${Math.round(safeguards.irwstTemp)} K`, "The tank at the bottom of the containment. The pumps draw from it, and what leaves the break runs back into it."],
  ];
  const since = (t: number | null) => (t === null ? "--" : formatElapsed(plant.time - t));
  const switchPump = (pump: Pump, name: string) => () => act((p) => p.switchPump(pump, name, !pump.on));
  const pumpToggle = (pump: Pump, label: string, name: string, help: string, wide = false) => (
    <Toggle key={name} label={label} name={name} on={pump.on} lamp={pumpLamp(pump)} tip={`${help}\n${pumpState(pump)}.`} onClick={switchPump(pump, name)} wide={wide} />
  );
  const mode = (id: Plant["cooldown"], label: string, tip: string) => (
    <button className={`btn narrow !h-8 !px-2 text-sm ${plant.cooldown === id ? "selected" : ""}`} data-tip={tip} onClick={() => act((p) => p.setCooldown(id))}>{label}</button>
  );

  return (
    <div className="h-full flex gap-2">
      <div className="scrn flex-1 text-white px-3 py-2 flex flex-col text-sm">
        <div className="flex gap-4">
          <div className="w-64">
            <p className="flex justify-between mb-1"><span>State functions</span><span className="text-xs text-[#ccc]" data-tip="Time since the reactor trip and since the safety injection signal">Trip +{since(plant.tripTime)}, SI +{since(plant.siTime)}</span></p>
            {stateFunctions(plant).map((f) => (
              <p key={f.name} data-tip={f.help} className="flex border-b border-dotted border-[#555] py-[2px] leading-[18px]">
                <span className="w-28 whitespace-nowrap">{f.name}</span>
                <span className={`w-20 ${CONDITIONS[f.condition].color}`}>{CONDITIONS[f.condition].word}</span>
                <span className="flex-1 text-right whitespace-nowrap">{f.reading}</span>
              </p>
            ))}
          </div>
          <div className="flex-1">
            <p className="mb-1">Readings</p>
            {readings.map(([label, value, tip]) => (
              <p key={label} data-tip={tip} className="flex justify-between border-b border-dotted border-[#555] py-[2px] leading-[18px] whitespace-nowrap">
                <span><Terms>{label}</Terms></span><span>{value}</span>
              </p>
            ))}
          </div>
        </div>
        <table className="mt-1 w-full leading-[17px] text-right">
          <thead>
            <tr><th className="text-left font-normal">Steam generator</th>{sgs.map((_, i) => <th key={i} className="font-normal"><Terms>{`SG-${i + 1}`}</Terms></th>)}</tr>
          </thead>
          <tbody>
            <tr data-tip="A tube leak pushes the level up while the others go down.">
              <td className="text-left">Level / pressure</td>
              {sgs.map((sg, i) => <td key={i} className="whitespace-nowrap">{Math.round(sg.level * 100)}% / {Math.round(sg.pressure)} bar</td>)}
            </tr>
            <tr data-tip="Primary water that has leaked into the steam generator, seen by the radiation monitors on the steam lines.">
              <td className="text-left">Activity</td>
              {sgs.map((sg, i) => (
                <td key={i} className={plant.isContaminated(sg) ? "text-red" : "text-lime"}>{plant.isContaminated(sg) ? `HIGH (${(sg.contamination / 1000).toFixed(1)} t)` : "Normal"}</td>
              ))}
            </tr>
          </tbody>
        </table>
        <div className="mt-auto border border-dotted border-[#888] px-2 py-1">
          <p className="text-yellow">{plan.title}</p>
          <p className="leading-4"><Terms>{plan.objective}</Terms></p>
        </div>
      </div>

      <div className="inset-panel !p-2 w-[372px] flex flex-col justify-between text-sm">
        <div className="flex items-center gap-1">
          <span className="w-20"><Terms>SI</Terms> signal</span>
          <button className={`btn narrow !h-8 !px-2 ${plant.siSignal ? "selected" : ""}`} data-tip={`Starts all MHSI and LHSI pumps, trips the reactor and starts the partial cooldown. Comes by itself below ${SI_PRESSURE} bar.`} onClick={() => act((p) => p.startSafetyInjection())}>Start SI</button>
          <button className="btn narrow !h-8 !px-2" disabled={!plant.siSignal} data-tip="Gives heaters, letdown and charging back to the operator. The pumps keep running until you switch them off." onClick={() => act((p) => p.resetSafetyInjection())}>Reset SI</button>
          <button
            className={`btn narrow !h-8 !px-2 ml-auto ${safeguards.rhr ? "text-darkgreen" : ""}`} aria-pressed={safeguards.rhr}
            data-tip={`Residual heat removal: the LHSI pumps circulate primary water through coolers. Needs less than ${RHR_PRESSURE} bar and ${RHR_TEMP} K in the hot legs.`}
            onClick={() => act((p) => p.setRhr(!p.safeguards.rhr))}
          >
            {safeguards.rhr ? "Stop RHR" : "Connect RHR"}
          </button>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-20">Cooldown</span>
          {mode("hold", "Hold", "Keep the steam pressure where it is.")}
          {mode("partial", "Partial", `Lower the steam pressure to ${PARTIAL_COOLDOWN} bar at 250 K per hour, so that the MHSI pumps can deliver.`)}
          {mode("normal", `${NORMAL_RATE_PER_HOUR} K/h`, "Cool down slowly towards RHR conditions. Spray lowers the primary pressure along with the temperature.")}
          <span className="ml-auto whitespace-nowrap" data-tip="Pressure at which the relief trains (MSRT) open. The bypass to the condenser (MSB) opens a little earlier.">at {Math.round(plant.reliefSetpoint)} bar</span>
        </div>
        {([["MHSI", safeguards.mhsi, "Medium head safety injection. Up to 55 kg/s each, nothing above 85 bar."], ["LHSI", safeguards.lhsi, "Low head safety injection. Up to 125 kg/s each, nothing above 20 bar. Also drives the RHR coolers."]] as const).map(([name, pumps, help]) => (
          <div key={name} className="flex items-center gap-1">
            <span className="w-20"><Terms>{name}</Terms></span>
            {pumps.map((pump, i) => pumpToggle(pump, `${i + 1}`, `${name}-${i + 1}`, `${name}-${i + 1}: ${help}`))}
            <span className="ml-auto">{injecting(name === "MHSI" ? safeguards.mhsiFlow : safeguards.lhsiFlow)}</span>
          </div>
        ))}
        <div className="flex items-center gap-1">
          <span className="w-20" data-tip="Tanks under nitrogen that empty themselves into the cold legs below 47 bar, without any pump.">Accumulat.</span>
          {safeguards.accumulators.map((a, i) => (
            <Toggle
              key={i} label={`${i + 1}`} name={`Accumulator ${i + 1}`} on={a.open} lamp={a.flow > 0 ? "yellow" : a.water > 0 && a.open ? "lime" : "black"}
              tip={`Valve of accumulator ${i + 1}: ${a.open ? "open" : "shut"}. ${(a.water / 1000).toFixed(0)} t of water at ${a.pressure.toFixed(0)} bar.`}
              onClick={() => act(() => { a.open = !a.open; })}
            />
          ))}
          <span className="ml-auto">{injecting(safeguards.accumulatorFlow)}</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-20">Other</span>
          {safeguards.ebs.map((pump, i) => pumpToggle(pump, `EBS ${i + 1}`, `EBS-${i + 1}`, "Extra borating system. 2.8 kg/s of strong boric acid against any pressure.", true))}
          <Toggle
            label="PSV" name="PSV" on={plant.bleedValve.open} lamp={plant.bleedValve.position > 0.5 ? "lime" : "black"} wide
            tip="Hold the pressurizer safety valves open: primary steam goes into the containment. Last resort when no steam generator works: feed and bleed."
            onClick={() => act((p) => { p.bleedValve.open = !p.bleedValve.open; })}
          />
          {pumpToggle(containment.chrs, "CHRS", "CHRS", "Containment heat removal system: sprays water under the dome and cools it. Lowers the containment pressure.", true)}
        </div>
        <div className="flex items-center gap-1">
          <span className="w-20">Isolate SG</span>
          {sgs.map((sg, i) => (
            <Toggle
              key={i} label={`${i + 1}`} name={`Isolate SG-${i + 1}`} on={sg.isolated} lamp={sg.isolated ? "yellow" : "black"}
              tip={`Shuts steam and feedwater of SG-${i + 1} and raises its relief setpoint to 100 bar. For a tube leak.`}
              onClick={() => act((p) => p.setIsolated(i, !sg.isolated))}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
