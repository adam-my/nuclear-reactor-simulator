import { formatDuration } from "@/simulation/clock";
import { Pump, Valve } from "@/simulation/fluid";
import { Plant } from "@/simulation/plant";
import { fullName } from "@/simulation/glossary";
import { Act } from "@/simulation/use-simulation";
import type { ControlId } from "@/simulation/missions";
import { useCoach } from "./coach";
import Switch from "./switch";

/** Switches that are taught on their own. All others belong together. */
const LESSONS: Record<string, ControlId> = { ACP: "acp", EFWP: "efwp", MSRT: "msrt", EDG: "edg" };

type Props = { plant: Plant; act: Act };
type Item = {
  name: string;
  /** First line of the tooltip, instead of the full name. */
  title?: string;
  help: string;
  /** Actual state of a valve that can also open by itself. */
  venting?: boolean;
} & ({ pump: Pump; valve?: undefined } | { valve: Valve; pump?: undefined });

/** Lamp shows what the machine really does, the switch what was asked of it. */
function lamp({ pump, valve, venting }: Item) {
  if (venting !== undefined) return venting ? { color: "lime", text: "Open" } : { color: "black", text: "Closed" };
  if (pump?.fault) return { color: "red", text: `Under repair, ${formatDuration(pump.fault)} left` };
  if (pump?.on && !pump.powered) return { color: "red", text: "No power" };
  const value = pump ? pump.speed : valve.position;
  const wanted = pump ? pump.on : valve.open;
  if (value > 0.95) return { color: "lime", text: pump ? "Running" : "Open" };
  if (value < 0.05) return { color: "black", text: wanted ? "Waiting" : pump ? "Stopped" : "Closed" };
  return { color: "yellow", text: "Changing" };
}

export default function SwitchPanel({ plant, act }: Props) {
  const { sgs, feedPumps, cooling } = plant;
  const coach = useCoach();
  const columns: Item[][] = [
    [
      ...sgs.map((sg, i) => ({ name: `RCP-${i + 1}`, pump: sg.pump, help: `Moves water from the core to SG-${i + 1} and back.` })),
      { name: "ACP", pump: plant.auxCoolantPump, help: "Small, but also runs on the diesel." },
    ],
    [
      ...sgs.map((sg, i) => ({ name: `FWV-${i + 1}`, valve: sg.feedValve, help: `Lets feedwater into SG-${i + 1}. Holds 50% by itself while open.` })),
      { name: "EFWP", pump: plant.emergencyFeedPump, help: "Enough to remove decay heat, also runs on the diesel." },
    ],
    [
      ...sgs.map((sg, i) => ({ name: `MSIV-${i + 1}`, valve: sg.steamValve, help: `Lets steam out of SG-${i + 1}.` })),
      {
        name: "MSRT", title: "Hold the main steam relief train open", valve: plant.reliefValve, venting: sgs.some((sg) => sg.reliefFlow > 1),
        help: "Vents steam outside: cools the plant without any power, but uses up steam generator water. While off, it still opens by itself when the steam gets too hot.",
      },
    ],
    [
      ...feedPumps.map((pump, i) => ({ name: `MFWP-${i + 1}`, pump, help: "Returns condensed water to the steam generators. Covers 60% of full power." })),
      ...cooling.pumps.map((pump, i) => ({ name: `CWP-${i + 1}`, pump, help: "Moves cooling water between condenser and cooling tower." })),
      { name: "EDG", pump: plant.diesel, help: "Powers ACP and EFWP when the grid is lost. Has no effect while the grid is available." },
    ],
  ];

  return (
    <div className="inset-panel p-4 ml-2 flex gap-2 flex-1 justify-between">
      {columns.map((items, c) => (
        <div key={c} className="flex flex-col">
          {items.map((item, i) => {
            const { color, text } = lamp(item);
            return (
              <div key={item.name} {...coach(LESSONS[item.name] ?? "pumps", i ? "mt-2" : "")} data-tip={`${item.title ?? fullName(item.name)}\n${item.help} ${text}.`}>
                <p className="flex items-center gap-2">
                  {item.name}
                  <span className="lamp" style={{ backgroundColor: color }} role="img" aria-label={text} />
                </p>
                <Switch
                  label={item.name}
                  active={item.pump ? item.pump.on : item.valve.open}
                  onChange={(on) => act((p) => {
                    if (item.pump) p.switchPump(item.pump, item.name, on);
                    else item.valve.open = on;
                  })}
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
