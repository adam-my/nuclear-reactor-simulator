"use client";

import { Plant } from "@/simulation/plant";
import { ROD_GROUPS } from "@/simulation/reactor";
import { fullName } from "@/simulation/glossary";
import { clamp } from "@/simulation/util";
import { useState } from "react";
import ReactorSlice, { generateSlice, SliceCell } from "./reactor-slice";

type Mode = "power" | "temp" | "rods";

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: "power", label: "Neutron flux", help: "Where fission happens. Inserted rods push the power away from them." },
  { id: "temp", label: "Fuel temp", help: "Estimated fuel temperature of each assembly." },
  { id: "rods", label: "Rod map", help: "Which assemblies hold control rods and how deep they are." },
];

const RADIUS = Math.sqrt(74); // in assemblies, gives the 241 fuel assemblies of the EPR
const SLICE = generateSlice(RADIUS);

// Rod sites on every other assembly, arranged in rings of alternating banks.
const BANK_OF_RING = [3, 0, 1, 2];
const SITES = SLICE.flat()
  .filter((c) => c.dx % 2 === 0 && c.dy % 2 === 0)
  .map((c) => ({
    ...c,
    bank: BANK_OF_RING[((Math.abs(c.dx) + Math.abs(c.dy)) / 2) % 4],
    rod: Math.floor(((Math.atan2(c.dy, c.dx) + Math.PI) / (2 * Math.PI)) * 2.999),
  }));
const SITE_BY_NAME = new Map(SITES.map((s) => [s.name, s]));

const NEIGHBOURS = new Map(SLICE.flat().map((cell) => [
  cell.name,
  SITES.map((site) => ({ site, weight: Math.exp(-((cell.dx - site.dx) ** 2 + (cell.dy - site.dy) ** 2) / 3) }))
    .filter((n) => n.weight > 0.02),
]));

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
    let flux = Math.cos((Math.hypot(cell.dx, cell.dy) / (RADIUS + 2)) * (Math.PI / 2));
    for (const { site, weight } of NEIGHBOURS.get(cell.name)!) {
      flux *= 1 - 0.4 * weight * reactor.rods[site.bank][site.rod];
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
    const insertion = site ? reactor.rods[site.bank][site.rod] : 0;
    const title = `${name}: ${(power * 100).toPrecision(2)}% power, ${Math.round(temp)} K`
      + (site ? `\n${fullName(ROD_GROUPS[site.bank])}: ${Math.round(insertion * 100)}% inserted` : "");

    if (mode === "rods") {
      if (!site) return { id: name, name, title };
      return {
        id: name,
        name: ROD_GROUPS[site.bank].slice(3),
        title,
        bold: true,
        ink: "#fff",
        fill: `rgba(57,135,229,${insertion.toFixed(2)})`,
      };
    }
    return { id: name, name, title, bold: !!site, ...heat(mode === "power" ? power / 1.9 : (temp - 500) / 1300) };
  }));

  return (
    <>
      <div className="scrn p-4 pb-2 inline-block">
        <ReactorSlice rows={rows} />
        <div className="flex items-center justify-center gap-2 text-white text-xs mt-1 h-4">
          {mode === "rods" ? (
            <>withdrawn <span className="w-32 h-2 border border-[#888]" style={{ background: "linear-gradient(to right, #000, #3987e5)" }} /> inserted</>
          ) : (
            <>
              {mode === "power" ? "0%" : "500 K"}
              <span
                className="w-40 h-2 border border-[#888]"
                style={{ background: `linear-gradient(to right, ${HEAT.map((c) => `rgb(${c.join(",")})`).join(",")})` }}
              />
              {mode === "power" ? "190%" : "1800 K"}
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
