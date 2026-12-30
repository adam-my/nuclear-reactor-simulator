import { formatDuration, formatTime, HOUR, MINUTE } from "@/simulation/clock";
import { CORE_HEIGHT, SLICES } from "@/simulation/axial";
import { OFFSET_BAND } from "@/simulation/control";
import { RANGES } from "@/simulation/history";
import { OFFSET_MATTERS_ABOVE, PEAK_POWER_LIMIT, PEAK_POWER_TRIP, Plant } from "@/simulation/plant";
import { CONTROL_BANKS, HOT_ROD_POWER, ROD_BANKS } from "@/simulation/reactor";
import { clamp } from "@/simulation/util";
import Chart from "../chart";
import RangePicker from "../range-picker";

const POWER = "#d95926";
const XENON = "#9085e9";
const TARGET = "#ccc";
const LIMIT = "#ff0000";

const TOP = 22;
const TALL = 206; // px for the height of the core
const METRES = CORE_HEIGHT / 100;

const signed = (x: number, digits = 1) => `${x > 0 ? "+" : ""}${x.toFixed(digits)}`;

/** A quantity over the height of the core, bottom of the core at the bottom. */
function Profile({ x, width, title, max, ticks, color, values, reference, limits = [], tip }: {
  x: number; width: number; title: string; max: number; ticks: number[]; color: string;
  values: number[]; reference: number[]; limits?: number[]; tip: (slice: number) => string;
}) {
  const px = (v: number) => x + (clamp(v, 0, max) / max) * width;
  const py = (i: number) => TOP + TALL * (1 - (i + 0.5) / SLICES);
  const line = (vs: number[]) => vs.map((v, i) => `${px(v).toFixed(1)},${py(i).toFixed(1)}`).join(" ");
  return (
    <g>
      <text x={x} y={12} fill="#fff" fontSize={12}>{title}</text>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={px(t)} x2={px(t)} y1={TOP} y2={TOP + TALL} stroke="#555" strokeDasharray="1 2" />
          <text x={px(t)} y={TOP + TALL + 13} fill="#aaa" fontSize={11} textAnchor="middle">{t}</text>
        </g>
      ))}
      <line x1={x} x2={x + width} y1={TOP + TALL / 2} y2={TOP + TALL / 2} stroke="#555" />
      {limits.map((l) => <line key={l} x1={px(l)} x2={px(l)} y1={TOP} y2={TOP + TALL} stroke={LIMIT} strokeWidth={l === max ? 3 : 1} />)}
      <polygon points={`${x},${py(0)} ${line(values)} ${x},${py(SLICES - 1)}`} fill={color} fillOpacity={0.25} />
      <polyline points={line(reference)} fill="none" stroke={TARGET} strokeWidth={1.5} strokeDasharray="4 3" />
      <polyline points={line(values)} fill="none" stroke={color} strokeWidth={2} />
      {values.map((_, i) => (
        <rect key={i} x={x} y={TOP + (TALL * (SLICES - 1 - i)) / SLICES} width={width} height={TALL / SLICES} fill="transparent" data-tip={tip(i)} />
      ))}
    </g>
  );
}

function CoreHeight({ plant }: { plant: Plant }) {
  const { reactor } = plant;
  const power = Array.from(reactor.shape.power, (p) => HOT_ROD_POWER * reactor.neutrons * p);
  const { rodSet } = plant;
  const normal = Array.from(rodSet.reference.power, (p) => HOT_ROD_POWER * reactor.neutrons * p);
  const xenon = Array.from(reactor.xenonProfile, (v) => 100 * v);
  const height = (i: number) => `${(((i + 0.5) / SLICES) * METRES).toFixed(1)} m above the bottom`;
  return (
    <svg width={356} height={246} role="img" aria-label="Power and xenon over the height of the core">
      {[0, 1, 2, 3, 4].map((m) => (
        <text key={m} x={22} y={TOP + TALL * (1 - m / METRES) + 4} fill="#aaa" fontSize={11} textAnchor="end">{m} m</text>
      ))}
      {CONTROL_BANKS.map((b) => (
        <g key={b} data-tip={`Bank ${ROD_BANKS[b].name}${rodSet.isGrey(b) ? " (grey)" : ""}: ${Math.round(100 * reactor.bankPosition(b))}% inserted, takes ${Math.round(reactor.bankWorth(b))} pcm`}>
          <rect x={30 + b * 13} y={TOP} width={9} height={TALL} fill="#000" stroke="#555" />
          <rect x={30 + b * 13} y={TOP} width={9} height={TALL * reactor.bankPosition(b)} fill={rodSet.isGrey(b) ? GREY : "#fff"} />
          <text x={34.5 + b * 13} y={TOP + TALL + 13} fill="#aaa" fontSize={11} textAnchor="middle">{b + 1}</text>
        </g>
      ))}
      <text x={30} y={12} fill="#fff" fontSize={12}>Rods P</text>
      <Profile
        x={106} width={134} title="Hottest rod (W/cm)" max={PEAK_POWER_TRIP} ticks={[0, 200, 400]} color={POWER}
        values={power} reference={normal} limits={[PEAK_POWER_LIMIT, PEAK_POWER_TRIP]}
        tip={(i) => `${height(i)}: ${Math.round(power[i])} W/cm\nThin red line: ${PEAK_POWER_LIMIT} W/cm, load and rods blocked. Thick: ${PEAK_POWER_TRIP} W/cm, reactor trip.`}
      />
      <Profile
        x={256} width={92} title="Xenon (%)" max={200} ticks={[0, 100, 200]} color={XENON}
        values={xenon} reference={Array.from(rodSet.reference.xenon, (v) => 100 * v)}
        tip={(i) => `${height(i)}: xenon at ${Math.round(xenon[i])}% of the full power average\nWhere it is above the dashed line, it pushes the power away.`}
      />
    </svg>
  );
}

/** Colour of grey rods, next to white for black ones: the screen is black. */
const GREY = "#8a8a8a";

const BOX = { x: 34, y: 22, width: 180, height: 206 };
const SPAN = 40; // % on both sides of zero

/** Where the core is allowed to run: reactor power against the difference between its halves. */
function OperatingDiagram({ plant, range }: { plant: Plant; range: number }) {
  const px = (deltaI: number) => BOX.x + (clamp(deltaI, -SPAN, SPAN) / SPAN + 1) * (BOX.width / 2);
  const py = (power: number) => BOX.y + BOX.height * (1 - clamp(power, 0, 1.1) / 1.1);
  const reference = plant.rodSet.reference.offset;
  const edge = (power: number, side: number) => `${px(100 * (reference * power + side * OFFSET_BAND))},${py(power)}`;
  const low = OFFSET_MATTERS_ABOVE;
  const trail = plant.samples(range).map((s) => `${px(s.offset * s.neutrons).toFixed(1)},${py(s.neutrons).toFixed(1)}`).join(" ");
  const { neutrons, axialOffset } = plant.reactor;
  return (
    <svg width={222} height={246} role="img" aria-label="Operating diagram">
      <text x={BOX.x} y={12} fill="#fff" fontSize={12}>Power (%) over top - bottom (%)</text>
      <rect {...BOX} fill="transparent" data-tip={`Each point of the trail is one moment of the time range on the right.\nLeft: more power at the bottom. Right: more at the top.\nStay in the green band above ${100 * low}% power.`} />
      <polygon points={[edge(low, -1), edge(1.02, -1), edge(1.02, 1), edge(low, 1)].join(" ")} fill="#00ff00" fillOpacity={0.18} stroke="#00ff00" pointerEvents="none" />
      <line x1={px(100 * reference * low)} y1={py(low)} x2={px(100 * reference * 1.02)} y2={py(1.02)} stroke={TARGET} strokeDasharray="4 3" pointerEvents="none" />
      <line x1={px(0)} x2={px(0)} y1={BOX.y} y2={BOX.y + BOX.height} stroke="#555" />
      {[-40, -20, 0, 20, 40].map((v) => <text key={v} x={px(v)} y={BOX.y + BOX.height + 13} fill="#aaa" fontSize={11} textAnchor="middle">{v}</text>)}
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={BOX.x} x2={BOX.x + BOX.width} y1={py(v / 100)} y2={py(v / 100)} stroke="#555" strokeDasharray="1 2" />
          <text x={BOX.x - 4} y={py(v / 100) + 4} fill="#aaa" fontSize={11} textAnchor="end">{v}</text>
        </g>
      ))}
      <polyline points={trail} fill="none" stroke={POWER} strokeWidth={1.5} pointerEvents="none" />
      <circle cx={px(100 * axialOffset * neutrons)} cy={py(neutrons)} r={5} fill={POWER} stroke="#fff" strokeWidth={2} pointerEvents="none" />
    </svg>
  );
}

/** Speed at which the axial offset moves, % per hour. */
function drift(plant: Plant) {
  const recent = plant.samples(1).filter((s) => plant.time - s.t <= 10 * MINUTE);
  const [first, last] = [recent[0], recent[recent.length - 1]];
  return last.t - first.t < 2 * MINUTE ? null : ((last.offset - first.offset) / (last.t - first.t)) * HOUR;
}

function advice(plant: Plant): [string, string] {
  const { neutrons, scrammed } = plant.reactor;
  if (scrammed || neutrons < OFFSET_MATTERS_ABOVE) return [`The offset only matters above ${100 * OFFSET_MATTERS_ABOVE}% power`, "text-[#ccc]"];
  const [side, move] = plant.offsetError > 0 ? ["top", "insert P3 a little"] : ["bottom", "withdraw P3 a little"];
  const todo = plant.rodMode === "auto" && plant.offsetControl ? "" : `: ${move}`;
  if (!plant.offsetInBand) return [`Too much power at the ${side}${todo}`, "text-yellow"];
  return ["Power well spread", "text-lime"];
}

type Props = { plant: Plant; range: number; setRange: (range: number) => void };

export default function Core({ plant, range, setRange }: Props) {
  const { reactor } = plant;
  const reference = plant.rodSet.reference.offset;
  const h = plant.samples(range);
  const speed = drift(plant);
  const [text, tone] = advice(plant);
  const peak = reactor.peakLinearPower;
  const stats: [string, string, string][] = [
    ["Axial offset (AO)", `${signed(100 * reactor.axialOffset)}%`, `Top half minus bottom half, relative to the total. Reference ${signed(100 * reference)}%: water is colder and denser at the bottom, so there is more power.`],
    ["Drift", speed === null ? "-" : `${signed(Math.abs(speed) < 0.05 ? 0 : speed)}%/h`, "How fast the axial offset moved over the last 10 minutes. Plus: the power is moving up."],
    ["Hottest spot", `${Math.round(peak)} W/cm`, `Limit in operation ${PEAK_POWER_LIMIT} W/cm, reactor trip at ${PEAK_POWER_TRIP} W/cm.`],
    ["Outside the band", formatDuration(plant.outOfBand), "Total time since the start of the shift. The less, the better your shift."],
  ];
  return (
    <div className="scrn h-full text-white flex flex-col justify-between p-2">
      <div className="flex justify-between">
        <CoreHeight plant={plant} />
        <OperatingDiagram plant={plant} range={range} />
        <div className="flex flex-col items-center gap-1">
          <RangePicker range={range} setRange={setRange} />
          <Chart
            title="Top - bottom" unit="%" min={-40} max={40} height={186} width={296}
            xs={h.map((s) => s.t)} span={RANGES[range].span} formatX={formatTime}
            series={[
              { label: "Power", color: POWER, values: h.map((s) => s.offset) },
              { label: "Xenon", color: XENON, values: h.map((s) => s.xenonOffset) },
              { label: "Reference", color: TARGET, dashed: true, values: h.map(() => 100 * reference) },
            ]}
          />
        </div>
      </div>
      <div className="flex justify-between text-sm border-t border-dotted border-[#888] pt-1">
        {stats.map(([label, value, tip]) => (
          <p key={label} data-tip={tip}><span className="text-[#ccc]">{label}</span> {value}</p>
        ))}
        <p className={`${tone} w-72 text-right`}>{text}</p>
      </div>
    </div>
  );
}
