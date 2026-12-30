import Terms from "@/components/term";
import { HOUR } from "@/simulation/clock";
import { REFERENCE_INCIDENT } from "@/simulation/grid";
import { Plant, STATION_BLACKOUT } from "@/simulation/plant";
import { ROD_SETS } from "@/simulation/reactor";
import { Act, Start } from "@/simulation/use-simulation";

type Fault = { label: string; tip: string; run: (p: Plant) => void; disabled?: boolean };

const FAULT_TIME = 48 * HOUR;

/** Station from which the instructor of a real training simulator makes things go wrong. */
export default function Instructor({ plant, act, start }: { plant: Plant; act: Act; start: Start }) {
  const { safeguards } = plant;
  const breakTrains = (count: number) => (p: Plant) => {
    for (const pump of [...p.safeguards.mhsi.slice(-count), ...p.safeguards.lhsi.slice(-count)]) {
      pump.on = false;
      pump.fault = FAULT_TIME;
    }
  };
  const broken = plant.leak !== null;
  const groups: { title: string; what: string; faults: Fault[] }[] = [
    {
      title: "Pipe break (LOCA)",
      what: "Small: the steam generators have to help, and two hours later RHR takes over. Medium: the accumulators save the core. Large: over in minutes, LHSI does the work.",
      faults: [
        { label: "Small, 20 cm²", tip: "Hole of 5 cm across in a cold leg. 200 kg/s at first.", disabled: broken, run: (p) => p.startLeak({ area: 20, leg: "cold" }) },
        { label: "Medium, 180 cm²", tip: "Hole of 15 cm across in a cold leg. 1900 kg/s at first.", disabled: broken, run: (p) => p.startLeak({ area: 180, leg: "cold" }) },
        { label: "Large, surge line", tip: "The pipe between the pressurizer and a hot leg breaks: 830 cm². The largest break that the EPR has to survive by design.", disabled: broken, run: (p) => p.startLeak({ area: 830, leg: "hot" }) },
      ],
    },
    {
      title: "Tube rupture (SGTR)",
      what: "28 kg/s of primary water per tube go into a steam generator. Starts quietly.",
      faults: plant.sgs.map((_, i) => ({ label: `SG-${i + 1}`, tip: `Breaks one of the 5980 tubes in SG-${i + 1}. Press again for more.`, run: (p) => p.breakTube(i) })),
    },
    {
      title: "Safety injection out of service",
      what: "The EPR has four trains because one may be under repair, one may fail and one may feed the broken pipe. One is then enough.",
      faults: [
        ...[1, 2, 3, 4].map((n) => ({ label: `${n} of 4`, tip: `MHSI and LHSI trains ${n === 4 ? "1 to 4" : n === 1 ? "4" : `${5 - n} to 4`} fail for 48 hours.`, run: breakTrains(n) })),
        { label: "Repair", tip: "All trains work again.", run: (p) => { for (const { pump } of p.safeguards.pumps) pump.fault = 0; }, disabled: safeguards.pumps.every(({ pump }) => pump.fault <= 0) },
      ],
    },
    {
      title: "Grid and feedwater",
      what: "Without the grid only what the diesel powers keeps running: EDG has to be on.",
      faults: [
        { label: "Grid lost, 8 h", tip: "The grid fails and the switch to house load does not work.", disabled: !plant.gridAvailable, run: (p) => p.loseGrid(STATION_BLACKOUT, false) },
        { label: "Grid split", tip: "The region around the plant is cut off from Europe and has too little power.", disabled: !plant.gridAvailable || plant.grid.split, run: (p) => p.splitGrid() },
        { label: "3000 MW lost", tip: "Two of the largest power plants in Europe fail at the same time. The grid is built to survive this. Watch the frequency on the Grid tab.", disabled: !plant.gridAvailable || plant.grid.split, run: (p) => p.loseOtherPlants(REFERENCE_INCIDENT) },
        { label: "Feed pumps fail", tip: "Both main feedwater pumps and EFWP fail for 48 hours. If nothing else helps: feed and bleed.", run: (p) => {
          for (const pump of [...p.feedPumps, p.emergencyFeedPump]) { pump.on = false; pump.fault = FAULT_TIME; }
        } },
      ],
    },
  ];
  return (
    <div className="scrn h-full text-white p-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="text-base">{g.title}</p>
          <p className="text-[#ccc] mb-2 leading-5"><Terms>{g.what}</Terms></p>
          <div className="flex flex-wrap gap-1">
            {g.faults.map((f) => (
              <button key={f.label} className="btn narrow !h-9 !px-2.5 bg-[#777777] text-black disabled:!text-[#333]" data-tip={f.tip} disabled={f.disabled} onClick={() => act(f.run)}>{f.label}</button>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[#ccc] self-end leading-5">Instructor station: break something and see how the plant copes. Breaks are not announced.</p>
      <div className="self-end flex items-center gap-1">
        <span className="mr-2">Control rods</span>
        {ROD_SETS.map((set) => (
          <button
            key={set.name} className={`btn narrow !h-9 !px-2.5 bg-[#777777] text-black ${plant.rodSet === set ? "selected" : ""}`} aria-pressed={plant.rodSet === set}
            data-tip={`${set.isGrey(0) ? "Flamanville 3: banks P1 and P2 are grey, the other 81 clusters are black. The hottest spot stays cooler, but the rods travel further." : "UK EPR: all 89 clusters are black. The rods travel less, but the hottest spot runs hotter."} Starts the scenario over.`}
            onClick={() => start(plant.scenario, set)}
          >
            {set.name}
          </button>
        ))}
      </div>
    </div>
  );
}
