import { formatTime } from "@/simulation/clock";
import { RANGES } from "@/simulation/history";
import { Plant } from "@/simulation/plant";
import Chart from "../chart";
import RangePicker from "../range-picker";

const ORANGE = "#d95926";
const GREEN = "#199e70";
const BLUE = "#3987e5";
const PURPLE = "#9085e9";

type Props = { plant: Plant; range: number; setRange: (range: number) => void };

export default function Trends({ plant, range, setRange }: Props) {
  const h = plant.samples(range);
  const xs = h.map((s) => s.t);
  const shared = { xs, span: RANGES[range].span, formatX: formatTime, height: 210 };
  return (
    <div className="scrn h-full flex flex-col items-center justify-evenly">
      <RangePicker range={range} setRange={setRange} />
      <div className="flex justify-evenly w-full">
        <Chart
          {...shared} title="Power" unit="MW" min={0} max={5600}
          series={[
            { label: "Thermal", color: ORANGE, values: h.map((s) => s.thermal) },
            { label: "Electric", color: GREEN, values: h.map((s) => s.electric) },
            { label: "Demand", color: "#ccc", dashed: true, values: h.map((s) => s.demand) },
          ]}
        />
        <Chart
          {...shared} title="Temperature" unit="K" min={500} max={640}
          series={[
            { label: "Core out", color: ORANGE, values: h.map((s) => s.hot) },
            { label: "Steam", color: GREEN, values: h.map((s) => s.steam) },
            { label: "Core in", color: BLUE, values: h.map((s) => s.cold) },
          ]}
        />
        <Chart
          {...shared} title="Neutron absorbers" unit="pcm" min={-6000} max={0}
          series={[
            { label: "Xenon", color: PURPLE, values: h.map((s) => s.xenon) },
            { label: "Rods", color: BLUE, values: h.map((s) => s.rods) },
          ]}
        />
      </div>
    </div>
  );
}
