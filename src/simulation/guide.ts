import { HOUR } from "./clock";
import { OFFSET_BAND } from "./control";
import { RATED_ELECTRIC } from "./epr";
import { FREQUENCY_RANGE } from "./grid";
import { COLD_SHUTDOWN, Plant, SPLIT_TIME } from "./plant";
import { RHR_PRESSURE, RHR_TEMP } from "./safeguards";
import { SYNC_RPM } from "./turbine";

export type GuideStep = { title: string; how: string; why: string; done: boolean };

/** Checklist for the present scenario. Steps are evaluated live, so the first open one is what to do next. */
export function guide(p: Plant): { title: string; steps: GuideStep[] } {
  if (p.scenario === "xenon") return { title: "Steady the core", steps: xenonSteps(p) };
  if (p.scenario === "leak") return { title: "Small break checklist", steps: leakSteps(p) };
  if (p.scenario === "tube") return { title: "Tube rupture checklist", steps: tubeSteps(p) };
  if (p.scenario === "split") return { title: "Grid split checklist", steps: splitSteps(p) };
  if (p.scenario === "power") return { title: "Full power", steps: powerSteps(p) };
  if (p.scenario === "blackout") return { title: "Blackout checklist", steps: blackoutSteps(p) };
  return { title: "Startup checklist", steps: startupSteps(p) };
}

function powerSteps(p: Plant): GuideStep[] {
  return [
    {
      title: "Match the demand",
      how: "The Grid tab shows what the grid needs. Set the turbine load to match it within 5%, or press Follow grid.",
      why: "Electricity is made in the same second as it is used. Other plants have to make up for whatever you deliver too much or too little.",
      done: p.turbine.breaker && Math.abs(p.surplus) < 0.05 * RATED_ELECTRIC,
    },
  ];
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
      done: calm && p.time > 9 * HOUR && Math.abs(p.reactor.xenonOffset - p.rodSet.reference.xenonOffset) < 0.05,
    },
  ];
}

export function splitSteps(p: Plant): GuideStep[] {
  const { turbine, grid } = p;
  const online = turbine.breaker;
  const happened = grid.split || grid.reconnections > 0;
  const saved = grid.reconnections > 0;
  const minutes = Math.max(0, Math.ceil((SPLIT_TIME - p.time) / 60));
  return [
    {
      title: "Make room",
      how: "Set the turbine load to 80%.",
      why: "A plant at full power can only help when there is too much power, never when there is too little. That is why plants on frequency control run below 100%.",
      done: happened || (online && turbine.reference < 0.83),
    },
    {
      title: "Switch on frequency control",
      how: `Open the Grid tab and switch Primary and Secondary on.${happened ? "" : ` The storm arrives in ${minutes} minutes.`}`,
      why: "Primary control reacts to the frequency within seconds, in every plant at once, without anyone asking. Secondary control follows a signal from the grid operator and brings the frequency back over minutes.",
      done: turbine.primaryControl && turbine.secondaryControl,
    },
    {
      title: "Save the region",
      how: happened ? "Raise the turbine load yourself, up to 100%. The lines can be closed again when the frequency is less than 100 mHz away from 50 Hz for a minute." : "Wait for the storm. Use 10x.",
      why: "In Europe one plant hardly matters. In a small region each of your megawatts counts. Below 49 Hz customers are disconnected automatically, and after half an hour the grid operator has to do it by hand.",
      done: saved,
    },
    {
      title: "Make room again",
      how: "Set the load back to 80% and wait for the frequency to settle.",
      why: "On 8 January 2021 Europe really split in two for an hour. The west lost 6000 MW and fell to 49.74 Hz. Primary control and factories that had agreed to be switched off stopped the fall.",
      done: saved && online && turbine.setpoint < 0.83 && Math.abs(grid.deviation) < FREQUENCY_RANGE,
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

/** The last steps are the same after every leak. */
function shutdownSteps(p: Plant, before: boolean): GuideStep[] {
  const { safeguards } = p;
  return [
    {
      title: "Connect residual heat removal",
      how: `Wait for less than ${RHR_PRESSURE} bar and ${RHR_TEMP} K. If the pressure stays too high, switch off one MHSI pump at a time while the margin is above 40 K. Then press Connect RHR.`,
      why: "Steam generators need boiling water, so they cannot cool below 100 °C. The LHSI pumps can: they pump the primary water through coolers.",
      done: before && safeguards.rhr,
    },
    {
      title: "Cold shutdown",
      how: `Wait until the core outlet is below ${COLD_SHUTDOWN} K. 60x helps.`,
      why: "Below 90 °C nothing boils any more, even without pressure. Now the repair can begin.",
      done: p.coldShutdown,
    },
  ];
}

export function leakSteps(p: Plant): GuideStep[] {
  const { safeguards, pressurizer: z } = p;
  const injecting = p.siTime !== null && safeguards.mhsiFlow > 0;
  const refilled = p.siTime !== null && p.time > p.siTime + 60 && p.voids === 0 && p.saturationMargin > 10;
  const cooling = p.siTime !== null && (p.cooldown === "normal" || safeguards.rhr);
  return [
    {
      title: "Notice the leak",
      how: "Open the Safety tab. Watch the pressurizer level and the containment. The reactor trips by itself at 135 bar.",
      why: "A hole of 20 cm² lets out 200 kg of water per second. The charging pumps can replace a tenth of that, so the pressure falls.",
      done: p.leak !== null && p.reactor.scrammed,
    },
    {
      title: "Safety injection",
      how: "Nothing to press: at 115 bar SI starts and the steam pressure goes down to 60 bar. Wait until MHSI delivers.",
      why: "The MHSI pumps only reach 85 bar. The steam generators have to cool the primary circuit first, which lowers its pressure. This is the partial cooldown, an EPR speciality.",
      done: injecting,
    },
    {
      title: "Keep cooling down",
      how: "When the relief setpoint has reached 60 bar, set Cooldown to 50 K/h.",
      why: "The lower the pressure, the less water leaves through the hole, and the more the pumps put in. Only two of four trains work today.",
      done: cooling,
    },
    {
      title: "Fill the circuit again",
      how: "Watch the margin to boiling. It has to get above 10 K, and that takes about an hour at 10x or 60x.",
      why: "As long as the water boils, there is steam in the pipes. The core stays covered as long as more than 62 t of the 290 t are left.",
      done: (cooling && refilled) || safeguards.rhr,
    },
    ...shutdownSteps(p, cooling && z.pressure > 0),
  ];
}

export function tubeSteps(p: Plant): GuideStep[] {
  const leaking = p.sgs.filter((sg) => sg.tubes > 0);
  const found = leaking.some((sg) => p.isContaminated(sg));
  const isolated = leaking.length > 0 && leaking.every((sg) => sg.isolated);
  const released = Math.round(p.sgs.reduce((total, sg) => total + sg.released, 0) / 1000);
  const equal = isolated && p.reactor.scrammed && leaking.every((sg) => sg.leak < 1);
  const quiet = equal && !p.siSignal && p.safeguards.mhsi.every((pump) => !pump.on);
  return [
    {
      title: "Trip the reactor",
      how: "Wait for the SG ACTIVITY alarm, then press Reactor trip.",
      why: "28 kg of primary water per second flow into a steam generator. The charging pumps nearly keep up, so nothing trips by itself. As long as the turbine runs, the condenser holds back most of the activity.",
      done: found && p.reactor.scrammed,
    },
    {
      title: "Isolate the right steam generator",
      how: "On the Safety tab, look for the one with activity and press its Isolate button.",
      why: `Its steam is radioactive. Isolating shuts the steam and feedwater lines and sets its relief train to 100 bar, so that it stays shut. Released so far: ${released} t.`,
      done: isolated,
    },
    {
      title: "Stop the leak",
      how: "Set Cooldown to Partial, and to 50 K/h when 60 bar are reached.",
      why: "Water only leaks while the primary pressure is higher. The other three steam generators cool the primary circuit, until both sides are at the same pressure. The MHSI pumps give up at 85 bar, just below the 100 bar of the relief train. That is no coincidence.",
      done: equal,
    },
    {
      title: "Take back control",
      how: "When the margin is above 20 K and the pressurizer has water, press Reset SI and switch off all MHSI and LHSI pumps.",
      why: "The pumps would hold the pressure at 85 bar. Now water may flow back from the steam generator. It has no boron in it, so keep an eye on the ppm and borate if you like.",
      done: quiet || p.safeguards.rhr,
    },
    ...shutdownSteps(p, isolated),
  ];
}
