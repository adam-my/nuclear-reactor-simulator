import Terms from "@/components/term";
import { formatTime } from "@/simulation/clock";
import { RANGES } from "@/simulation/history";
import { Plant } from "@/simulation/plant";
import { levelProgram } from "@/simulation/pressurizer";
import Chart from "../chart";
import RangePicker from "../range-picker";

const TANK = { x: 20, y: 24, width: 84, height: 216 };
const DROPS = [-20, -8, 8, 20];

/** Steam bubble on top, water below, spray from above and heaters at the bottom. */
function Tank({ plant }: { plant: Plant }) {
  const { level, spray, heater, safetyFlow } = plant.pressurizer;
  const middle = TANK.x + TANK.width / 2;
  const surface = TANK.y + TANK.height * (1 - level);
  const target = TANK.y + TANK.height * (1 - levelProgram(plant.coolantTemp));
  return (
    <svg width={124} height={270} viewBox="0 0 124 270" role="img" aria-label={`Pressurizer, ${Math.round(level * 100)}% full`}>
      <clipPath id="pressurizer"><rect {...TANK} rx={36} /></clipPath>
      <g clipPath="url(#pressurizer)">
        <rect {...TANK} fill="#3a3a3a" />
        <rect x={TANK.x} y={surface} width={TANK.width} height={TANK.y + TANK.height - surface} fill="#a8431b" />
        {spray > 0 && DROPS.map((dx) => (
          <line key={dx} x1={middle + dx / 4} y1={TANK.y + 8} x2={middle + dx} y2={TANK.y + 44} stroke="#3987e5" strokeWidth={1 + 3 * spray} strokeDasharray="4 4" />
        ))}
        {[0, 1, 2].map((i) => (
          <line key={i} x1={middle - 16 + i * 16} x2={middle - 16 + i * 16} y1={TANK.y + TANK.height} y2={TANK.y + TANK.height - 32} stroke={heater > 0 ? "#ffff00" : "#888"} strokeWidth={5} />
        ))}
      </g>
      <rect {...TANK} rx={36} fill="none" stroke="#fff" strokeWidth={2} />
      <line x1={TANK.x - 8} x2={TANK.x + TANK.width + 8} y1={target} y2={target} stroke="#fff" strokeDasharray="4 3" />
      <text x={middle} y={16} fill={safetyFlow > 0 ? "#ff0000" : "#fff"} fontSize={12} textAnchor="middle">{safetyFlow > 0 ? "VENTING" : "Pressurizer"}</text>
      <text x={middle} y={258} fill="#fff" fontSize={12} textAnchor="middle">{Math.round(level * 100)}% full</text>
    </svg>
  );
}

type Props = { plant: Plant; range: number; setRange: (range: number) => void };

export default function Primary({ plant, range, setRange }: Props) {
  const { pressurizer, reactor } = plant;
  const history = plant.samples(range);
  const xs = history.map((s) => s.t);
  const shared = { xs, width: 265, height: 210, span: RANGES[range].span, formatX: formatTime };
  const percent = (x: number) => (x > 0 ? `${Math.max(1, Math.round(x * 100))}%` : "Off");

  const stats: [string, string][] = [
    ["Pressure", `${pressurizer.pressure.toFixed(1)} bar`],
    ["Water boils at", `${Math.round(plant.boilingTemp)} K`],
    ["Core outlet", `${Math.round(plant.hotLeg)} K`],
    ["Heaters", percent(pressurizer.heater)],
    ["Spray", percent(pressurizer.spray)],
    ["Water supply", `${pressurizer.makeup > 0.05 ? "+" : ""}${(Math.round(pressurizer.makeup * 10) / 10 || 0).toFixed(1)} kg/s`],
    ["Boron", `${Math.round(reactor.boron)} ppm`],
  ];

  return (
    <div className="scrn h-full flex items-center justify-evenly text-white">
      <div data-tip="Steam above, boiling water below. Heaters raise the pressure, spray lowers it. Dashed line: target level."><Tank plant={plant} /></div>
      <div className="w-48">
        {stats.map(([label, value]) => (
          <p key={label} className="flex justify-between text-sm border-b border-dotted border-[#555] py-1">
            <span>{label}</span><span><Terms>{value}</Terms></span>
          </p>
        ))}
      </div>
      <div className="flex flex-col items-center gap-2">
        <RangePicker range={range} setRange={setRange} />
        <div className="flex gap-3">
          <Chart
            {...shared} title="Primary pressure" unit="bar" min={history.some((s) => s.pressure < 130) ? 0 : 130} max={180}
            series={[
              { label: "Pressure", color: "#d95926", values: history.map((s) => s.pressure) },
              { label: "Target", color: "#ccc", dashed: true, values: history.map((s) => s.pressureTarget) },
            ]}
          />
          <Chart
            {...shared} title="Boron" unit="ppm" min={0} max={Math.max(2400, ...history.map((s) => s.boron))}
            series={[{ label: "Boron", color: "#3987e5", values: history.map((s) => s.boron) }]}
          />
        </div>
      </div>
    </div>
  );
}
