import { CONTAINMENT_DESIGN } from "./containment";
import { CONTAINMENT_ALARM, COLD_SHUTDOWN, Plant } from "./plant";
import { CORE_COVERED } from "./pressurizer";
import { LOW_LEVEL } from "./steam-generator";

export type Condition = "good" | "degraded" | "bad";
export type StateFunction = { name: string; condition: Condition; reading: string; help: string };
export type Strategy = { title: string; objective: string };

/** Water in the primary circuit up to the middle of the pipes, kg. Below it a break lets out steam instead of water. */
const MID_LOOP = 100_000;
const SAFE_MARGIN = 10; // K below boiling
const SUBCRITICAL = -1000; // pcm

const worst = (bad: boolean, degraded: boolean): Condition => (bad ? "bad" : degraded ? "degraded" : "good");

/**
 * The six state functions of the "State Oriented Approach" [PCSR 18.3]: after an accident the operators do not have to know
 * what broke. They look at what the plant still can do, and treat the function that is worst off.
 */
export function stateFunctions(p: Plant): StateFunction[] {
  const { reactor, pressurizer, sgs, containment, safeguards } = p;
  const inService = sgs.filter((sg) => !sg.isolated);
  const lowest = inService.length ? Math.min(...inService.map((sg) => sg.level)) : 0;
  const leaking = sgs.filter((sg) => p.isContaminated(sg));
  const margin = Math.round(p.saturationMargin);
  const net = Math.round(reactor.reactivity.net);
  const steaming = inService.some((sg) => sg.level > 0.1 && (sg.pump.running || p.hotLeg > sg.temp - 1));
  const cooled = safeguards.rhr || (steaming && (p.feedFlowing || lowest > LOW_LEVEL));
  const throughBreak = p.bleedValve.open || (p.leak !== null && safeguards.injection > 0);
  return [
    {
      name: "Subcriticality", condition: worst(reactor.scrammed && !reactor.rodsMoving && net > -100, reactor.scrammed && net > SUBCRITICAL),
      reading: reactor.scrammed ? `${net} pcm` : `${Math.round(reactor.neutrons * 100)}% power`,
      help: "Is the chain reaction over, and will it stay that way when the water gets colder? EBS adds boron.",
    },
    {
      name: "Water inventory", condition: worst(p.coreUncovered > 0 || pressurizer.water < CORE_COVERED * 1.1, margin < SAFE_MARGIN - 5 || p.voids > 0),
      reading: p.voids > 0 ? `${Math.round(pressurizer.water / 1000)} t left` : `${margin} K margin`,
      help: "Is there enough water above the core? The margin tells how far the water is from boiling.",
    },
    {
      name: "Heat removal", condition: worst(!cooled && !throughBreak, !cooled),
      reading: safeguards.rhr ? "RHR" : cooled ? "Steam gen." : throughBreak ? "Break" : "None",
      help: "Decay heat must go somewhere: into the steam generators, out through a break, or to the RHR coolers.",
    },
    {
      name: "SG integrity", condition: worst(leaking.some((sg) => !sg.isolated), leaking.length > 0),
      reading: leaking.length ? (leaking.every((sg) => sg.isolated) ? "Isolated" : "Tube leak") : "Tight",
      help: "Radioactive steam means that a tube leaks. The steam generator has to be isolated.",
    },
    {
      name: "SG water", condition: worst(lowest < 0.1, lowest < LOW_LEVEL),
      reading: `${Math.round(lowest * 100)}% lowest`,
      help: "Level of the emptiest steam generator in service. EFWP fills them when the main pumps are gone.",
    },
    {
      name: "Containment", condition: worst(containment.pressure > CONTAINMENT_DESIGN, containment.pressure > CONTAINMENT_ALARM),
      reading: `${containment.pressure.toFixed(1)} bar`,
      help: `The last barrier, built for ${CONTAINMENT_DESIGN} bar. CHRS brings the pressure down.`,
    },
  ];
}

/** What the procedure for this state is called in the EPR control room, and what it wants. */
export function strategy(p: Plant): Strategy {
  const [subcriticality, inventory, heat, tubes] = stateFunctions(p);
  const { reactor, safeguards } = p;
  if (p.coldShutdown) return { title: "Cold shutdown", objective: "Below 90 °C and cooled by RHR. The accident is over." };
  if (subcriticality.condition === "bad") {
    return { title: "Nuclear power control", objective: "Stop the chain reaction: start EBS and borate." };
  }
  if (inventory.condition === "bad") {
    return { title: "Water inventory restoration", objective: "Get water in with every MHSI and LHSI pump. Cool down to lower the pressure, so that they deliver more." };
  }
  if (heat.condition === "bad") {
    return { title: "Feed and bleed", objective: "Refill the steam generators. If that fails, start SI and open the PSV: water in, steam out." };
  }
  if (!reactor.scrammed) {
    if (tubes.condition === "bad" || p.leaking) return { title: "Plant shutdown", objective: "The primary circuit leaks. Trip the reactor." };
    return { title: "Normal operation", objective: "Nothing to do here. This screen wakes up when something breaks." };
  }
  if (tubes.condition !== "good") {
    return tubes.condition === "bad"
      ? { title: "Tube rupture: isolate", objective: "Find the steam generator with activity and isolate it before the relief trains open." }
      : { title: "Cooldown with tube rupture", objective: "Bring the primary pressure down to that of the isolated steam generator, then cool down to RHR." };
  }
  if (safeguards.rhr) return { title: "Residual heat removal", objective: `Cool down below ${COLD_SHUTDOWN} K.` };
  if (p.siSignal || safeguards.injection > 0) {
    return { title: "Cooldown with SI", objective: "Cool down until RHR can be connected. Switch MHSI pumps off one by one when the margin is above 40 K." };
  }
  if (p.leaking || inventory.condition === "degraded") return { title: "Cooldown without SI", objective: "Find out where the water goes and cool down before the pressurizer is empty." };
  return { title: "Hot shutdown", objective: "The plant is stable. Find the cause of the trip, then reset." };
}
