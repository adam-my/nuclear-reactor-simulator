import Terms from "@/components/term";
import { formatTime } from "@/simulation/clock";
import { RATED_ELECTRIC } from "@/simulation/epr";
import { GRID_FREQUENCY } from "@/simulation/grid";
import { RANGES } from "@/simulation/history";
import { Plant } from "@/simulation/plant";
import { DROOP, PRIMARY_RESERVE, SECONDARY_RESERVE } from "@/simulation/turbine";
import { Act } from "@/simulation/use-simulation";
import Chart from "../chart";
import RangePicker from "../range-picker";

const SCALES = [100, 200, 400, 1000, 3000]; // mHz
const megawatts = (fraction: number) => Math.round(fraction * RATED_ELECTRIC);

type Props = { plant: Plant; act: Act; range: number; setRange: (range: number) => void };

/** Part of the Grid tab while the generator is connected: what the plant does to keep the grid at 50 Hz. */
export default function Frequency({ plant, act, range, setRange }: Props) {
  const { turbine, grid } = plant;
  const history = plant.samples(range);
  const xs = history.map((s) => s.t);
  const largest = Math.max(...history.map((s) => Math.abs(s.deviation)));
  const scale = SCALES.find((s) => largest <= s) ?? SCALES[SCALES.length - 1];
  const shared = { xs, width: 265, height: 168, span: RANGES[range].span, formatX: formatTime };

  const controls = [
    {
      name: "Primary", value: turbine.primary, on: turbine.primaryControl,
      toggle: (p: Plant) => { p.turbine.primaryControl = !p.turbine.primaryControl; },
      tip: `Primary control, k x frequency deviation. The turbine valves react within seconds: ${megawatts(0.05 / GRID_FREQUENCY / DROOP)} MW more when 50 Hz become 49.95 Hz, which is also the limit of ${PRIMARY_RESERVE * 100}%. It stops the frequency from falling, but does not bring it back.`,
    },
    {
      name: "Secondary", value: turbine.secondary, on: turbine.secondaryControl,
      toggle: (p: Plant) => { p.turbine.secondaryControl = !p.turbine.secondaryControl; },
      tip: `Secondary control, N x reserve. The grid operator sends the same signal N, between -1 and +1, to all plants that take part. Yours adds up to ${megawatts(SECONDARY_RESERVE)} MW at 1% per minute, until the frequency is back at 50 Hz.`,
    },
  ];

  return (
    <div className="flex flex-col justify-between">
      <div className="flex justify-between text-sm">
        <RangePicker range={range} setRange={setRange} />
        <span className={grid.split ? "text-red" : "text-lime"}>{grid.split ? "Region cut off" : "Locked to grid"}</span>
      </div>
      <div className="flex gap-3">
        <Chart
          {...shared} title="Frequency, from 50 Hz" unit="mHz" min={-scale} max={scale}
          series={[{ label: "Deviation", color: "#199e70", values: history.map((s) => s.deviation) }]}
        />
        <Chart
          {...shared} title="Your support" unit="MW" min={-160} max={160}
          series={[
            { label: "Primary", color: "#d95926", values: history.map((s) => s.primaryControl) },
            { label: "Secondary", color: "#3987e5", values: history.map((s) => s.secondaryControl) },
          ]}
        />
      </div>
      <div className="flex gap-6 text-sm">
        {controls.map((c) => (
          <div key={c.name} className="flex items-center gap-2" data-tip={c.tip}>
            <button className={`btn narrow !h-9 !px-2.5 bg-[#777777] text-black ${c.on ? "selected" : ""}`} aria-pressed={c.on} onClick={() => act(c.toggle)}>
              {c.name} control <span className={`inline-block w-2.5 h-2.5 ml-1 border border-black ${c.on ? "bg-lime" : "bg-black"}`} />
            </button>
            <span className="w-20"><Terms>{c.on ? `${c.value > 0 ? "+" : ""}${megawatts(c.value) || 0} MW` : "Off"}</Terms></span>
          </div>
        ))}
      </div>
    </div>
  );
}
