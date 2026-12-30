import { RANGES } from "@/simulation/history";

type Props = { range: number; setRange: (range: number) => void };

/** Chooses how far back the charts look. */
export default function RangePicker({ range, setRange }: Props) {
  return (
    <div className="flex gap-4 text-sm" role="group" aria-label="Chart time range">
      {RANGES.map((r, i) => (
        <button key={r.label} aria-pressed={i === range} className={`cursor-pointer ${i === range ? "text-yellow underline" : "text-[#aaa]"}`} onClick={() => setRange(i)}>
          {r.label}
        </button>
      ))}
    </div>
  );
}
