"use client";

import { Plant } from "@/simulation/plant";
import { QUARTERS, ROD_BANKS, SHUTDOWN_BANK } from "@/simulation/reactor";
import { clamp } from "@/simulation/util";
import { useState } from "react";
import ReactorSlice, { generateSlice, SliceCell } from "./reactor-slice";

type Mode = "power" | "temp" | "rods";

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: "power", label: "Neutron flux", help: "Where fission happens, seen from above. Inserted rods push the power away from them. For the view from the side, see the Core tab." },
  { id: "temp", label: "Fuel temp", help: "Estimated fuel temperature of each assembly." },
  { id: "rods", label: "Rod map", help: "Which assemblies hold control rods and how deep they are. Grey rods absorb about half as much as black ones." },
];

const RADIUS = Math.sqrt(74); // in assemblies, gives the 241 fuel assemblies of the EPR
const SLICE = generateSlice(RADIUS);

/**
 * Positions of the rod clusters, by row from the top [UK EPR PCSR 4.3, figure 29]. The report splits the control rods
 * into nine groups A to I, and this is how its sequence 1 combines them into the banks P1 to P5.
 */
const CLUSTERS: Record<number, string> = {
  17: "J:N", 16: "F:N H:N K:N M:N", 15: "C:N E:A G:C J:F L:D N:G R:N", 14: "D:N F:N M:N P:N",
  13: "C:G E:H G:E J:I L:B N:H R:A", 12: "B:N D:N H:N K:N P:N S:N", 11: "C:D E:B G:N L:N N:E R:C",
  10: "B:N F:N H:N K:N M:N S:N", 9: "A:N C:F E:I J:N N:I R:F T:N", 8: "B:N F:N H:N K:N M:N S:N",
  7: "C:C E:E G:N L:N N:B R:D", 6: "B:N D:N H:N K:N P:N S:N", 5: "C:A E:H G:B J:I L:E N:H R:G",
  4: "D:N F:N M:N P:N", 3: "C:N E:G G:D J:F L:C N:A R:N", 2: "F:N H:N K:N M:N", 1: "J:N",
};
const BANK_OF_GROUP: Record<string, number> = { A: 0, B: 1, C: 2, D: 2, E: 3, F: 3, G: 4, H: 4, I: 4, N: SHUTDOWN_BANK };
const BANK_OF_ASSEMBLY = new Map(Object.entries(CLUSTERS).flatMap(([row, sites]) => sites.split(" ").map((site) => {
  const [column, group] = site.split(":");
  return [`${column}${row}`, BANK_OF_GROUP[group]] as const;
})));

const SITES = SLICE.flat().filter((c) => BANK_OF_ASSEMBLY.has(c.name)).map((c) => ({
  ...c,
  bank: BANK_OF_ASSEMBLY.get(c.name)!,
  // Quarter of the core, turning clockwise.
  quarter: Math.floor((Math.atan2(c.dy, c.dx) + Math.PI) / (Math.PI / 2)) % QUARTERS,
}));
const SITE_BY_NAME = new Map(SITES.map((s) => [s.name, s]));

const NEIGHBOURS = new Map(SLICE.flat().map((cell) => [
  cell.name,
  SITES.map((site) => ({ site, weight: Math.exp(-((cell.dx - site.dx) ** 2 + (cell.dy - site.dy) ** 2) / 3) }))
    .filter((n) => n.weight > 0.02),
]));

/** Inserted black and grey rods on the rod map. */
const BLUE = "57,135,229";
const GREY = "150,150,150";

const HEAT = [[0, 0, 0], [110, 0, 0], [220, 40, 0], [255, 170, 0], [255, 255, 170]];

/** Black body style ramp, 0..1. */
function heat(x: number): { fill: string; ink: string } {
  const p = clamp(x) * (HEAT.length - 1);
  const i = Math.min(HEAT.length - 2, Math.floor(p));
  const c = HEAT[i].map((v, k) => Math.round(v + (HEAT[i + 1][k] - v) * (p - i)));
  return { fill: `rgb(${c.join(",")})`, ink: x > 0.62 ? "#000" : x > 0.2 ? "#fff" : "#999" };
}

export default function CoreMap({ plant }: { plant: Plant }) {
  const [mode, setMode] = useState<Mode>("power");
  const { reactor } = plant;

  // Radial flux shape, dented around each inserted rod and normalised to an average of 1.
  const shape = new Map<string, number>();
  let total = 0;
  for (const cell of SLICE.flat()) {
    // Fresh fuel is spread so that the power is flatter than in a core of uniform fuel (square root of a cosine).
    let flux = Math.sqrt(Math.cos((Math.hypot(cell.dx, cell.dy) / (RADIUS + 1)) * (Math.PI / 2)));
    for (const { site, weight } of NEIGHBOURS.get(cell.name)!) {
      flux *= 1 - 0.4 * weight * plant.rodSet.strength(site.bank) * reactor.rods[site.bank][site.quarter];
    }
    shape.set(cell.name, flux);
    total += flux;
  }
  const mean = total / shape.size;

  const rows: SliceCell[][] = SLICE.map((row) => row.map(({ name }) => {
    const relative = shape.get(name)! / mean;
    const power = relative * reactor.neutrons;
    const temp = plant.coolantTemp + relative * (reactor.fuelTemp - plant.coolantTemp);
    const site = SITE_BY_NAME.get(name);
    const insertion = site ? reactor.rods[site.bank][site.quarter] : 0;
    const title = `${name}: ${(power * 100).toPrecision(2)}% power, ${Math.round(temp)} K`
      + (site ? `\n${site.bank === SHUTDOWN_BANK ? "Shutdown" : "Control"} bank ${ROD_BANKS[site.bank].name}${plant.rodSet.isGrey(site.bank) ? " (grey rods)" : ""}: ${Math.round(insertion * 100)}% inserted` : "");

    if (mode === "rods") {
      if (!site) return { id: name, name, title };
      return {
        id: name,
        name: ROD_BANKS[site.bank].name,
        title,
        bold: true,
        ink: "#fff",
        fill: `rgba(${plant.rodSet.isGrey(site.bank) ? GREY : BLUE},${insertion.toFixed(2)})`,
      };
    }
    return { id: name, name, title, bold: !!site, ...heat(mode === "power" ? power / 1.5 : (temp - 500) / 1300) };
  }));

  return (
    <>
      <div className="scrn p-4 pb-2 inline-block">
        <ReactorSlice rows={rows} />
        <div className="flex items-center justify-center gap-2 text-white text-xs mt-1 h-4">
          {mode === "rods" ? (
            <>withdrawn <span className="w-32 h-2 border border-[#888]" style={{ background: `linear-gradient(to right, #000, rgb(${BLUE}))` }} /> inserted{plant.rodSet.isGrey(0) && <><span className="w-4 h-2 ml-2 border border-[#888]" style={{ background: `rgb(${GREY})` }} /> grey rods</>}</>
          ) : (
            <>
              {mode === "power" ? "0%" : "500 K"}
              <span
                className="w-40 h-2 border border-[#888]"
                style={{ background: `linear-gradient(to right, ${HEAT.map((c) => `rgb(${c.join(",")})`).join(",")})` }}
              />
              {mode === "power" ? "150%" : "1800 K"}
            </>
          )}
        </div>
      </div>
      <div className="flex gap-2 mt-2">
        {MODES.map((m) => (
          <button key={m.id} data-tip={m.help} className={`btn flex-1 ${mode === m.id ? "selected" : ""}`} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
    </>
  );
}
