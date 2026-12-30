import Terms from "@/components/term";
import { Plant } from "@/simulation/plant";
import { STABILITY_LIMIT, SYNC_ANGLE, SYNC_RPM } from "@/simulation/turbine";
import { RATED_ELECTRIC } from "@/simulation/epr";
import { Act } from "@/simulation/use-simulation";
import Frequency from "./frequency";

const WIDTH = 540;
const HEIGHT = 200;
const SPAN = 0.05; // seconds of voltage shown
const MIDDLE = HEIGHT / 2;
const AMPLITUDE = 80;
const TARGET = "#ccc";
const GENERATOR = "#199e70";

/** @param lead degrees this wave is ahead of the target */
function wave(frequency: number, lead: number, size: number) {
  return Array.from({ length: 181 }, (_, i) => {
    const angle = 2 * Math.PI * (frequency * (i / 180) * SPAN + lead / 360);
    return `${((i / 180) * WIDTH).toFixed(1)},${(MIDDLE - Math.sin(angle) * size * AMPLITUDE).toFixed(1)}`;
  }).join(" ");
}

function phaseStatus({ turbine, gridAvailable }: Plant): [string, string] {
  if (!gridAvailable) return ["No grid", "text-red"];
  if (!turbine.atSpeed) return ["Not at grid speed", "text-white"];
  return turbine.inSync ? ["In phase: sync now", "text-lime"] : ["Out of phase", "text-yellow"];
}

type Props = { plant: Plant; act: Act; range: number; setRange: (range: number) => void };

export default function Grid({ plant, act, range, setRange }: Props) {
  const { turbine, grid, gridAvailable } = plant;
  const [status, tone] = phaseStatus(plant);
  // A phase only means something between two waves of about the same frequency.
  const comparable = gridAvailable && (turbine.breaker || turbine.atSpeed);
  const phase = Math.round(turbine.phase);

  const signed = (x: number, digits: number) => `${x > 0 ? "+" : ""}${x.toFixed(digits)}`;

  const stats: [string, string][] = [
    ["Your output", `${Math.max(0, Math.round(plant.electricPower))} MWe`],
    ...(turbine.breaker ? [
      ...(grid.split ? [] : [["Surplus", `${signed(Math.round(plant.surplus), 0)} MWe`]]),
      ["Room for more load", `${Math.round(Math.max(0, 1 - turbine.reference) * RATED_ELECTRIC)} MWe`],
      ["Secondary signal N", signed(grid.signal, 2)],
    ] as [string, string][] : []),
    ["Grid frequency", gridAvailable ? `${grid.frequency.toFixed(3)} Hz` : "-"],
    ...(turbine.breaker ? [] : [["Generator frequency", `${turbine.frequency.toFixed(3)} Hz`]] as [string, string][]),
    [turbine.breaker ? "Load angle" : "Phase difference", comparable ? `${phase > 0 ? "+" : ""}${phase}°` : "-"],
    [turbine.breaker ? "Grid can hold up to" : "Sync allowed within", `±${turbine.breaker ? STABILITY_LIMIT : SYNC_ANGLE}°`],
  ];

  return (
    <div className="scrn h-full flex text-white p-4 gap-6">
      <div className="w-72 flex flex-col">
        <p className="text-sm">{grid.split ? "Missing in your region" : "Current demand"}</p>
        <p className={`text-3xl mb-3 ${grid.split ? "text-red" : "text-lime"}`}><Terms>{`${Math.round(grid.split ? grid.missing : plant.demand)} MWe`}</Terms></p>
        {stats.map(([label, value]) => (
          <p key={label} className="flex justify-between text-sm border-b border-dotted border-[#555] py-1">
            <span>{label}</span><span><Terms>{value}</Terms></span>
          </p>
        ))}
      </div>
      {turbine.breaker ? <Frequency plant={plant} act={act} range={range} setRange={setRange} /> : <div className="flex flex-col justify-between">
        <p className="text-sm flex justify-between"><span>Grid voltage</span><span className={tone}>{status}</span></p>
        <svg width={WIDTH} height={HEIGHT} role="img" aria-label="Voltage waves of the grid and the generator">
          <line x1={0} x2={WIDTH} y1={MIDDLE} y2={MIDDLE} stroke="#555" strokeDasharray="1 2" />
          <polyline points={wave(grid.frequency, 0, gridAvailable ? 1 : 0)} fill="none" stroke={TARGET} strokeWidth={2} strokeDasharray="4 3" />
          {/* Voltage grows with speed, so a stopped generator draws a flat line */}
          <polyline points={wave(turbine.frequency, turbine.phase, Math.min(1, turbine.rpm / SYNC_RPM))} fill="none" stroke={GENERATOR} strokeWidth={2} />
        </svg>
        <p className="text-xs flex gap-4">
          <span>- - Target (grid)</span>
          <span className="flex items-center gap-1"><span className="w-4 h-1" style={{ backgroundColor: GENERATOR }} /> Generator</span>
        </p>
      </div>}
    </div>
  );
}
