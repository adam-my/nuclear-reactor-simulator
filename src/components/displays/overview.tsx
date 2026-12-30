import { Plant } from "@/simulation/plant";
import { RATED_ELECTRIC } from "@/simulation/epr";
import SGControls from "../sg-controls";

export default function Overview({ plant }: { plant: Plant }) {
  const { turbine, cooling, sgs } = plant;
  const capacity = Math.max(0, Math.round((turbine.electricPower / RATED_ELECTRIC) * 100));

  const turbineState = turbine.tripped ? ["Tripped", "text-red"]
    : turbine.breaker ? ["Operational", "text-lime"]
    : turbine.island ? ["House load", "text-yellow"]
    : turbine.rpm > 5 ? [turbine.inSync ? "Ready to sync" : turbine.atSpeed ? "At speed" : "Rolling", "text-yellow"]
    : ["Stopped", "text-white"];
  const towerState = !cooling.available ? ["Vacuum lost", "text-red"]
    : cooling.flow < 0.2 ? ["No flow", "text-red"]
    : cooling.flow < 0.8 ? ["Reduced flow", "text-yellow"]
    : ["Operational", "text-lime"];

  return (
    <div className="flex h-full">
      {[[0, 2], [1, 3]].map((column) => (
        <div key={column[0]} className="flex flex-col">
          {column.map((i) => (
            <div key={i} className="scrn h-1/2 w-40 pt-4 flex flex-col justify-center">
              <SGControls name={`SG-${i + 1}`} sg={sgs[i]} />
            </div>
          ))}
        </div>
      ))}
      <div className="flex flex-col">
        <div className="scrn h-1/2 w-60 flex flex-col justify-center items-center">
          <div className="flex flex-row mt-6">
            <img src="turbine.png" alt="" width={80} />
            <div className="w-28">
              <p className={`${turbineState[1]} text-sm`}>{turbineState[0]}</p>
              <p className="text-white text-sm">{Math.round(turbine.rpm)} rpm</p>
              <p className="text-white text-sm">{Math.round(turbine.steamFlow)} kg/s</p>
            </div>
          </div>
          <p className="text-white mt-4 text-md">Turbine</p>
        </div>
        <div className="scrn h-1/2 w-60 flex flex-col justify-center items-center">
          <div className="flex flex-row mt-6">
            <img src="generator.png" alt="" width={80} className="mr-4" />
            <div className="w-24">
              <p className={`${turbine.breaker ? "text-lime" : "text-white"} text-sm`}>{turbine.breaker ? "On grid" : turbine.island ? "House load" : "Breaker open"}</p>
              <p className="text-white text-sm">{Math.round(turbine.electricPower)} MWe</p>
              <p className="text-white text-sm">{capacity}% Capacity</p>
            </div>
          </div>
          <p className="text-white mt-4 text-md">Generator</p>
        </div>
      </div>
      <div className="scrn flex-1 flex flex-col justify-center items-center">
        <div className="flex flex-row items-center">
          <img src="tower.png" alt="" width={100} className="mb-4 mr-2" />
          <div className="w-40">
            <p className={`${towerState[1]} text-sm`}>{towerState[0]}</p>
            <p className="text-white text-sm">{Math.round(cooling.heatOut)} MWth to air</p>
            <p className="text-white text-sm">Basin {cooling.basinTemp.toFixed(1)} K</p>
            <p className="text-white text-sm">Condenser {cooling.condenserTemp.toFixed(1)} K</p>
            <p className="text-white text-sm">Outside {cooling.ambient.toFixed(1)} K</p>
          </div>
        </div>
        <p className="text-white text-md">Cooling Tower</p>
      </div>
    </div>
  );
}
