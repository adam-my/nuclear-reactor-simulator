import Terms from "@/components/term";
import { Plant } from "@/simulation/plant";
import { GRID_FREQUENCY, PHASE_LIMIT, PHASE_WARNING, SYNC_ANGLE, SYNC_RPM } from "@/simulation/turbine";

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
  const error = Math.abs(turbine.phase);
  if (!gridAvailable) return ["No grid", "text-red"];
  if (turbine.breaker) return error > PHASE_WARNING ? ["Load angle high", "text-red"] : ["Locked to grid", "text-lime"];
  if (!turbine.atSpeed) return ["Not at grid speed", "text-white"];
  return turbine.inSync ? ["In phase: sync now", "text-lime"] : ["Out of phase", "text-yellow"];
}

export default function Grid({ plant }: { plant: Plant }) {
  const { turbine, gridAvailable } = plant;
  const [status, tone] = phaseStatus(plant);
  // A phase only means something between two waves of about the same frequency.
  const comparable = gridAvailable && (turbine.breaker || turbine.atSpeed);
  const phase = Math.round(turbine.phase);

  const stats: [string, string][] = [
    ["Your output", `${Math.max(0, Math.round(plant.electricPower))} MWe`],
    ["Target frequency", gridAvailable ? `${GRID_FREQUENCY.toFixed(2)} Hz` : "-"],
    ["Generator frequency", `${turbine.frequency.toFixed(2)} Hz`],
    [turbine.breaker ? "Load angle" : "Phase difference", comparable ? `${phase > 0 ? "+" : ""}${phase}°` : "-"],
    [turbine.breaker ? "Disconnects beyond" : "Sync allowed within", `±${turbine.breaker ? PHASE_LIMIT : SYNC_ANGLE}°`],
  ];

  return (
    <div className="scrn h-full flex text-white p-4 gap-6">
      <div className="w-72 flex flex-col">
        <p className="text-sm">Current demand</p>
        <p className="text-3xl mb-3 text-lime"><Terms>{`${Math.round(plant.demand)} MWe`}</Terms></p>
        {stats.map(([label, value]) => (
          <p key={label} className="flex justify-between text-sm border-b border-dotted border-[#555] py-1">
            <span>{label}</span><span><Terms>{value}</Terms></span>
          </p>
        ))}
      </div>
      <div className="flex flex-col justify-between">
        <p className="text-sm flex justify-between"><span>Grid voltage</span><span className={tone}>{status}</span></p>
        <svg width={WIDTH} height={HEIGHT} role="img" aria-label="Voltage waves of the grid and the generator">
          <line x1={0} x2={WIDTH} y1={MIDDLE} y2={MIDDLE} stroke="#555" strokeDasharray="1 2" />
          <polyline points={wave(GRID_FREQUENCY, 0, gridAvailable ? 1 : 0)} fill="none" stroke={TARGET} strokeWidth={2} strokeDasharray="4 3" />
          {/* Voltage grows with speed, so a stopped generator draws a flat line */}
          <polyline points={wave(turbine.frequency, turbine.phase, Math.min(1, turbine.rpm / SYNC_RPM))} fill="none" stroke={GENERATOR} strokeWidth={2} />
        </svg>
        <p className="text-xs flex gap-4">
          <span>- - Target (grid)</span>
          <span className="flex items-center gap-1"><span className="w-4 h-1" style={{ backgroundColor: GENERATOR }} /> Generator</span>
        </p>
      </div>
    </div>
  );
}
