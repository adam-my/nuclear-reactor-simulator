import { formatClock, Plant } from "@/simulation/plant";
import Chart from "../chart";

const ORANGE = "#d95926";
const GREEN = "#199e70";
const BLUE = "#3987e5";

export default function Trends({ plant }: { plant: Plant }) {
  const h = plant.history;
  const xs = h.map((s) => s.t);
  const formatX = (t: number) => formatClock(t).slice(11);
  const shared = { xs, formatX, height: 210 };
  return (
    <div className="scrn h-full flex justify-evenly items-center">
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
        {...shared} title="Neutron absorbers" unit="pcm" min={-8000} max={0}
        series={[
          { label: "Xenon", color: ORANGE, values: h.map((s) => s.xenon) },
          { label: "Rods", color: BLUE, values: h.map((s) => s.rods) },
        ]}
      />
    </div>
  );
}
