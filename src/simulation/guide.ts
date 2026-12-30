import { HOUR } from "./clock";
import { OFFSET_BAND } from "./control";
import { Plant } from "./plant";
import { REFERENCE_XENON_OFFSET } from "./reactor";
import { SYNC_RPM } from "./turbine";

export type GuideStep = { title: string; how: string; why: string; done: boolean };

/** Checklist for the present scenario. Steps are evaluated live, so the first open one is what to do next. */
export function guide(p: Plant): { title: string; steps: GuideStep[] } {
  if (p.scenario === "xenon") return { title: "Steady the core", steps: xenonSteps(p) };
  if (p.scenario === "blackout") return { title: "Blackout checklist", steps: blackoutSteps(p) };
  return { title: "Startup checklist", steps: startupSteps(p) };
}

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
      how: "Drag P3 to 50% and wait. The banks leave the core one after the other: P5 and P4 first, then half of P3. It takes 10 minutes, so set the clock to 10x.",
      why: "Rods absorb neutrons. At some point each fission triggers exactly one more: the chain reaction sustains itself. Go slowly, power grows exponentially.",
      done: r.neutrons > 0.01,
    },
    {
      title: "Raise power above 15%",
      how: "Drag P3 to 30%.",
      why: "As the fuel heats up it absorbs more neutrons, so power settles by itself. The MSB sends the steam nobody uses yet to the condenser.",
      done: r.neutrons > 0.15 || (online && r.neutrons > 0.1),
    },
    {
      title: `Spin the turbine to ${SYNC_RPM} rpm`,
      how: "Switch the rods to Auto, then set the turbine load to 30%.",
      why: "Up to 25% load automatic control holds the neutron flux, and from there on the mean coolant temperature. The grid runs at 50 Hz. A 4-pole generator must turn at exactly 1500 rpm before it may be connected.",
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
      why: "The turbine takes heat out, so the coolant cools down and the rods withdraw until the reactor makes as much heat again. Other plants on the grid have to make up for any difference from the demand.",
      done: online && p.electricPower > 0.95 * p.demand,
    },
  ];
}

function xenonSteps(p: Plant): GuideStep[] {
  const calm = p.offsetInBand && !p.reactor.scrammed;
  const band = `${OFFSET_BAND * 100}%`;
  return [
    {
      title: "Hold the power down",
      how: `Open the Core tab. Whenever the dot drifts to the right of the band, drag P3 a few percent further in. The rest is on automatic. Keep it up for 3 hours at 60x.`,
      why: `There is too much xenon in the lower half. It absorbs neutrons there, so the power moves up. Rods come from above and push it back down. The goal is to stay within ${band} of rated power around the reference.`,
      done: calm && p.time > 3 * HOUR,
    },
    {
      title: "Pass the turning point",
      how: "Keep the dot in the band until 9 hours have passed. When it drifts to the left, pull P3 out a little.",
      why: "Where there is much power, xenon burns away now but is made from iodine hours later. That is why the power swings back, about once in 29 hours, if nobody does anything.",
      done: calm && p.time > 9 * HOUR,
    },
    {
      title: "Let the swing die out",
      how: "Follow the reference until xenon is back to its normal shape. Small steps, then wait and see.",
      why: "With an even power the xenon evens out too. Tired of it? Switch the axial offset control to Auto and watch how it does the job.",
      done: calm && p.time > 9 * HOUR && Math.abs(p.reactor.xenonOffset - REFERENCE_XENON_OFFSET) < 0.05,
    },
  ];
}

function blackoutSteps(p: Plant): GuideStep[] {
  const lost = p.time > 5 && !p.gridAvailable;
  const full = p.sgs.every((sg) => sg.level > 0.4);
  return [
    {
      title: "Reactor shut down",
      how: "Nothing to do: the reactor trips by itself when the pumps lose their power.",
      why: "The chain reaction stops within seconds, but what the fissions left behind keeps decaying and makes heat: 6% of full power at first, 1% after two hours.",
      done: p.reactor.scrammed,
    },
    {
      title: "Get power back",
      how: "Switch EDG on.",
      why: "A real EPR has four large diesels that start by themselves, and two small ones in case they all fail. Here someone left the only one switched off.",
      done: p.backupAvailable && (lost || p.gridAvailable) && p.time > 5,
    },
    {
      title: "Feed the steam generators",
      how: "Switch EFWP and ACP on.",
      why: "Decay heat boils the water in the steam generators, and the steam leaves through the MSRT. After about two hours they are dry, and then the primary water starts to boil away.",
      done: p.time > 5 && p.emergencyFeedPump.running,
    },
    {
      title: "Hold out until the grid returns",
      how: "Keep the steam generators filled for 8 hours.",
      why: "As long as there is water to boil, the fuel stays cool.",
      done: p.time > HOUR && p.gridAvailable && full && p.reactor.integrity === 1,
    },
  ];
}
