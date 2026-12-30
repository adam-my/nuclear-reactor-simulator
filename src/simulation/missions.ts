import { MINUTE } from "./clock";
import { temperatureProgram } from "./control";
import { RATED_ELECTRIC } from "./epr";
import type { Plant, ScenarioId } from "./plant";
import { TOTAL_STEAM } from "./steam-generator";
import { sum } from "./util";

/** Controls that stay locked in a mission until they have been taught. */
export type ControlId =
  | "clock" | "load" | "rate" | "follow" | "sync" | "boron" | "options"
  | "rods" | "modes" | "drives" | "offset" | "trips" | "breaker"
  | "pumps" | "acp" | "efwp" | "msrt" | "edg" | "silence" | "reset"
  | "Flow" | "Core" | "Primary" | "Trends" | "Reactivity" | "Grid" | "Safety" | "Instructor" | "Overview";
/** Things to look at. They are never locked. */
export type ReadoutId = "mwe" | "mwth" | "tavg" | "alarms" | "Guide";

/** What the operator is looking at, as far as tasks depend on it. */
export type View = { display: string };

type Common = {
  title: string;
  /** What to do or to know, in two short sentences at most. */
  text: string;
  /** Lights up on the control panel. */
  spot: readonly (ControlId | ReadoutId)[];
};

export type Task = Common & (
  | { kind: "read" }
  | { kind: "ask"; choices: readonly [string, string]; answer: 0 | 1; why: string }
  | {
    kind: "do";
    done: (p: Plant, view: View) => boolean;
    /** How long it has to stay that way, plant seconds. */
    hold?: number;
    /** What just happened, shown once the task is done. */
    why: string;
  }
);

/** An extra star, and what loses it. */
export type Challenge = { label: string; lost: (p: Plant, t: Training) => boolean };

export type Mission = {
  id: string;
  title: string;
  summary: string;
  scenario: ScenarioId;
  /** Rough playing time, minutes. */
  minutes: number;
  /** Controls that work in this mission. */
  controls: readonly ControlId[];
  /** Those that it is about, in words. */
  teaches: string;
  setup?: (p: Plant) => void;
  tasks: readonly Task[];
  /** Why the mission is over, if it is. */
  failure: (p: Plant) => string | null;
  challenges: readonly [Challenge, Challenge];
  learned: readonly string[];
};

/** How far the coolant is from its target temperature, K. */
export const temperatureError = (p: Plant) => p.coolantTemp - temperatureProgram(p.turbine.steamFlow / TOTAL_STEAM);
const output = (p: Plant) => p.electricPower / RATED_ELECTRIC;
const onDemand = (p: Plant) => p.turbine.breaker && Math.abs(p.surplus) < 0.05 * RATED_ELECTRIC;

/** What the event log says about a trip, such as "REACTOR TRIP: primary pressure low." */
const tripped = (p: Plant) => {
  const name = p.reactor.scrammed ? "REACTOR TRIP" : p.turbine.tripped ? "TURBINE TRIP" : null;
  // The operator may have cleared the log since.
  return name && (p.log.findLast((l) => l.text.startsWith(name))?.text ?? `${name}.`);
};

const NO_MISTAKES: Challenge = { label: "Answer every question right the first time", lost: (_, t) => t.mistakes > 0 };
const CLEAN_SYNC: Challenge = {
  label: "Connect with the waves less than 10° apart",
  lost: (p) => p.turbine.syncAngle !== null && Math.abs(p.turbine.syncAngle) >= 10,
};
/** @param minutes plant time */
const within = (label: string, minutes: number, done: (p: Plant) => boolean): Challenge => {
  return { label: `${label} within ${minutes} minutes on the plant clock`, lost: (p, t) => p.time > minutes * MINUTE && !t.reached(label, done(p)) };
};

const BASIC: readonly ControlId[] = ["clock", "load", "silence", "Overview", "Flow", "Trends"];

const FIRST_SHIFT: Mission = {
  id: "first-shift",
  title: "First shift",
  summary: "Everything runs. Learn to read the plant and to give the grid what it asks for.",
  scenario: "power",
  minutes: 4,
  controls: [...BASIC, "follow", "Grid"],
  teaches: "turbine load, clock, screens",
  tasks: [
    {
      kind: "read", title: "Welcome, operator", spot: ["mwth"],
      text: "The reactor splits uranium atoms and makes heat: 4590 megawatts of it, the red number. Dimmed controls come in later missions.",
    },
    {
      kind: "ask", title: "Where does it go?", spot: ["mwth", "mwe"],
      text: "Only 1770 megawatts leave as electricity, the green number. Where does the rest of the heat go?",
      choices: ["Cooling tower", "Into the grid"], answer: 0,
      why: "Steam has to condense again before it can go round once more, and that heat leaves through the cooling tower. Every steam plant loses more than half this way.",
    },
    {
      kind: "do", title: "Follow the heat", spot: ["Flow"],
      text: "Open the Flow tab. Hot water leaves the reactor, boils other water in the steam generators, and that steam drives the turbine.",
      done: (_, view) => view.display === "Flow",
      why: "The two circuits never mix. The orange and blue water has touched the fuel and stays inside. The white steam is clean.",
    },
    {
      kind: "do", title: "Ease off", spot: ["load"],
      text: "The grid needs less right now. Drag the turbine load to about 80%.",
      done: (p) => Math.abs(p.turbine.target - 0.8) < 0.025,
      why: "The steam valves now close bit by bit, 5% per minute. A power plant is heavy: nothing here happens at once.",
    },
    {
      kind: "do", title: "Speed up time", spot: ["clock"],
      text: "Press 10x and watch both numbers at the top until the output is down to 80%. The clock falls back to 1x whenever you are needed.",
      done: (p) => Math.abs(output(p) - 0.8) < 0.01,
      why: "You only touched the turbine, but the reactor makes less heat too. Less steam taken leaves the water warmer, and the control rods went in by themselves to correct that.",
    },
    {
      kind: "ask", title: "Think ahead", spot: ["tavg"],
      text: "Suppose you raise the load again: the turbine takes more steam. What happens to the reactor's cooling water first?",
      choices: ["It gets hotter", "It gets colder"], answer: 1,
      why: "More steam carries more heat away, so the water cools. The rods then move out until the reactor makes as much heat as the turbine takes. The reactor follows the turbine.",
    },
    {
      kind: "do", title: "Meet the demand", spot: ["Grid", "load", "follow"], hold: 60,
      text: "The Grid tab shows what the customers need. Set the load to match it within 5% for a minute. 100% is 1770 megawatts.",
      done: onDemand,
      why: "Electricity cannot be stored in the wires. Somebody has to make exactly what is used, every second. Follow grid would do this for you all day long.",
    },
  ],
  failure: tripped,
  challenges: [NO_MISTAKES, within("Meet the demand", 25, onDemand)],
  learned: [
    "Heat becomes steam, steam turns the turbine, the rest leaves through the cooling tower.",
    "You set the turbine load, and the reactor follows it.",
    "Changes take minutes. The clock helps, and stops for you when something happens.",
  ],
};

const BY_HAND: Mission = {
  id: "by-hand",
  title: "Hands on the rods",
  summary: "Switch the automatic control off and hold the reactor's temperature yourself.",
  scenario: "power",
  minutes: 6,
  controls: [...BASIC, "rods", "modes", "Reactivity"],
  teaches: "control rods, coolant temperature",
  // Boron would quietly correct what the player does with the rods.
  setup: (p) => { p.boronMode = "hold"; },
  tasks: [
    {
      kind: "do", title: "Take over", spot: ["modes"],
      text: "Until now a computer moved the control rods. Set Rod control to Sequence to move them yourself.",
      done: (p) => p.rodMode === "sequence",
      why: "In Sequence the banks move as a team: P1 goes in first, and each bank follows when the one before is half way in.",
    },
    {
      kind: "do", title: "Push the rods in", spot: ["rods"],
      text: "Drag the knob of P1 down to about 70%. The scales at the top right show where the rods really are.",
      done: (p) => p.rodDemand[0] > 0.65,
      why: "Rods soak up neutrons, and neutrons keep the chain reaction going. Fewer neutrons, less power. Rods crawl at 18% per minute, unless you trip the reactor: then they fall.",
    },
    {
      kind: "ask", title: "Predict it", spot: ["tavg"],
      text: "The reactor makes a little less heat now, but the turbine takes as much as before. What happens to Tavg, the coolant temperature?",
      choices: ["It falls", "It rises"], answer: 0,
      why: "More heat goes out than comes in. Tavg is the most important number for rod control: it tells you whether reactor and turbine are in balance.",
    },
    {
      kind: "do", title: "See for yourself", spot: ["tavg", "clock"],
      text: "Compare the two temperatures next to Tavg: now / target. Wait until the coolant is more than 1 K below its target. 10x helps.",
      done: (p) => temperatureError(p) < -1,
      why: "Colder water slows neutrons down better, and that gives the power a push. So the reactor partly corrects itself. This is what makes this type of reactor stable.",
    },
    {
      kind: "do", title: "Bring it back", spot: ["rods", "tavg"], hold: 60,
      text: "Pull P1 out until Tavg stays within 1 K of its target for a minute. Move a few percent, then wait and see.",
      done: (p) => Math.abs(temperatureError(p)) < 1,
      why: "Small steps and patience: the temperature answers a minute late. Those who chase it end up swinging back and forth.",
    },
    {
      kind: "do", title: "Now with a moving target", spot: ["load", "rods", "tavg"], hold: 60,
      text: "Lower the turbine load to 90% and push the rods in as it falls. Finish with Tavg within 1.5 K of the target for a minute.",
      done: (p) => Math.abs(output(p) - 0.9) < 0.02 && Math.abs(temperatureError(p)) < 1.5,
      why: "Less load, less steam, warmer water: the rods have to go in. You have just done by hand what the automatic control does all day.",
    },
    {
      kind: "do", title: "Hand it back", spot: ["modes"],
      text: "Set Rod control to Auto again.",
      done: (p) => p.rodMode === "auto",
      why: "Good operators know what the automatic control is doing, so that they notice when it does something odd.",
    },
  ],
  failure: tripped,
  challenges: [NO_MISTAKES, { label: "Never let Tavg get more than 5 K off its target", lost: (p) => Math.abs(temperatureError(p)) > 5 }],
  learned: [
    "Rods in: fewer neutrons, less power. Rods out: more.",
    "Tavg shows the balance between reactor and turbine.",
    "Cold water raises the power, hot water lowers it. The reactor steadies itself.",
  ],
};

const STARTUP: Mission = {
  id: "startup",
  title: "Wake the reactor",
  summary: "From a sleeping reactor to electricity in the wires, step by step.",
  scenario: "standby",
  minutes: 8,
  controls: [...BASIC, "follow", "sync", "boron", "rods", "modes", "Reactivity", "Grid"],
  teaches: "startup, turbine, synchronising",
  tasks: [
    {
      kind: "ask", title: "How do you light it?", spot: ["rods"],
      text: "The plant is hot and the pumps run, but all control banks are in and swallow the neutrons. How do you start the chain reaction?",
      choices: ["Pull rods out", "Heat it up"], answer: 0,
      why: "There are always a few neutrons around. Once the rods leave enough of them alive, each fission triggers the next one.",
    },
    {
      kind: "do", title: "Pull the rods", spot: ["rods"],
      text: "Drag P3 up to 50%. P5 and P4 leave the core first, all by themselves. Not further: too fast is how reactors get hurt.",
      done: (p) => p.rodDemand[2] < 0.56 && p.rodDemand[2] > 0.44,
      why: "At this speed it takes ten minutes. That is on purpose.",
    },
    {
      kind: "do", title: "Wait for criticality", spot: ["clock", "mwth"],
      text: "Press 10x. For minutes nothing seems to happen, and then the power doubles and doubles again.",
      done: (p) => p.reactor.neutrons > 0.01,
      why: "The reactor is critical. That sounds like danger, but it only means that every fission triggers exactly one more: it runs.",
    },
    {
      kind: "do", title: "Raise the power", spot: ["rods"],
      text: "Drag P3 to 30% and wait until the reactor makes 15% of its power, about 700 megawatts of heat.",
      done: (p) => p.reactor.neutrons > 0.15,
      why: "The power stopped rising by itself. Hot fuel swallows more neutrons, which works like a brake that is always on.",
    },
    {
      kind: "do", title: "Let the computer hold it", spot: ["modes"],
      text: "Set Rod control to Auto. It needs 15% power to work.",
      done: (p) => p.rodMode === "auto",
      why: "The steam goes straight to the condenser for now, through the bypass. Time to put it to use.",
    },
    {
      kind: "do", title: "Spin the turbine", spot: ["load", "clock"],
      text: "Set the turbine load to 30% and wait for 1500 revolutions per minute.",
      done: (p) => p.turbine.atSpeed,
      why: "Hundreds of tonnes of steel now turn 25 times a second. The generator has two pairs of poles, so that makes 50 waves a second, the same as the grid.",
    },
    {
      kind: "do", title: "Catch the wave", spot: ["Grid", "sync"],
      text: "Open the Grid tab. Press Sync when the two waves lie on top of each other. The closer, the better.",
      done: (p) => p.turbine.breaker,
      why: "You are on the grid. Closing the breaker out of step would throw the whole rotor into place with one violent jolt.",
    },
    {
      kind: "do", title: "Light up the cities", spot: ["load", "follow", "clock"],
      text: "Raise the load until your output is within 5% of the demand on the Grid tab. Or press Follow grid.",
      done: onDemand,
      why: "From sleep to electricity for more than a million homes. A real plant takes many hours for this.",
    },
  ],
  failure: tripped,
  challenges: [CLEAN_SYNC, NO_MISTAKES],
  learned: [
    "Critical means that the chain reaction keeps itself going. It is the normal state.",
    "Hot fuel is a brake, so the power settles by itself.",
    "A generator has to be in step with the grid before it connects.",
  ],
};

const LOST_GRID: Mission = {
  id: "lost-grid",
  title: "The lines go down",
  summary: "Drop from full power to a whisper without stopping the reactor, then come back.",
  scenario: "power",
  minutes: 5,
  controls: [...BASIC, "follow", "sync", "trips", "breaker", "rate", "reset", "Grid", "Core"],
  teaches: "breaker, alarms, bypass, load rate",
  tasks: [
    {
      kind: "ask", title: "Think first", spot: [],
      text: "Lightning is about to take out the power line. All at once nothing holds the turbine back any more. What will it do?",
      choices: ["Slow down", "Speed up"], answer: 1,
      why: "Steam keeps pushing, but the grid no longer resists. The steam valves have to slam shut within a fraction of a second.",
    },
    {
      kind: "do", title: "Cut the line", spot: ["breaker"],
      text: "Do not wait for the lightning: press Open breaker.",
      done: (p) => !p.turbine.breaker,
      why: "A whole bank of rods fell in to cut the power quickly. The generator now makes just the 120 megawatts that the plant needs for its own pumps: house load.",
    },
    {
      kind: "do", title: "Read the alarms", spot: ["alarms", "silence"],
      text: "Yellow tiles want attention, red ones action. Hover one to see what it means, then press Silence all.",
      done: (p) => p.buzzer === null,
      why: "Silencing only stops the blinking. A tile stays lit until its cause is gone, so nothing gets forgotten.",
    },
    {
      kind: "do", title: "Where does the steam go?", spot: ["Flow"],
      text: "Open the Flow tab and find MSB. The reactor still makes far more steam than the turbine takes.",
      done: (_, view) => view.display === "Flow",
      why: "The bypass sends it past the turbine, straight into the condenser. That is how the reactor can keep going at 25%, ready to return.",
    },
    {
      kind: "do", title: "Let it settle", spot: ["clock", "mwth"], hold: 60,
      text: "Wait until the reactor holds about 25% of its power for a minute. 10x helps.",
      done: (p) => p.reactor.neutrons > 0.2 && p.reactor.neutrons < 0.3,
      why: "Many plants cannot do this and have to shut down. Then xenon builds up in the core, which can keep them from restarting for a day.",
    },
    {
      kind: "do", title: "The line is back", spot: ["Grid", "sync"],
      text: "Open the Grid tab and press Sync when the waves line up.",
      done: (p) => p.turbine.breaker,
      why: "The load now climbs on its own to where the slider still stands, at the rate you pick next to it: 5% per minute.",
    },
    {
      kind: "do", title: "Back to work", spot: ["follow", "rate", "clock"],
      text: "Press Follow grid, or set the load yourself, and get within 5% of the demand.",
      done: onDemand,
      why: "From full power to house load and back without stopping the reactor. That is one of the hardest things a plant is designed for.",
    },
  ],
  failure: tripped,
  challenges: [CLEAN_SYNC, within("Be back on the demand", 60, onDemand)],
  learned: [
    "House load: the plant feeds itself and stays ready.",
    "Yellow asks for attention, red for action. Silencing does not solve anything.",
    "The bypass takes the steam that the turbine cannot.",
  ],
};

const feeding = (p: Plant) => p.emergencyFeedPump.running;

const BLACKOUT: Mission = {
  id: "blackout",
  title: "Lights out",
  summary: "The grid fails, the plant goes dark and the diesel is off. Keep the core cool for eight hours.",
  scenario: "blackout",
  minutes: 5,
  controls: [...BASIC, "acp", "efwp", "edg", "msrt", "reset", "Primary"],
  teaches: "decay heat, diesel, emergency pumps",
  tasks: [
    {
      kind: "do", title: "Something is wrong", spot: ["alarms"],
      text: "A storm shakes the lines. Keep your eyes on the alarm tiles.",
      done: (p) => p.reactor.scrammed,
      why: "The grid is gone and the pumps have stopped. All rods fell in by themselves, and the chain reaction is over. You did not have to do anything for that.",
    },
    {
      kind: "ask", title: "Is it safe now?", spot: ["mwth"],
      text: "The chain reaction has stopped. Can you go home?",
      choices: ["Yes, it is off", "No, it still heats"], answer: 1,
      why: "What the fissions left behind keeps decaying. Look at the red number: that is still enough heat to boil a swimming pool dry every day. It melted the cores at Fukushima.",
    },
    {
      kind: "do", title: "Get power", spot: ["edg"],
      text: "Switch the diesel generator EDG on. It takes a few seconds to start.",
      done: (p) => p.diesel.running,
      why: "It is far too small for the big pumps, but it can run two small ones. A real EPR has six diesels, and the four large ones start by themselves.",
    },
    {
      kind: "do", title: "Give it water", spot: ["efwp", "acp"],
      text: "Switch on EFWP, the emergency feedwater pump, and ACP, which moves the primary water a little.",
      done: (p) => feeding(p) && p.auxCoolantPump.running,
      why: "The water in the steam generators boils off and carries the heat outside. The steam has not touched the fuel. Without new water they would be dry in two hours.",
    },
    {
      kind: "do", title: "Hold out", spot: ["clock"],
      text: "The grid will be back after eight hours. Speed up to 600x and watch the red number shrink. Go back up when an alarm slows the clock.",
      done: (p) => p.time > 60 && p.gridAvailable,
      why: "Eight hours without the grid, and the fuel is as good as new. All it took was a diesel, a small pump and water.",
    },
  ],
  failure: (p) => (p.reactor.integrity < 1 ? "The fuel is damaged: it got too hot without cooling." : null),
  challenges: [NO_MISTAKES, within("Feed the steam generators", 10, feeding)],
  learned: [
    "A reactor that is shut down still makes heat, for days.",
    "Cooling needs water, and the water needs power.",
    "Everything important exists several times over. Here, only you stood between one switch and disaster.",
  ],
};

export const MISSIONS: readonly Mission[] = [FIRST_SHIFT, BY_HAND, STARTUP, LOST_GRID, BLACKOUT];

/** One attempt at a mission. Tasks come one at a time, and what is done stays done. */
export class Training {
  index = 0;
  /** The task is done or the question answered, and the explanation is on the screen. */
  explaining = false;
  /** The answer that was just given is wrong. */
  wrong = false;
  mistakes = 0;
  finished = false;
  failure: string | null = null;
  readonly lost = [false, false];
  private since: number | null = null;
  private readonly milestones = new Set<string>();

  constructor(readonly mission: Mission) {}

  get task(): Task {
    return this.mission.tasks[this.index];
  }

  get over() {
    return this.finished || this.failure !== null;
  }

  /** One for finishing, and one for each challenge. */
  get stars() {
    return this.finished ? 1 + sum(this.lost.map((lost) => (lost ? 0 : 1))) : 0;
  }

  /** Whether something has been achieved, now or before. */
  reached(name: string, now: boolean) {
    if (now) this.milestones.add(name);
    return this.milestones.has(name);
  }

  /** Compares the plant with the present task. Call it often. @returns whether anything has changed for the player */
  observe(p: Plant, view: View): boolean {
    if (this.over) return false;
    const { task, mission } = this;
    const lost = mission.challenges.map((c, i) => this.lost[i] || c.lost(p, this));
    let changed = lost.some((l, i) => l !== this.lost[i]);
    this.lost.splice(0, lost.length, ...lost);

    this.failure = mission.failure(p);
    if (this.failure) return true;

    if (task.kind === "do" && !this.explaining) {
      if (!task.done(p, view)) this.since = null;
      else {
        this.since ??= p.time;
        if (p.time - this.since >= (task.hold ?? 0)) this.explaining = changed = true;
      }
    }
    return changed;
  }

  answer(choice: number) {
    const { task } = this;
    if (task.kind !== "ask" || this.explaining) return;
    this.wrong = choice !== task.answer;
    if (this.wrong) this.mistakes++;
    this.explaining = true;
  }

  /** On to the next task, once this one is read, answered or done. */
  next() {
    if (this.over || !(this.explaining || this.task.kind === "read")) return;
    this.explaining = this.wrong = false;
    this.since = null;
    if (this.index === this.mission.tasks.length - 1) this.finished = true;
    else this.index++;
  }
}
