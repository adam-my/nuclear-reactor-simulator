import { Plant } from "@/simulation/plant";

const SCALE = 4000; // pcm at the end of the axis

export default function ReactivityBalance({ plant }: { plant: Plant }) {
  const { reactivity: r, xenon, growthRate, period } = plant.reactor;
  const rows = [
    { label: "Fresh fuel", value: r.excess },
    { label: "Control rods", value: r.rods },
    { label: "Fuel heat", value: r.doppler },
    { label: "Coolant heat", value: r.moderator },
    { label: "Boron", value: r.boron, reading: `${Math.round(plant.reactor.boron)} ppm` },
    { label: "Xenon", value: r.xenon, reading: `${Math.round(xenon * 100)}% of normal` },
  ];
  const trend = Math.abs(growthRate) < 0.002 ? "steady"
    : `${growthRate > 0 ? "rising" : "falling"}, period ${Math.min(999, Math.abs(Math.round(period)))} s`;

  return (
    <div className="scrn h-full p-3 text-white text-sm flex flex-col justify-between">
      <p>Reactivity balance (pcm)</p>
      {rows.map((row) => {
        const width = Math.min(50, (Math.abs(row.value) / SCALE) * 50);
        return (
          <div key={row.label} className="flex items-center gap-3">
            <span className="w-24">{row.label}</span>
            <span className="w-14 text-right">{row.value > 0 ? "+" : ""}{Math.round(row.value)}</span>
            <div className="relative flex-1 h-4 border border-dotted border-[#555]">
              <div
                className="absolute h-full"
                style={{
                  width: `${width}%`,
                  left: row.value >= 0 ? "50%" : `${50 - width}%`,
                  backgroundColor: row.value >= 0 ? "#d95926" : "#3987e5",
                }}
              />
              <div className="absolute left-1/2 -top-1 -bottom-1 w-px bg-[#aaa]" />
            </div>
            <span className="w-28 text-xs text-[#ccc]">{row.reading}</span>
          </div>
        );
      })}
      <p className="border-t border-dotted border-[#888] pt-2 flex gap-3">
        <span className="w-24">Sum</span>
        <span className="w-14 text-right">{r.net > 0 ? "+" : ""}{Math.round(r.net)}</span>
        <span>Power is {trend}. Fission at {(plant.reactor.neutrons * 100).toPrecision(3)}% of rated, decay heat {Math.round(plant.reactor.decayPower)} MW.</span>
      </p>
    </div>
  );
}
