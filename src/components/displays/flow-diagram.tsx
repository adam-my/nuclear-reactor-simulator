import { SLICES } from "@/simulation/axial";
import { FAST_INJECTION, Plant } from "@/simulation/plant";
import { fullName } from "@/simulation/glossary";
import { FUEL_DAMAGE_TEMP } from "@/simulation/reactor";
import { LOW_LEVEL, NOMINAL_STEAM, TOTAL_STEAM } from "@/simulation/steam-generator";
import { clamp, sum } from "@/simulation/util";
import Pipe, { PumpSymbol, ValveSymbol } from "./pipe";

const FLUIDS = {
  hot: { color: "#d95926", label: "Hot primary water" },
  cold: { color: "#3987e5", label: "Cooled primary water" },
  steam: { color: "#d0d0d0", label: "Steam" },
  feed: { color: "#199e70", label: "Feedwater" },
  cooling: { color: "#9085e9", label: "Cooling water" },
};

const BURST = "M0,-11 L3,-4 L10,-6 L5,0 L10,6 L3,4 L0,11 L-3,4 L-10,6 L-5,0 L-10,-6 L-3,-4 Z";
const SG_Y = [42, 118, 194, 270];

function Label({ x, y, children, color = "#fff", anchor = "start" }: {
  x: number; y: number; children: React.ReactNode; color?: string; anchor?: "start" | "middle" | "end";
}) {
  return <text x={x} y={y} fill={color} fontSize={12} textAnchor={anchor}>{children}</text>;
}

export default function FlowDiagram({ plant }: { plant: Plant }) {
  const { reactor, sgs, turbine, cooling, travel, safeguards } = plant;
  const dumpFlow = plant.dumpFlow / TOTAL_STEAM;
  const primary = { travel: sum(travel.primary) / 4, flow: plant.coreFlow };
  const hot = { color: FLUIDS.hot.color, ...primary };
  const cold = { color: FLUIDS.cold.color, ...primary };
  const steam = { color: FLUIDS.steam.color, travel: sum(travel.steam) / 4, flow: sum(sgs.map((sg) => sg.steamFlow)) / TOTAL_STEAM };
  const feed = { color: FLUIDS.feed.color, travel: sum(travel.feed) / 4, flow: sum(sgs.map((sg) => sg.feedFlow)) / TOTAL_STEAM };
  const turbineSteam = { color: FLUIDS.steam.color, travel: travel.turbine, flow: turbine.steamFlow / TOTAL_STEAM };
  const dump = { color: FLUIDS.steam.color, travel: travel.dump, flow: dumpFlow };
  const coolingWater = { color: FLUIDS.cooling.color, travel: travel.cooling, flow: cooling.flow };
  const broken = plant.leak !== null && plant.leaking;
  const feedSpeed = Math.max(...plant.feedPumps.map((p) => p.speed), plant.emergencyFeedPump.speed);

  return (
    <div className="scrn h-full flex">
      <svg viewBox="0 0 720 312" width={720} height={312} role="img" aria-label="Flow diagram of the plant">
        {/* Shared headers */}
        <Pipe d="M100,110 H140" {...hot} />
        <Pipe d="M140,110 V28" {...hot} />
        <Pipe d="M140,110 V256" {...hot} />
        <Pipe d="M164,56 V208" {...cold} />
        <Pipe d="M164,284 V208" {...cold} />
        <Pipe d="M164,208 H100" {...cold} />
        <Pipe d="M338,28 V90" {...steam} />
        <Pipe d="M338,256 V90" {...steam} />
        <Pipe d="M362,290 V56" {...feed} />
        <Pipe d="M390,90 V206 H430" {...dump} />
        <Pipe d="M338,90 H390" {...steam} />
        <Pipe d="M390,90 H430" {...turbineSteam} />
        <Pipe d="M470,128 V190" {...turbineSteam} />
        <Pipe d="M470,240 V290 H362" {...feed} />
        <Pipe d="M510,204 H620" {...coolingWater} />
        <Pipe d="M620,228 H510" {...coolingWater} />

        {/* One loop per steam generator */}
        {sgs.map((sg, i) => {
          const y = SG_Y[i];
          const note = sg.isolated ? "ISOLATED" : plant.isContaminated(sg) ? "LEAK" : sg.reliefFlow > 1 ? "VENTING" : null;
          return (
            <g key={i}>
              <Pipe d={`M140,${y - 14} H220`} color={FLUIDS.hot.color} travel={travel.primary[i]} flow={sg.flow} />
              <Pipe d={`M220,${y + 14} H164`} color={FLUIDS.cold.color} travel={travel.primary[i]} flow={sg.flow} />
              <Pipe d={`M280,${y - 14} H338`} color={FLUIDS.steam.color} travel={travel.steam[i]} flow={sg.steamFlow / NOMINAL_STEAM} />
              <Pipe d={`M362,${y + 14} H280`} color={FLUIDS.feed.color} travel={travel.feed[i]} flow={sg.feedFlow / NOMINAL_STEAM} />
              <g data-tip={fullName(`RCP-${i + 1}`)}><PumpSymbol x={192} y={y + 14} speed={sg.pump.speed} /></g>
              <g data-tip={fullName(`MSIV-${i + 1}`)}><ValveSymbol x={308} y={y - 14} position={sg.steamValve.position} /></g>
              <g data-tip={fullName(`FWV-${i + 1}`)}><ValveSymbol x={308} y={y + 14} position={sg.feedValve.position} /></g>
              <rect x={220} y={y - 28} width={60} height={56} fill="#000" stroke="#fff" strokeWidth={2} />
              <rect x={222} y={y + 26 - 52 * sg.level} width={56} height={52 * sg.level} fill={sg.level < LOW_LEVEL ? "#a00000" : "#0b4d37"} />
              <g data-tip={fullName(`SG-${i + 1}`)}><Label x={250} y={y - 2} anchor="middle">SG-{i + 1}</Label></g>
              <Label x={250} y={y + 14} anchor="middle">{Math.round(sg.temp)} K</Label>
              {note && <text x={250} y={y - 16} fill={note === "LEAK" ? "#ff0000" : "#ffff00"} fontSize={11} textAnchor="middle">{note}</text>}
            </g>
          );
        })}

        {/* Reactor vessel with fuel and rods */}
        <rect x={24} y={76} width={76} height={160} rx={24} fill="#000" stroke="#fff" strokeWidth={2} />
        {Array.from(reactor.fuelProfile, (temp, i) => {
          const glow = clamp((temp - 500) / (FUEL_DAMAGE_TEMP - 500));
          return <rect key={i} x={36} y={130 + 3.5 * (SLICES - 1 - i)} width={52} height={3.6} fill={`rgb(${Math.round(60 + 195 * glow)},${Math.round(150 * glow * glow)},0)`} />;
        })}
        <rect x={36} y={130} width={52} height={70} fill="none" stroke="#888" />
        {reactor.rods.map((_, b) => (
          <rect key={b} x={38 + b * 8.6} y={62} width={5} height={68 + 68 * reactor.bankPosition(b)} fill="#000" stroke="#fff" />
        ))}
        <Label x={62} y={52} anchor="middle">Reactor</Label>
        <Label x={62} y={254} anchor="middle">{Math.round(reactor.thermalPower)} MWth</Label>
        <Label x={62} y={270} anchor="middle">Fuel {Math.round(reactor.fuelTemp)} K</Label>
        <Label x={62} y={286} anchor="middle">{Math.round(plant.pressurizer.pressure)} bar</Label>
        <Label x={112} y={100}>{Math.round(plant.hotLeg)}</Label>
        <Label x={106} y={226}>{Math.round(plant.coldLeg)}</Label>

        {/* Accidents. A break shows up once the instruments have noticed it. */}
        {safeguards.injection > 0 && <Pipe d="M164,296 V284" color={FLUIDS.cold.color} travel={travel.injection} flow={Math.min(1, safeguards.injection / FAST_INJECTION)} />}
        <g data-tip={`${fullName("IRWST")}: ${Math.round(safeguards.irwst / 1000)} t at ${Math.round(safeguards.irwstTemp)} K`}>
          <rect x={112} y={295} width={94} height={16} fill="#000" stroke="#fff" />
          <Label x={159} y={307} anchor="middle">{safeguards.injection > 0 ? `SI ${Math.round(safeguards.injection)} kg/s` : "IRWST"}</Label>
        </g>
        {broken && <path d={BURST} transform={`translate(${plant.leak?.leg === "hot" ? "120,110" : "132,208"})`} fill="#ff0000" stroke="#ffff00" />}
        {broken && <Label x={4} y={14} color="#ff0000">Break {Math.round(plant.leakWater + plant.leakSteam)} kg/s</Label>}
        {plant.containment.pressure > 1.05 && <Label x={4} y={30}>Containment {plant.containment.pressure.toFixed(1)} bar</Label>}
        {safeguards.rhrHeat > 0 && <Label x={62} y={304} anchor="middle" color="#00ff00">RHR {Math.round(safeguards.rhrHeat)} MW</Label>}

        {/* Turbine, generator, condenser */}
        <line x1={505} x2={560} y1={90} y2={90} stroke="#fff" strokeWidth={4} />
        <image href="turbine.png" x={403} y={52} width={135} height={76} style={{ imageRendering: "pixelated" }} />
        <image href="generator.png" x={545} y={66} width={86} height={48} style={{ imageRendering: "pixelated" }} />
        <ValveSymbol x={414} y={90} position={turbine.governor > 0.005 ? 1 : 0} />
        <Label x={470} y={40} anchor="middle">{Math.round(turbine.rpm)} rpm</Label>
        <Label x={588} y={40} anchor="middle">{Math.round(turbine.electricPower)} MWe</Label>
        <line x1={631} x2={652} y1={90} y2={90} stroke="#fff" strokeWidth={2} />
        <line x1={652} x2={672} y1={90} y2={turbine.breaker ? 90 : 78} stroke={turbine.breaker ? "#00ff00" : "#ff0000"} strokeWidth={3} />
        <line x1={672} x2={690} y1={90} y2={90} stroke="#fff" strokeWidth={2} />
        <Label x={680} y={112} anchor="middle" color={plant.gridAvailable ? "#fff" : "#ff0000"}>{plant.gridAvailable ? "Grid" : "NO GRID"}</Label>
        <rect x={430} y={190} width={80} height={50} fill="#000" stroke="#fff" strokeWidth={2} />
        <Label x={470} y={212} anchor="middle">Condenser</Label>
        <Label x={470} y={230} anchor="middle">{Math.round(cooling.condenserTemp)} K</Label>
        <g data-tip={fullName("MSB")}>
          <ValveSymbol x={410} y={206} position={dumpFlow > 0.005 ? 1 : 0} />
          <Label x={396} y={150}>MSB</Label>
        </g>
        <g data-tip="Feedwater pumps MFWP-1, MFWP-2 and EFWP"><PumpSymbol x={420} y={290} speed={feedSpeed} /></g>
        <Label x={480} y={294}>Feed pumps</Label>
        <g data-tip="Circulating water pumps CWP-1 and CWP-2"><PumpSymbol x={566} y={228} speed={cooling.flow} /></g>
        <image href="tower.png" x={614} y={150} width={96} height={96} style={{ imageRendering: "pixelated" }} />
        <Label x={662} y={262} anchor="middle">Cooling tower</Label>
        <Label x={662} y={278} anchor="middle">{Math.round(cooling.heatOut)} MWth</Label>
      </svg>
      <div className="flex-1 text-white text-xs p-3 pl-0 flex flex-col gap-1.5">
        {Object.values(FLUIDS).map((f) => (
          <p key={f.label} className="flex items-center gap-2">
            <span className="w-4 h-2 shrink-0" style={{ backgroundColor: f.color }} />{f.label}
          </p>
        ))}
      </div>
    </div>
  );
}
