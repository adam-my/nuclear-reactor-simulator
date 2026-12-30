import { Plant } from "./plant";
import { SYNC_RPM } from "./turbine";

export type GuideStep = { title: string; how: string; why: string; done: boolean };

/** Startup checklist. Steps are evaluated live, so the first open one is what to do next. */
export function startupSteps(p: Plant): GuideStep[] {
  const r = p.reactor;
  const online = p.turbine.breaker;
  return [
    {
      title: "Coolant circulating",
      how: "Switch RCP-1 to RCP-4 on. If the reactor is tripped, press Reset trips.",
      why: "The primary pumps carry heat from the core to the steam generators. Without flow the fuel overheats.",
      done: !r.scrammed && p.sgs.every((sg) => sg.pump.running),
    },
    {
      title: "Make the reactor critical",
      how: "Withdraw the rods to 62% and wait. It takes a few minutes, so set the clock to 10x.",
      why: "Rods absorb neutrons. At some point each fission triggers exactly one more: the chain reaction sustains itself. Go slowly, power grows exponentially.",
      done: r.neutrons > 0.01,
    },
    {
      title: "Raise power above 15%",
      how: "Withdraw the rods to about 60%.",
      why: "As the fuel heats up it absorbs more neutrons, so power settles by itself. The TBV dumps the steam nobody uses yet.",
      done: r.neutrons > 0.15 || (online && r.neutrons > 0.1),
    },
    {
      title: `Spin the turbine to ${SYNC_RPM} rpm`,
      how: "Switch the rods to Auto, then set the turbine load to 30%.",
      why: "On automatic the rods hold 25% power until the turbine needs more. The grid runs at 50 Hz. A 4-pole generator must turn at exactly 1500 rpm before it may be connected.",
      done: online || p.turbine.atSpeed,
    },
    {
      title: "Connect to the grid",
      how: "Open the Grid tab and press Sync when the two waves line up.",
      why: "Connecting out of step would wrench the generator round. Once locked to the grid, more steam means more power, not more speed.",
      done: online,
    },
    {
      title: "Meet the demand",
      how: "Raise the turbine load to the demand, or press Follow grid. Set Boron to Auto to make up for xenon.",
      why: "The turbine takes heat out, so the coolant cools down and the rods withdraw until the reactor makes as much heat again. Producing far more than the demand pushes the generator out of phase, and it disconnects.",
      done: online && p.electricPower > 0.95 * p.demand,
    },
  ];
}
