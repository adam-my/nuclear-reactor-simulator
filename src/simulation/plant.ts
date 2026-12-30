import { DAY, formatDuration, HOUR, MINUTE } from "./clock";
import {
  type BoronAction, HEAVY_BANKS, LIGHT_BANKS, MIN_AUTO_POWER, OFFSET_BAND, ReactorControl, sequence, sequenceLength,
  sequencePosition,
} from "./control";
import { Containment, CONTAINMENT_DESIGN } from "./containment";
import { CoolingCircuit } from "./cooling";
import {
  BYPASS_CAPACITY, CORE_INLET, CORE_OUTLET, HOT_SIDE_CAPACITY, LOOPS, PRIMARY_FLOW, PRIMARY_PRESSURE, RATED_ELECTRIC, RATED_THERMAL,
  ROD_SPEED, waterCapacity,
} from "./epr";
import { Pump, Valve } from "./fluid";
import { FREQUENCY_RANGE, GRID_FREQUENCY, LOST_IMPORT, PowerGrid } from "./grid";
import { History } from "./history";
import { type Leak, mixtureFlux, tubeLeak } from "./leak";
import { LETDOWN_ISOLATION, loopMass, Pressurizer } from "./pressurizer";
import {
  CONTROL_BANKS, FUEL_DAMAGE_TEMP, FULL_POWER_RODS, GREY_RODS, POWER_DEFECT, QUARTERS, Reactor,
  ROD_BANKS, SHUTDOWN_BANK,
} from "./reactor";
import { RHR_PRESSURE, RHR_TEMP, Safeguards } from "./safeguards";
import {
  DUMP_PRESSURE, DUMP_TEMP, LOW_LEVEL, NOMINAL_STEAM, RELIEF_ISOLATED, RELIEF_PRESSURE, RELIEF_TEMP, STEAM_ENERGY, SteamGenerator, TOTAL_STEAM, TRIP_LEVEL,
} from "./steam-generator";
import { steamFlows } from "./steam-header";
import { liquidEnthalpy, saturationPressure, saturationTemp, STEAM_TABLE_MAX_TEMP } from "./steam-tables";
import { OVERSPEED_RPM, SYNC_RPM, Turbine } from "./turbine";
import { approach, clamp, sum } from "./util";

const STEP = 0.05; // integration step, s
const LOOP_FLOW = PRIMARY_FLOW / LOOPS; // MW/K carried by one loop at full flow
const NATURAL_CIRCULATION = 0.04; // flow left with every pump stopped
const AUX_COOLANT_FLOW = 0.08;
const FEED_PUMP_CAPACITY = 0.6 * TOTAL_STEAM; // kg/s each
const EMERGENCY_FEED_CAPACITY = 0.06 * TOTAL_STEAM; // kg/s
const REPAIR_TIME = 1.5 * HOUR;
const STUCK_ROD_TIME = 3 * HOUR;
const GRID_OUTAGE = 2 * HOUR;
/** Coping time that utilities ask of new plants [IAEA-TECDOC-1391, section 3.2]. */
export const STATION_BLACKOUT = 8 * HOUR;
const FIRST_EVENT = 3 * HOUR;
/** An alarm that comes back within this time is not reported again, so that cycling valves do not flood the log. */
const QUIET_TIME = 10 * MINUTE;
/** Pipes are drawn as if at most this much time, s, passed between two frames. Faster dashes seem to run backwards. */
const MAX_TRAVEL = 0.2;
/** Iodine and xenon moved towards the bottom (negative) or the top at the start of the xenon scenario. */
const XENON_SWING: [number, number] = [-0.35, 0];

// Reactor trip on primary pressure, bar [PCSR 14.1, table 9].
const HIGH_PRESSURE_TRIP = 166.5;
const LOW_PRESSURE_TRIP = 135;

/**
 * Reactor trip when two coolant pumps or more slow down. The U.S. EPR safety report lists trips on low pump speed and on
 * low flow in two loops. The value is an assumption.
 */
const LOW_PUMP_SPEED = 0.9;

// Chemical and volume control. Assumptions, no published EPR values found.
const DILUTION_FLOW = 10; // kg/s of pure water
const BORATION_FLOW = 2.5; // kg/s of boric acid
const BORIC_ACID = 7000; // ppm of boron in 4% boric acid

// Limitation functions, active with automatic rods. Assumptions, no published EPR values found.
const PUMP_LOST_LIMIT = 0.6; // power with a coolant pump out of service
const FEED_LOST_LIMIT = 0.55; // power with a feedwater pump out of service, below the 60% that one pump can supply
const LOAD_LOST = 0.4; // surplus of reactor power over turbine load that the bypass should not take for long
const LIMITATION_PAUSE = 60; // s for the power to settle before the rods are dropped again
const OFF_DEMAND = 0.1; // of rated output, difference from the demand that lights the alarm
const AUTO_RODS_FROM = 0.15; // power needed to switch automatic rods on
const AUTO_RODS_LOST = 0.05;

// Surveillance of the linear power density at the hottest spot of the core, W/cm.
/** Limiting condition of operation: alarm, no more load, and rods may not make the peak worse [PCSR 4.4, 6.2]. */
export const PEAK_POWER_LIMIT = 470;
/** Second setting, which brings the power down. The report describes it without a value: assumption. */
const PEAK_POWER_REDUCTION = 500;
/** Reactor trip [PCSR 4.4, table 1]. */
export const PEAK_POWER_TRIP = 590;
const PEAK_POWER_RECOVERY = 0.05 / 60; // of rated power per second, once the peak is well below the limit
/** Below this power the axial offset cannot do any harm. Assumption. */
export const OFFSET_MATTERS_ABOVE = 0.3;

// Accidents. Signals of the protection system from [PCSR 14.1, table 9].
export const SI_PRESSURE = 115; // bar
const SI_DELAY = 15; // s until the pumps run [PCSR 14.1]
const SI_DELAY_DIESEL = 40; // s with the diesels
export const PARTIAL_COOLDOWN = 60; // bar
const PARTIAL_RATE = 250 / HOUR; // K/s
export const NORMAL_RATE_PER_HOUR = 50; // K, with both trains of the extra borating system [PCSR 14.4]
const NORMAL_RATE = NORMAL_RATE_PER_HOUR / HOUR; // K/s
const COLDEST_STEAM = 378; // K, the steam generators cannot cool any further
/** The bypass opens below the relief trains during a cooldown: 55 against 60 bar. */
const BYPASS_BELOW_RELIEF = 55 / 60;
/** Distance from boiling that the spray keeps during a cooldown, K, and what it gives up to stop a tube leak. Assumptions. */
const COOLDOWN_MARGIN = 40;
const LEAST_MARGIN = 15;
const LEAST_PRESSURE = 10; // bar
const LETDOWN_RETURNS = 0.2; // level
const PUMP_HEAD_LOST = 0.8; // of the normal pressure rise over the pumps, which goes with the density
/** The report has a trip at 69% and closes the lines at 85% of the narrow range. Assumption for the level used here. */
const HIGH_LEVEL_TRIP = 0.75;
const OVERFILL_LEVEL = 0.85;
/** 40% of the wide range in the report. Below the trip level, like there. */
const EMERGENCY_FEED_LEVEL = 0.28;
/** Distance from boiling, K. Assumption: just below the margin that is left at the low pressure trip. */
const BOILING_TRIP = 3;
const MAX_BORON = 11_000; // ppm
export const COLD_SHUTDOWN = 363; // K
/** Primary water in a steam generator that the monitors at the steam lines notice, kg. Assumption: about 20 s of leak. */
const ACTIVITY_ALARM = 500;
const MAINTENANCE = 2 * DAY;
export const FAST_INJECTION = 200; // kg/s, drawn as fast as a pipe at full flow
const LEAK_STEAM = 100; // kg in the containment
export const CONTAINMENT_ALARM = 1.3; // bar

/** Primary water, kg, at which steam starts to reach a break in the pipes, and at which only steam does [PCSR 14.4, 20 cm2]. */
const PIPE_COVERED = 100_000;
const PIPE_DRY = 80_000;
/** Below the first area, cm2, water and steam separate in the pipes. Above the second they leave together. Fitted to [PCSR 14.5]. */
const SMALL_LEAK = 100;
const LARGE_LEAK = 400;
const MIXTURE_SLIP = 1.5; // steam leaves faster than its share of the mass
/** A strong flow lifts the water up to the hole, so a larger break lets out this much more water before the steam, kg. */
const WATER_LIFTED = 22_000;
/**
 * Steel in touch with the primary water: about 1200 t at 0.5 kJ/(kg K). The vessel alone has 526 t [PCSR 5.3], the rest is
 * an assumption. It gives off its heat in about 100 s. Both fit the time at which the accumulators start in [PCSR 14.5].
 */
const METAL_CAPACITY = 600; // MJ/K
const METAL_TRANSFER = 6; // MW/K

/** Destroyed part of the core at which it no longer holds together. About as much melted at Three Mile Island. */
const CORE_LOST = 0.5;

const ALARM_MESSAGES: Record<string, string> = {
  "SG LEVEL LOW": "Steam generator level low.",
  "STEAM RELIEF": "Steam relief valves open.",
  "COOLANT HOT": "Core outlet close to boiling.",
  "PRIMARY LEAK": "Steam and humidity in the containment: the primary circuit leaks.",
  "SG ACTIVITY": "Radioactive steam: a steam generator tube leaks.",
  "CONT PRESS": "Containment pressure high.",
  "CORE DRY": "Core uncovered: the fuel is no longer cooled.",
  "PRIM PRESS": "Primary pressure out of range.",
  "PZR LEVEL": "Pressurizer level out of range.",
  "PZR SAFETY VLV": "Pressurizer safety valves open: primary water is being lost.",
  "POWER LOST": "Station blackout: no power for any pump.",
  "FLOW LOW": "Core coolant flow low.",
  "REACT HIGH": "Reactor power above rated.",
  "XENON HIGH": "Xenon building up in the core.",
  "AXIAL OFFSET": "Axial offset outside the target band.",
  "LINEAR POWER": "Linear power density above the operating limit: load and rods blocked.",
};

export type AlarmState = "success" | "nominal" | "warning" | "error";
export type Alarm = {
  label: string;
  state: AlarmState;
  /** Lit without blinking or sound: acknowledged or purely informative. */
  steady: boolean;
  help: string;
};
export type LogLevel = "info" | "warning" | "error";
export type LogEntry = { id: number; time: number; level: LogLevel; text: string };
export type BoronMode = BoronAction | "auto";
/** Auto: the controller moves the banks. Sequence: the operator moves them one after the other. Bank: each on its own. */
export type RodMode = "auto" | "sequence" | "bank";
export type Cooldown = "hold" | "partial" | "normal";
export type ScenarioId = "standby" | "power" | "xenon" | "blackout" | "leak" | "tube" | "split";
export type Sample = {
  t: number;
  thermal: number;
  electric: number;
  demand: number;
  hot: number;
  cold: number;
  steam: number;
  rods: number;
  xenon: number;
  pressure: number;
  pressureTarget: number;
  boron: number;
  /** Axial offset of the power and of the xenon, %. */
  offset: number;
  xenonOffset: number;
  /** Fission power, fraction of rated. */
  neutrons: number;
  /** Difference of the grid from 50 Hz, mHz. */
  deviation: number;
  /** Added to the load by primary and secondary control, MW. */
  primaryControl: number;
  secondaryControl: number;
};

export const SCENARIOS: { id: ScenarioId; label: string; help: string }[] = [
  { id: "standby", label: "Startup", help: "Hot, shut down plant. Bring it to power and connect it to the grid." },
  { id: "power", label: "Full power", help: "Plant running at 100%. Follow the grid demand." },
  { id: "xenon", label: "Xenon swing", help: "The power swings between the top and the bottom of the core. Steady it by hand." },
  { id: "split", label: "Grid split", help: "A storm cuts your region off from the rest of Europe. Use primary and secondary control to bring the frequency back." },
  { id: "blackout", label: "Blackout", help: "The grid fails at full power and the diesel is off. Keep the core cool." },
  { id: "leak", label: "Small break", help: "A pipe breaks, and half of the safety injection is out of service. Bring the plant to cold shutdown." },
  { id: "tube", label: "Tube rupture", help: "A tube breaks in one of the steam generators. Find out which one before radioactive steam gets out." },
];

/** Hole of the "Small break" scenario and of the PCC-3 analysis it follows, cm2 [PCSR 14.4]. */
export const SMALL_BREAK = 20;

/** When the lines fail in the "Grid split" scenario, s. */
export const SPLIT_TIME = 15 * MINUTE;

/** MW the grid wants `t` seconds after noon. Highest in the evening, lowest in the early morning. */
export function gridDemand(t: number) {
  return RATED_ELECTRIC * (0.71 + 0.21 * Math.sin((2 * Math.PI * (t - 100 * MINUTE)) / DAY) + 0.04 * Math.sin(t / (61 * MINUTE)));
}

export class Plant {
  time = 0;
  reactor: Reactor;
  sgs: SteamGenerator[];
  turbine = new Turbine();
  cooling = new CoolingCircuit();
  grid: PowerGrid;

  auxCoolantPump = new Pump(false, 3, 3);
  feedPumps = [new Pump(true), new Pump(true)];
  emergencyFeedPump = new Pump(false);
  dumpValve = new Valve(true);
  /** Main steam relief train. Open = held open by the operator. Closed = automatic, opens only when the steam gets too hot. */
  reliefValve = new Valve(false);
  diesel = new Pump(false, 3, 10);

  pressurizer: Pressurizer;

  hotLeg = CORE_OUTLET;
  coldLeg = CORE_INLET;
  /** Steel of the vessel, pipes and tubes, K. It gives its heat to the water when that cools down. */
  metalTemp = CORE_OUTLET;
  coreFlow = 1;
  dumpFlow = 0;
  /** Steam pressure at the turbine relative to rated. */
  private steamDrive = 1;

  safeguards = new Safeguards();
  containment = new Containment();
  /** Hole in the primary circuit. */
  leak: Leak | null = null;
  /** Water and steam that leave through it, kg/s. */
  leakWater = 0;
  leakSteam = 0;
  /** Safety valves of the pressurizer held open by the operator: the bleed of "feed and bleed". */
  bleedValve = new Valve(false);
  /** Safety injection signal: latched until the operator resets it. */
  siSignal = false;
  /** The signal comes again only after the pressure has recovered in between. */
  private siArmed = true;
  /** When the reactor tripped and the safety injection signal came, s. */
  tripTime: number | null = null;
  siTime: number | null = null;
  /**
   * Hold: the steam generators keep their pressure. Partial: down to 60 bar, so that the MHSI pumps can inject.
   * Normal: slowly on towards cold shutdown.
   */
  cooldown: Cooldown = "hold";
  letdownIsolated = false;
  /** Saturation temperature that belongs to the setpoint of the relief trains, K. */
  private reliefTemp = RELIEF_TEMP;
  private siSequence = 0;
  private leakEnthalpy = 0; // MJ/kg

  /** Seconds until the grid returns, 0 = grid available. */
  gridFault = 0;
  boronMode: BoronMode = "hold";
  /** What the boron system is doing, also in automatic mode. */
  boronAction: BoronAction = "hold";
  rodMode: RodMode = "sequence";
  /** Where the operator wants the control banks in sequence mode, in lengths of the core. */
  private sequenceTarget = 0;
  /** Seconds spent with the axial offset outside its band. */
  outOfBand = 0;
  /** The grid operator sets the load target instead of the plant operator. */
  remoteDispatch = false;
  readonly control: ReactorControl;
  autoProtection = true;
  randomEvents = false;

  meltdown = false;

  log: LogEntry[] = [];
  history = new History<Sample>();
  /** Number of error messages so far. The clock slows down when it goes up. */
  alerts = 0;
  /** Distance travelled by the fluid in each circuit, used to animate pipes. */
  travel = { primary: [0, 0, 0, 0], steam: [0, 0, 0, 0], feed: [0, 0, 0, 0], turbine: 0, dump: 0, cooling: 0, injection: 0 };

  private logId = 0;
  private remainder = 0;
  private nextEvent = FIRST_EVENT;
  private nextAlarmCheck = 0;
  private nextLimitation = 0;
  /** Highest power that keeps the linear power density within its limit. */
  private peakPowerLimit = 1;
  private pace = 1;
  /** What the scenario has in store. */
  private scheduled: { at: number; run: () => void } | null = null;
  private acknowledged = new Set<string>();
  /** When each reported alarm was last lit. */
  private announced = new Map<string, number>();

  /** @param rodSet the rod clusters in the core, those of Flamanville 3 unless something else is asked for */
  constructor(public scenario: ScenarioId, readonly rodSet = GREY_RODS) {
    const running = scenario !== "standby";
    this.reactor = new Reactor(running ? FULL_POWER_RODS : [1, 1, 1, 1, 1, 0], rodSet);
    this.control = new ReactorControl(rodSet);
    this.sgs = [0, 1, 2, 3].map(() => new SteamGenerator(true));

    if (running) {
      this.turbine.connectAt(RATED_ELECTRIC);
      this.rodMode = "auto";
      this.boronMode = "auto";
      this.control.reset(this.measurements, this.reactor.targets);
    } else {
      this.sequenceTarget = sequenceLength(CONTROL_BANKS.length);
      this.reactor.makeCold(DUMP_TEMP);
      this.hotLeg = this.coldLeg = this.metalTemp = DUMP_TEMP;
      for (const sg of this.sgs) sg.temp = sg.coldLeg = DUMP_TEMP;
      this.cooling.condenserTemp = this.cooling.basinTemp = this.cooling.ambient;
    }

    this.grid = new PowerGrid(this.surplus);
    this.pressurizer = new Pressurizer(this.hotLeg, this.coldLeg);

    if (scenario === "blackout") {
      this.scheduled = { at: 5, run: () => this.loseGrid(STATION_BLACKOUT, false) };
      this.write("info", "Storm warning: grid operator reports unstable lines.");
    } else if (scenario === "leak") {
      const { mhsi, lhsi } = this.safeguards;
      for (const pump of [mhsi[2], mhsi[3], lhsi[2], lhsi[3]]) pump.fault = MAINTENANCE;
      this.scheduled = { at: 10, run: () => this.startLeak({ area: SMALL_BREAK, leg: "cold" }) };
      this.write("info", "Shift handover: full power. Safety injection trains 3 and 4 are out of service: one for maintenance, one is broken.");
    } else if (scenario === "tube") {
      this.scheduled = { at: 10, run: () => this.breakTube(Math.floor(Math.random() * LOOPS)) };
      this.write("info", "Shift handover: full power. Chemistry reports traces of activity in the steam and keeps an eye on it.");
    } else if (scenario === "split") {
      this.scheduled = { at: SPLIT_TIME, run: () => this.splitGrid() };
      this.write("info", "Shift handover: full power. A storm over Europe has taken out several lines. The grid operator asks for frequency control, and for room to increase the load.");
    } else if (scenario === "xenon") {
      this.reactor.tiltXenon(...XENON_SWING);
      this.setOffsetControl(false);
      this.write("info", "Shift handover: full power. A botched load change left xenon at the bottom of the core, and the power is moving. Axial offset control is on manual.");
    } else {
      this.write("info", running
        ? "Shift handover: plant at full power, rods and boron on automatic. Match the grid demand."
        : "Shift handover: reactor shut down, plant hot. Startup permitted.");
    }
  }

  get gridAvailable() {
    return this.gridFault <= 0;
  }

  /** Power for the main pumps: from the grid, or from the plant's own generator. */
  get mainPower() {
    return this.gridAvailable || this.turbine.island;
  }

  get backupAvailable() {
    return this.mainPower || this.diesel.running;
  }

  get coolantTemp() {
    return (this.hotLeg + this.coldLeg) / 2;
  }

  /** Temperature at which the primary water boils at the current pressure, K. */
  get boilingTemp() {
    return this.pressurizer.boilingTemp;
  }

  /** Part of the core that has lost its water, 0..1. */
  get coreUncovered() {
    return this.pressurizer.uncovered;
  }

  /** Share of the loops filled with steam, 0..1. */
  get voids() {
    return this.pressurizer.voids(this.hotLeg, this.loopTemp);
  }

  /** Distance of the core outlet from boiling, K. The main reading after an accident. */
  get saturationMargin() {
    return this.boilingTemp - this.hotLeg;
  }

  /** The relief trains and the bypass have reached the pressure that the partial cooldown aims for. */
  get partialCooldownDone() {
    return this.reliefTemp <= saturationTemp(PARTIAL_COOLDOWN) + 0.01;
  }

  /**
   * Pressure that heaters and spray hold. During a cooldown it comes down with the temperature, far enough above boiling,
   * and not above the pressure of a leaking steam generator, so that no more water is pushed into it.
   */
  get pressureTarget() {
    if (this.cooldown !== "normal") return PRIMARY_PRESSURE;
    const above = (margin: number) => saturationPressure(Math.min(this.hotLeg + margin, STEAM_TABLE_MAX_TEMP));
    const leaking = this.sgs.filter((sg) => sg.tubes > 0 && sg.isolated).map((sg) => sg.pressure);
    return clamp(Math.min(above(COOLDOWN_MARGIN), ...leaking), Math.max(above(LEAST_MARGIN), LEAST_PRESSURE), PRIMARY_PRESSURE);
  }

  /** The state that every accident procedure aims for: below 90 °C and cooled without the steam generators. */
  get coldShutdown() {
    return this.safeguards.rhr && this.safeguards.rhrHeat > 0 && this.hotLeg < COLD_SHUTDOWN && this.coreUncovered === 0;
  }

  /** Instruments show that primary water goes missing. */
  get leaking() {
    return this.containment.steam > LEAK_STEAM || this.sgs.some((sg) => this.isContaminated(sg));
  }

  /** Something is going on that the automatic diagnosis has a strategy for. */
  get needsDiagnosis() {
    return this.siSignal || this.leaking || this.coreUncovered > 0;
  }

  get feedFlowing() {
    return this.sgs.some((sg) => sg.feedFlow > 1);
  }

  /** A steam generator whose steam is radioactive, because a tube leaks. */
  isContaminated(sg: SteamGenerator) {
    return sg.contamination > ACTIVITY_ALARM;
  }

  /** Pressure at which the relief trains open, bar. */
  get reliefSetpoint() {
    return saturationPressure(this.reliefTemp);
  }

  get demand() {
    return gridDemand(this.time);
  }

  /** Power delivered to the grid minus what it asks for, MW. */
  get surplus() {
    return (this.turbine.breaker ? this.electricPower : 0) - this.demand;
  }

  get electricPower() {
    return this.turbine.electricPower;
  }

  get statusText(): { text: string; tone: "good" | "warn" | "bad" } {
    const r = this.reactor;
    if (this.meltdown) return { text: "CORE MELTDOWN", tone: "bad" };
    if (r.peakFuelTemp > FUEL_DAMAGE_TEMP) return { text: "FUEL DAMAGE", tone: "bad" };
    if (this.coldShutdown) return { text: "COLD SHUTDOWN", tone: "good" };
    if (this.siSignal) return { text: "SAFETY INJECT", tone: "bad" };
    if (r.scrammed) return { text: "REACTOR TRIP", tone: "bad" };
    if (r.neutrons < 1e-3 && r.reactivity.net < 0) return { text: "SUBCRITICAL", tone: "warn" };
    if (r.growthRate > 0.01) return { text: "POWER RISING", tone: "warn" };
    if (r.growthRate < -0.01) return { text: "POWER FALLING", tone: "warn" };
    return { text: "REACTOR STABLE", tone: "good" };
  }

  /** Whether the controller also looks after the axial offset. It leaves that to the operator otherwise. */
  get offsetControl() {
    return this.control.heavyTarget === null;
  }

  setOffsetControl(on: boolean) {
    const { control, reactor } = this;
    control.heavyTarget = on ? null : sequencePosition(HEAVY_BANKS.map((b) => reactor.targets[b]));
  }

  /** Distance of the axial offset from its reference. */
  get offsetError() {
    return this.reactor.axialOffset - this.rodSet.reference.offset;
  }

  /**
   * Whether the difference between the power of the upper and the lower half, as a fraction of rated power (delta I), is
   * close enough to its reference. At low power the same offset is worth less.
   */
  get offsetInBand() {
    const { neutrons } = this.reactor;
    return neutrons < OFFSET_MATTERS_ABOVE || Math.abs(this.offsetError) * neutrons <= OFFSET_BAND;
  }

  setRodTarget(bank: number, insertion: number) {
    if (this.reactor.scrammed) return;
    const first = this.rodMode === "auto" ? HEAVY_BANKS[0] : 0;
    if (this.rodMode === "auto" && !this.offsetControl && bank >= first) {
      this.control.heavyTarget = clamp(insertion + (bank - first) / 2, 0, sequenceLength(HEAVY_BANKS.length));
    } else if (this.rodMode === "bank") this.reactor.targets[bank] = clamp(insertion);
    else this.setSequence(insertion + bank / 2);
  }

  /** Taking the rods in hand switches automatic control off. @param position in lengths of the core, 0 = all out */
  setSequence(position: number) {
    if (this.reactor.scrammed) return;
    this.setRodMode("sequence");
    this.sequenceTarget = clamp(position, 0, sequenceLength(CONTROL_BANKS.length));
  }

  /** Where the operator wants the control banks. The drives may still be on their way there. */
  get rodDemand() {
    const { rodMode, reactor, control } = this;
    if (reactor.scrammed) return reactor.targets.slice(0, SHUTDOWN_BANK);
    if (rodMode === "sequence") return sequence(this.sequenceTarget, CONTROL_BANKS.length);
    if (rodMode === "auto" && control.heavyTarget !== null) {
      return [...LIGHT_BANKS.map((b) => reactor.targets[b]), ...sequence(control.heavyTarget, HEAVY_BANKS.length)];
    }
    return reactor.targets.slice(0, SHUTDOWN_BANK);
  }

  /** The three buttons of the rod drives. Only for manual modes, where they move the whole sequence. */
  driveRods(command: "withdraw" | "stop" | "insert") {
    if (command === "stop") {
      if (this.rodMode === "bank") for (const b of CONTROL_BANKS) this.reactor.targets[b] = this.reactor.bankPosition(b);
      else this.setSequence(sequencePosition(CONTROL_BANKS.map((b) => this.reactor.bankPosition(b))));
    } else this.setSequence(command === "insert" ? Infinity : 0);
  }

  setRodMode(mode: RodMode) {
    if (mode === this.rodMode) return;
    const { reactor } = this;
    if (mode === "auto") {
      if (reactor.scrammed || reactor.neutrons < AUTO_RODS_FROM) {
        this.write("warning", `Automatic rods need more than ${AUTO_RODS_FROM * 100}% reactor power.`);
        return;
      }
      this.control.reset(this.measurements, reactor.targets);
      this.write("info", "Rods on automatic: average temperature and axial offset control.");
    } else if (this.rodMode === "auto") this.write("info", "Rods on manual.");
    if (mode === "sequence") this.sequenceTarget = sequencePosition(reactor.targets.slice(0, SHUTDOWN_BANK));
    this.rodMode = mode;
  }

  switchPump(pump: Pump, name: string, on: boolean) {
    if (on && pump.fault > 0) {
      this.write("warning", `${name} is under repair (${formatDuration(pump.fault)} left).`);
      return;
    }
    pump.on = on;
  }

  scram(cause = "manual reactor trip") {
    if (this.reactor.scrammed) return;
    this.reactor.scram();
    this.tripTime = this.time;
    this.write("error", `REACTOR TRIP: ${cause}.`);
    // Without a reactor the turbine would only drain heat out of the plant.
    if (this.turbine.breaker || this.turbine.island || this.turbine.target > 0) this.tripTurbine("reactor trip");
  }

  tripTurbine(cause = "manual turbine trip") {
    const t = this.turbine;
    if (t.tripped) return;
    t.trip();
    this.write("error", `TURBINE TRIP: ${cause}.`);
  }

  reset() {
    const r = this.reactor;
    if (this.turbine.tripped) {
      const blocker = this.turbineTripCondition();
      if (blocker) this.write("warning", `Turbine reset blocked: ${blocker}.`);
      else {
        this.turbine.tripped = false;
        this.write("info", "Turbine trip reset.");
      }
    }
    if (r.scrammed) {
      const blocker = r.rodsMoving ? "rods still dropping" : this.reactorTripCondition();
      if (blocker) this.write("warning", `Reactor reset blocked: ${blocker}.`);
      else {
        r.scrammed = false;
        r.targets[SHUTDOWN_BANK] = 0;
        this.sequenceTarget = sequenceLength(CONTROL_BANKS.length);
        this.write("info", "Reactor trip reset. Shutdown bank N withdrawing.");
      }
    }
  }

  /** @param value fraction of rated electric power */
  setLoad(value: number) {
    if (this.turbine.tripped) {
      this.write("warning", "Turbine is tripped. Press Reset trips first.");
      return;
    }
    this.turbine.target = clamp(Math.round(value * 100) / 100);
    this.remoteDispatch = false;
  }

  disconnectGrid() {
    if (!this.turbine.breaker) return;
    this.turbine.disconnect();
    this.write("info", "Generator disconnected from the grid. It now powers only the plant itself.");
  }

  connectGrid() {
    const t = this.turbine;
    if (t.breaker) return;
    if (!this.gridAvailable) this.write("warning", "Cannot synchronise: no grid.");
    else if (t.tripped) this.write("warning", "Cannot synchronise: turbine is tripped.");
    else if (!t.atSpeed) this.write("warning", `Cannot synchronise: ${Math.round(t.rpm)} rpm, need ${SYNC_RPM}.`);
    else if (!t.inSync) this.write("warning", `Cannot synchronise: ${Math.round(Math.abs(t.phase))}° out of phase. Wait until the waves line up.`);
    else {
      t.connect();
      this.write("info", "Generator synchronised to the grid.");
    }
  }

  clearLog() {
    this.log = [];
  }

  silence(level: "warning" | "all") {
    for (const a of this.alarms()) {
      if (a.state === "warning" || (level === "all" && a.state === "error")) this.acknowledged.add(a.label);
    }
  }

  advance(seconds: number) {
    this.run(seconds, false);
  }

  /** Like `advance`, but stops at the first new error message. @returns whether there was one */
  advanceUntilAlert(seconds: number) {
    return this.run(seconds, true);
  }

  private run(seconds: number, stopAtAlert: boolean) {
    const alerts = this.alerts;
    this.pace = Math.min(1, MAX_TRAVEL / seconds);
    this.remainder += seconds;
    while (this.remainder >= STEP && !this.meltdown) {
      this.remainder -= STEP;
      this.step(STEP);
      if (this.time >= this.nextAlarmCheck) this.announceAlarms();
      if (stopAtAlert && this.alerts > alerts) this.remainder = 0;
    }
    return this.alerts > alerts;
  }

  private step(dt: number) {
    this.time += dt;
    const { reactor, sgs, turbine, cooling } = this;

    this.stepElectrical(dt);

    for (const sg of sgs) {
      sg.flow = Math.max(sg.pump.speed, NATURAL_CIRCULATION) + AUX_COOLANT_FLOW * this.auxCoolantPump.speed;
    }
    const totalFlow = sum(sgs.map((sg) => sg.flow));
    this.coreFlow = Math.min(1, totalFlow / 4);
    this.coldLeg = sum(sgs.map((sg) => sg.flow * sg.coldLeg)) / totalFlow;

    this.stepControl(dt);
    this.stepBoron(dt);

    const voids = this.voids;
    /** Water left in the loops relative to a full circuit. Keeps the last few tons from changing temperature at once. */
    const filled = Math.max(0.04, 1 - voids);
    const hotCapacity = HOT_SIDE_CAPACITY * filled * waterCapacity(this.hotLeg);
    const coreHeat = reactor.step(dt, {
      temp: this.coolantTemp, rise: this.hotLeg - this.coldLeg, flow: this.coreFlow, uncovered: this.coreUncovered, voids,
    });
    const fromMetal = METAL_TRANSFER * (this.metalTemp - this.hotLeg);
    this.metalTemp -= (fromMetal / METAL_CAPACITY) * dt;
    this.hotLeg += ((coreHeat + fromMetal - this.safeguards.rhrHeat - totalFlow * LOOP_FLOW * (this.hotLeg - this.coldLeg)) / hotCapacity) * dt;

    this.stepLeak(dt, voids);
    this.stepCooldown(dt);
    this.dumpValve.step(dt);
    this.reliefValve.step(dt);
    turbine.stepGovernor(dt, this.steamDrive, cooling.vacuum, this.powerLimit, this.grid.signal);
    const steam = steamFlows(
      sgs.map((sg) => ({ pressure: sg.pressure, valve: sg.steamValve.position, dry: sg.level <= 0.001 })),
      TOTAL_STEAM * turbine.governor,
      cooling.available ? TOTAL_STEAM * BYPASS_CAPACITY * this.dumpValve.position : 0,
      Math.min(DUMP_PRESSURE, this.reliefSetpoint * BYPASS_BELOW_RELIEF),
    );
    this.steamDrive = steam.drive;
    this.dumpFlow = steam.bypassFlow;

    const capacity = FEED_PUMP_CAPACITY * (this.feedPumps[0].speed + this.feedPumps[1].speed)
      + EMERGENCY_FEED_CAPACITY * this.emergencyFeedPump.speed;
    const wanted = sum(sgs.map((sg) => sg.feedDemand));
    const share = wanted > capacity ? capacity / wanted : 1;

    sgs.forEach((sg, i) => {
      sg.feedValve.step(dt);
      sg.steamValve.step(dt);
      sg.reliefSetpoint = sg.isolated ? RELIEF_ISOLATED : this.reliefSetpoint;
      sg.leak = tubeLeak(sg.tubes, this.pressurizer.pressure, sg.pressure);
      if (sg.leak < 0) sg.leak *= clamp(sg.level / 0.05); // no water left to flow back
      sg.step(
        dt, this.hotLeg, sg.flow * LOOP_FLOW, steam.flows[i], sg.feedDemand * share, this.reliefValve.position,
        voids, filled * waterCapacity(sg.coldLeg), liquidEnthalpy(this.hotLeg),
      );
      this.travel.primary[i] += sg.flow * dt * this.pace;
      this.travel.steam[i] += (sg.steamFlow / NOMINAL_STEAM) * dt * this.pace;
      this.travel.feed[i] += (sg.feedFlow / NOMINAL_STEAM) * dt * this.pace;
    });

    if (this.siSignal || this.pressurizer.level < LETDOWN_ISOLATION) this.letdownIsolated = true;
    else if (this.pressurizer.level > LETDOWN_RETURNS) this.letdownIsolated = false;
    const boilingHeat = this.pressurizer.step(dt, {
      hot: this.hotLeg,
      cold: this.loopTemp,
      target: this.pressureTarget,
      flow: this.coreFlow,
      heaterPower: this.mainPower && !this.siSignal,
      chargingPower: this.backupAvailable,
      letdownIsolated: this.letdownIsolated,
      chargingIsolated: this.siSignal,
      inflow: this.safeguards.injection - this.leakWater - sum(sgs.map((sg) => sg.leak)),
      steamOut: this.leakSteam,
      condensing: sum(sgs.map((sg) => sg.condensing)),
      bleed: this.bleedValve.position,
      hotCapacity,
      outside: this.leak ? this.containment.pressure : 0,
    });
    this.hotLeg -= boilingHeat / hotCapacity;
    this.stepInventory(dt, voids);

    const turbineSteam = steam.turbineFlow;
    this.stepGrid(dt);
    const island = turbine.island;
    turbine.stepRotor(dt, turbineSteam, cooling.vacuum, this.grid.frequency);
    if (island && !turbine.island) this.write("error", "House load lost: not enough steam to keep the generator at speed.");
    cooling.step(dt, (turbineSteam + this.dumpFlow) * STEAM_ENERGY - turbine.shaftPower);
    this.travel.turbine += (turbineSteam / TOTAL_STEAM) * dt * this.pace;
    this.travel.dump += (this.dumpFlow / TOTAL_STEAM) * dt * this.pace;
    this.travel.cooling += cooling.flow * dt * this.pace;
    this.travel.injection += Math.min(1, this.safeguards.injection / FAST_INJECTION) * dt * this.pace;

    this.stepProtection();
    this.stepEvents(dt);
    this.record();

    if (reactor.integrity <= CORE_LOST) {
      this.meltdown = true;
      turbine.trip();
      turbine.electricPower = 0;
      this.write("error", "Core geometry lost. Containment sealed. Go home.");
    }
  }

  /** Flow out of the break and what the safety injection makes of the pressure. */
  private stepLeak(dt: number, voids: number) {
    const { leak, pressurizer: z, safeguards, containment } = this;
    this.bleedValve.step(dt);
    safeguards.step(dt, this.backupAvailable, z.pressure, this.hotLeg);
    if (leak) {
      const temp = leak.leg === "cold" ? this.loopTemp : this.hotLeg;
      // Steam gathers above the water in the pipes: a small break lets out water until its level falls below the pipe.
      const lifted = WATER_LIFTED * clamp((leak.area - 20) / (SMALL_LEAK - 20));
      const stratified = clamp((PIPE_COVERED - lifted - z.water) / (PIPE_COVERED - PIPE_DRY));
      // A large break drags along steam from the start.
      const mixing = clamp((leak.area - SMALL_LEAK) / (LARGE_LEAK - SMALL_LEAK));
      const quality = Math.max(stratified, voids > 0 ? mixing * clamp((MIXTURE_SLIP * z.steam) / z.totalMass) : 0);
      const flow = leak.area * mixtureFlux(z.pressure, temp, containment.pressure, quality);
      this.leakSteam = voids > 0 ? flow * quality : 0;
      this.leakWater = flow - this.leakSteam;
      this.leakEnthalpy = liquidEnthalpy(Math.min(temp, this.boilingTemp));
    } else this.leakSteam = this.leakWater = 0;
    {
      const steam = z.breakSteam + z.safetyFlow - z.safetyWater;
      const water = this.leakWater + z.safetyWater;
      const runoff = containment.step(dt, water, this.leakWater > 0 ? this.leakEnthalpy : liquidEnthalpy(this.boilingTemp), steam, this.backupAvailable);
      safeguards.collect(dt, runoff.flow, runoff.enthalpy);
    }
  }

  /** Mixes what is injected into the cold legs, and moves water so that both halves of the loops stay equally full. */
  private stepInventory(dt: number, voids: number) {
    const { safeguards, sgs, pressurizer: z, reactor } = this;
    const injected = safeguards.injection;
    const tubes = sum(sgs.map((sg) => sg.leak));
    if (injected === 0 && this.leakWater === 0 && tubes === 0 && voids === 0) return;
    const cold = this.loopTemp;
    const half = Math.max(5000, (loopMass(this.hotLeg, cold) / 2) * (1 - voids)); // kg on each side
    const fromBreak = this.leak?.leg === "cold" ? this.leakWater : 0;
    for (const sg of sgs) sg.coldLeg += (injected * dt * (safeguards.injectionTemp - sg.coldLeg)) / half;
    const coldGain = injected - fromBreak;
    const hotGain = -(this.leakWater - fromBreak) - tubes - z.boiled;
    // Full loops are topped up from the pressurizer, which is on the hot side.
    const across = voids > 0 ? (hotGain - coldGain) / 2 : -coldGain; // kg/s from hot to cold
    if (across > 0) for (const sg of sgs) sg.coldLeg += (across * dt * (this.hotLeg - sg.coldLeg)) / half;
    else this.hotLeg += (-across * dt * (this.loopTemp - this.hotLeg)) / half;

    const water = z.water;
    const backflow = Math.max(0, -tubes); // from the steam generators, without boron
    const change = injected * (safeguards.injectionBoron - reactor.boron) - backflow * reactor.boron + (z.breakSteam + z.safetyFlow - z.safetyWater) * reactor.boron;
    reactor.boron = clamp(reactor.boron + (change * dt) / water, 0, MAX_BORON);
  }

  private stepCooldown(dt: number) {
    if (this.cooldown === "partial") {
      this.reliefTemp = Math.max(Math.min(this.reliefTemp, saturationTemp(PARTIAL_COOLDOWN)), this.reliefTemp - PARTIAL_RATE * dt);
    } else if (this.cooldown === "normal") {
      this.reliefTemp = Math.max(COLDEST_STEAM, this.reliefTemp - NORMAL_RATE * dt);
      // Under control there is no need for them, and they would push their water and nitrogen into the circuit.
      const { accumulators } = this.safeguards;
      if (!this.siSignal && this.saturationMargin > COOLDOWN_MARGIN / 2 && accumulators.some((a) => a.open)) {
        for (const a of accumulators) a.open = false;
        this.write("info", "Accumulators isolated: the primary circuit is under control.");
      }
    }
  }

  setCooldown(mode: Cooldown) {
    if (mode === this.cooldown) return;
    if (mode === "normal") {
      // Starts from where the steam generators are, not from the setpoint they may never have reached.
      const steam = Math.max(...this.sgs.filter((sg) => !sg.isolated).map((sg) => sg.temp), COLDEST_STEAM);
      this.reliefTemp = Math.min(this.reliefTemp, steam);
    }
    this.cooldown = mode;
    this.write("info", {
      hold: "Cooldown stopped: steam pressure is held.",
      partial: `Partial cooldown: steam pressure goes down to ${PARTIAL_COOLDOWN} bar.`,
      normal: `Cooldown at ${NORMAL_RATE_PER_HOUR} K per hour.`,
    }[mode]);
  }

  startSafetyInjection(cause = "manual start") {
    if (this.siSignal) return;
    this.siSignal = true;
    this.siArmed = false;
    this.siTime = this.time;
    this.siSequence = this.time + (this.gridAvailable ? SI_DELAY : SI_DELAY_DIESEL);
    this.write("error", `SAFETY INJECTION: ${cause}.`);
    this.scram("safety injection signal");
    if (this.cooldown === "hold" && !this.partialCooldownDone) this.setCooldown("partial");
  }

  /** The pumps keep running, but the operator may switch them off now. */
  resetSafetyInjection() {
    if (!this.siSignal) return;
    this.siSignal = false;
    this.write("info", "Safety injection signal reset.");
  }

  /** Shut a steam generator off from the turbine and the feedwater and let its pressure rise to that of the primary. */
  setIsolated(index: number, on: boolean) {
    const sg = this.sgs[index];
    if (sg.isolated === on) return;
    sg.isolated = on;
    sg.steamValve.open = sg.feedValve.open = !on;
    this.write("info", `SG-${index + 1} ${on ? "isolated: steam and feedwater shut, relief setpoint raised" : "back in service"}.`);
  }

  setRhr(on: boolean) {
    const { safeguards, pressurizer } = this;
    if (on && (pressurizer.pressure > RHR_PRESSURE || this.hotLeg > RHR_TEMP)) {
      this.write("warning", `Residual heat removal needs less than ${RHR_PRESSURE} bar and ${RHR_TEMP} K in the hot legs.`);
      return;
    }
    if (safeguards.rhr === on) return;
    safeguards.rhr = on;
    if (on) for (const pump of safeguards.lhsi) if (pump.fault <= 0) pump.on = true;
    this.write("info", on ? "Residual heat removal connected: LHSI pumps cool the primary circuit." : "Residual heat removal disconnected.");
  }

  /** Not announced: finding out is up to the operator. */
  startLeak(leak: Leak) {
    this.leak = leak;
  }

  /** @param index steam generator */
  breakTube(index: number) {
    this.sgs[index].tubes += 1;
  }

  /** Mean temperature on the cold side of the loops, K. Unlike coldLeg it also counts loops that stand still. */
  private get loopTemp() {
    return sum(this.sgs.map((sg) => sg.coldLeg)) / this.sgs.length;
  }

  /** Steam the turbine uses, as a fraction of rated flow. */
  private get steamLoad() {
    return this.turbine.steamFlow / TOTAL_STEAM;
  }

  /** Highest power the plant can support at the moment. The limitation functions only work with automatic rods. */
  private get powerLimit() {
    // No more load while the linear power density is over its limit.
    const load = this.reactor.peakLinearPower > PEAK_POWER_LIMIT ? this.turbine.setpoint : 1;
    if (this.rodMode !== "auto") return load;
    return Math.min(
      load,
      this.peakPowerLimit,
      this.sgs.every((sg) => sg.pump.running) ? 1 : PUMP_LOST_LIMIT,
      this.feedPumps.every((pump) => pump.running) ? 1 : FEED_LOST_LIMIT,
    );
  }

  private get measurements() {
    const { neutrons, axialOffset, blocked } = this.reactor;
    return { power: neutrons, load: this.steamLoad, coolantTemp: this.coolantTemp, axialOffset, blocked };
  }

  /** Limiting conditions of operation for the power shape. */
  private stepSurveillance(dt: number) {
    const { reactor } = this;
    const peak = reactor.peakLinearPower;
    // Withdrawn rods leave more power at the top, inserted rods push it down.
    reactor.blocked = peak <= PEAK_POWER_LIMIT ? null : reactor.peakInUpperHalf ? "withdrawal" : "insertion";
    if (peak > PEAK_POWER_REDUCTION) {
      this.peakPowerLimit = Math.min(this.peakPowerLimit, (reactor.neutrons * PEAK_POWER_LIMIT) / peak);
      reactor.blocked = null; // the rods are needed to bring the power down
    } else if (peak < 0.95 * PEAK_POWER_LIMIT) this.peakPowerLimit = Math.min(1, this.peakPowerLimit + PEAK_POWER_RECOVERY * dt);
    if (!this.offsetInBand) this.outOfBand += dt;
  }

  private stepGrid(dt: number) {
    const { grid } = this;
    const event = grid.step(dt, this.time, this.surplus, this.gridAvailable);
    if (event === "shed") this.write("error", `Frequency below ${grid.frequency.toFixed(1)} Hz: customers are disconnected automatically.`);
    else if (event === "manual") this.write("warning", "The grid operator disconnects customers by hand to save the frequency.");
    else if (event === "reconnected") this.write("info", "Frequency steady at 50 Hz: the lines to the rest of Europe are closed again.");
    else if (event === "collapsed") this.loseGrid(GRID_OUTAGE, true);
  }

  /** Cuts the region of the plant off from the rest of Europe. */
  splitGrid() {
    if (this.grid.split || !this.gridAvailable) return;
    this.grid.isolate(this.surplus);
    this.remoteDispatch = false;
    this.write("error", `GRID SPLIT: your region is cut off from Europe and ${LOST_IMPORT} MW are missing. Give all you can.`);
  }

  /** @param lost output of the plants elsewhere that fail, MW */
  loseOtherPlants(lost: number) {
    if (!this.gridAvailable || this.grid.split) return;
    this.grid.incident(lost);
    this.write("warning", `Power plants elsewhere in Europe have failed: ${lost} MW are missing.`);
  }

  private stepControl(dt: number) {
    const { reactor, turbine, control } = this;
    if (this.remoteDispatch && turbine.breaker) turbine.target = Math.min(this.demand / RATED_ELECTRIC, 1 - turbine.reserve);
    this.stepSurveillance(dt);
    if (reactor.scrammed) {
      if (this.rodMode === "auto") this.setRodMode("sequence");
      return;
    }
    if (this.rodMode === "sequence") {
      // Moves the banks through the sequence at the speed of the drives, so that the overlap is kept on the way.
      const position = approach(sequencePosition(reactor.targets.slice(0, SHUTDOWN_BANK)), this.sequenceTarget, ROD_SPEED * dt);
      sequence(position, CONTROL_BANKS.length).forEach((insertion, b) => { reactor.targets[b] = insertion; });
      return;
    }
    if (this.rodMode !== "auto") return;
    const power = reactor.neutrons;
    if (power < AUTO_RODS_LOST) {
      this.setRodMode("sequence");
      return;
    }

    // Losing the load or a pump needs less power within seconds, faster than the rod drives can manage.
    const load = this.steamLoad;
    const goal = turbine.breaker ? turbine.target : 0; // off the grid, only house load is left
    const limit = Math.min(this.powerLimit, power - load > LOAD_LOST ? Math.max(MIN_AUTO_POWER, goal) : 1);
    if (this.time >= this.nextLimitation && power > limit + 0.1) {
      this.nextLimitation = this.time + LIMITATION_PAUSE;
      reactor.dropBanks(POWER_DEFECT * (power - limit));
      this.write("warning", `Partial trip: rod banks dropped to bring the reactor to ${Math.round(limit * 100)}%.`);
    }
    if (reactor.partialTrip) {
      control.follow(reactor.targets);
      return;
    }
    const targets = control.rods(dt, this.measurements);
    targets.forEach((insertion, b) => { reactor.targets[b] = insertion; });
  }

  /** Charging replaces primary water with pure water or boric acid, so the change slows down as it nears the goal. */
  private stepBoron(dt: number) {
    const { neutrons, scrammed } = this.reactor;
    if (this.boronMode !== "auto") this.boronAction = this.boronMode;
    else if (scrammed || neutrons < AUTO_RODS_LOST) this.boronAction = "hold";
    else this.boronAction = this.control.stepBoron(this.boronAction, sum(LIGHT_BANKS.map((b) => this.reactor.bankWorth(b))), this.measurements);
    const action = this.boronAction;
    if (action === "hold" || !this.backupAvailable) return;
    const [flow, target] = action === "borate" ? [BORATION_FLOW, BORIC_ACID] : [DILUTION_FLOW, 0];
    const exchanged = (flow / loopMass(this.hotLeg, this.loopTemp)) * dt;
    this.reactor.boron = clamp(this.reactor.boron + (target - this.reactor.boron) * exchanged, 0, 2500);
  }

  private stepElectrical(dt: number) {
    if (this.scheduled && this.time >= this.scheduled.at) {
      this.scheduled.run();
      this.scheduled = null;
    }
    if (this.gridFault > 0) {
      this.gridFault -= dt;
      if (this.gridFault <= 0) this.write("info", "Grid restored.");
    }

    const main = this.mainPower;
    const wasRunning = this.diesel.running;
    this.diesel.step(dt, true);
    if (!wasRunning && this.diesel.running) this.write("info", main ? "Diesel generator running on standby." : "Diesel generator running: ACP and EFWP have power.");
    for (const sg of this.sgs) sg.pump.step(dt, main);
    for (const p of [...this.feedPumps, ...this.cooling.pumps]) p.step(dt, main);
    this.auxCoolantPump.step(dt, this.backupAvailable);
    this.emergencyFeedPump.step(dt, this.backupAvailable);

    for (const { pump, name } of this.pumps()) {
      if (pump.fault <= 0) continue;
      pump.fault -= dt;
      if (pump.fault <= 0) {
        pump.fault = 0;
        this.write("info", `${name} repaired and ready to start.`);
      }
    }
  }

  private reactorTripCondition(): string | null {
    const r = this.reactor;
    if (r.neutrons > 1.15) return "neutron power above 115%";
    if (r.peakLinearPower > PEAK_POWER_TRIP) return "high linear power density";
    if (r.neutrons > 1e-3 && r.neutrons < 0.15 && r.growthRate > 1 / 6) return "power rising too fast (period < 6 s)";
    if (r.neutrons > 1e-3 && this.hotLeg > this.boilingTemp - BOILING_TRIP) return "coolant close to boiling";
    if (this.pressurizer.pressure > HIGH_PRESSURE_TRIP) return "primary pressure high";
    if (r.neutrons > 0.1 && this.pressurizer.pressure < LOW_PRESSURE_TRIP) return "primary pressure low";
    if (r.neutrons > 0.1 && this.sgs.filter((sg) => sg.pump.speed < LOW_PUMP_SPEED).length > 1) return "coolant pumps slowing down";
    if (r.neutrons > 0.15 && this.coreFlow < 0.85 * r.neutrons) return "coolant flow too low for this power";
    if (this.sgs.some((sg) => sg.level < TRIP_LEVEL && !sg.isolated)) return "steam generator level low";
    if (this.sgs.some((sg) => sg.level > HIGH_LEVEL_TRIP)) return "steam generator level high";
    if (this.turbine.tripped && r.neutrons > 0.5 && !(this.rodMode === "auto" && this.cooling.available)) {
      return "turbine trip above 50% power without automatic rods";
    }
    return null;
  }

  private turbineTripCondition(): string | null {
    if (this.turbine.rpm > OVERSPEED_RPM) return "overspeed";
    if (!this.cooling.available) return "condenser vacuum lost";
    if (this.turbine.breaker && this.turbine.electricPower < -40) return "reverse power, generator acting as a motor";
    if (this.turbine.breaker && this.sgs.every((sg) => sg.temp < 538)) return "steam too cold";
    return null;
  }

  private stepProtection() {
    // The turbine always protects itself, the reactor protection can be bypassed.
    const turbineCause = this.turbineTripCondition();
    if (turbineCause && this.turbine.rpm > 100) this.tripTurbine(turbineCause);
    if (this.autoProtection && !this.reactor.scrammed) {
      const cause = this.reactorTripCondition();
      if (cause) this.scram(cause);
    }
    if (this.autoProtection) this.stepSafeguards();
  }

  /** What the protection system does by itself after an accident [PCSR 14.1, table 9]. */
  private stepSafeguards() {
    const { sgs, safeguards, pressurizer: z, emergencyFeedPump } = this;
    if (z.pressure > SI_PRESSURE + 5) this.siArmed = true;
    if (!this.siSignal && this.siArmed && z.pressure < SI_PRESSURE) this.startSafetyInjection("primary pressure low");
    if (this.siSequence > 0 && this.time >= this.siSequence) {
      this.siSequence = 0;
      for (const pump of [...safeguards.mhsi, ...safeguards.lhsi]) if (pump.fault <= 0) pump.on = true;
      this.write("info", "MHSI and LHSI pumps started.");
    }
    // A pump that moves a mixture with steam builds up less pressure. It would push the water out through the break.
    if (this.siSignal && 1 - this.voids < PUMP_HEAD_LOST && sgs.some((sg) => sg.pump.on)) {
      for (const sg of sgs) sg.pump.on = false;
      this.write("warning", "Coolant pumps stopped: there is steam in the loops.");
    }
    if (!emergencyFeedPump.on && emergencyFeedPump.fault <= 0 && sgs.some((sg) => sg.level < EMERGENCY_FEED_LEVEL && sg.feedValve.open)) {
      emergencyFeedPump.on = true;
      this.write("info", "Emergency feedwater started: steam generator level low.");
    }
    sgs.forEach((sg, i) => {
      if (!sg.isolated && sg.contamination > 0 && sg.level > OVERFILL_LEVEL && this.partialCooldownDone) this.setIsolated(i, true);
    });
  }

  private stepEvents(dt: number) {
    if (!this.randomEvents || !this.turbine.breaker) return;
    this.nextEvent -= dt;
    if (this.nextEvent > 0) return;
    this.nextEvent = (3 + Math.random() * 5) * HOUR;
    const pick = Math.random();
    if (pick < 0.03) this.breakTube(Math.floor(Math.random() * LOOPS));
    else if (pick < 0.12) this.loseGrid(GRID_OUTAGE, true);
    else if (pick < 0.3) {
      const bank = Math.floor(Math.random() * SHUTDOWN_BANK);
      this.reactor.stuck = { bank, rod: Math.floor(Math.random() * QUARTERS), time: STUCK_ROD_TIME };
      this.write("error", `A control rod of bank ${ROD_BANKS[bank].name} is stuck.`);
    } else if (pick < 0.42) {
      this.cooling.ambient = 288 + Math.random() * 14;
      this.write("warning", `Weather change: outside air is now ${Math.round(this.cooling.ambient - 273.15)} °C.`);
    } else if (pick < 0.52) this.loseOtherPlants(1300 + 100 * Math.floor(Math.random() * 18));
    else {
      const candidates = this.pumps().filter(({ pump }) => pump.on && pump.running);
      if (!candidates.length) return;
      const { pump, name } = candidates[Math.floor(Math.random() * candidates.length)];
      this.breakPump(pump, name);
    }
  }

  private breakPump(pump: Pump, name: string) {
    pump.on = false;
    pump.fault = REPAIR_TIME;
    this.write("error", `${name} failed. Repair crew needs ${formatDuration(REPAIR_TIME)}.`);
  }

  /** @param houseLoad whether the generator manages to keep the plant itself running */
  loseGrid(duration: number, houseLoad: boolean) {
    this.gridFault = duration;
    this.turbine.disconnect();
    this.write("error", "GRID LOST.");
    if (!houseLoad) this.tripTurbine("switch to house load failed");
    if (this.turbine.island) this.write("info", "House load: the generator keeps powering the plant itself.");
    else this.write("warning", "Main pumps are coasting down.");
  }

  private pumps() {
    return [
      ...this.sgs.map((sg, i) => ({ pump: sg.pump, name: `RCP-${i + 1}` })),
      ...this.feedPumps.map((pump, i) => ({ pump, name: `MFWP-${i + 1}` })),
      ...this.cooling.pumps.map((pump, i) => ({ pump, name: `CWP-${i + 1}` })),
      { pump: this.auxCoolantPump, name: "ACP" },
      { pump: this.emergencyFeedPump, name: "EFWP" },
      ...this.safeguards.pumps,
    ];
  }

  private record() {
    this.history.record(this.time, () => this.sample());
  }

  private sample(): Sample {
    return {
      t: this.time,
      thermal: this.reactor.thermalPower,
      electric: Math.max(0, this.electricPower),
      demand: this.demand,
      hot: this.hotLeg,
      cold: this.coldLeg,
      steam: sum(this.sgs.map((sg) => sg.temp)) / 4,
      rods: this.reactor.reactivity.rods,
      xenon: this.reactor.reactivity.xenon,
      pressure: this.pressurizer.pressure,
      pressureTarget: this.pressureTarget,
      boron: this.reactor.boron,
      offset: 100 * this.reactor.axialOffset,
      xenonOffset: 100 * this.reactor.xenonOffset,
      neutrons: this.reactor.neutrons,
      deviation: 1000 * this.grid.deviation,
      primaryControl: this.turbine.primary * RATED_ELECTRIC,
      secondaryControl: this.turbine.secondary * RATED_ELECTRIC,
    };
  }

  /** Samples for a chart, ending with the present moment. @param range index in RANGES */
  samples(range: number): Sample[] {
    return [...this.history.get(range), this.sample()];
  }

  alarms(): Alarm[] {
    const r = this.reactor;
    const t = this.turbine;
    const z = this.pressurizer;
    const online = t.breaker && this.electricPower > 0;
    const critical = r.neutrons > 0.02 && !r.scrammed;
    const cell = (label: string, on: boolean, state: AlarmState, help: string, steady = false): Alarm => ({
      label, help, state: on ? state : "nominal", steady: steady || this.acknowledged.has(label),
    });
    return [
      cell("POWER OUTPUT", online, "success", "The generator is feeding the grid."),
      cell("NO GRID", !this.gridAvailable, "error", "The outside grid is gone. Main pumps only run as long as the generator powers the plant itself."),
      cell("BACKUP POWER", !this.gridAvailable && this.diesel.running, "warning", "The diesel is powering ACP and EFWP."),
      cell("POWER LOST", !this.backupAvailable, "error", "No grid and no diesel: no pump can run. Switch EDG on."),

      cell("REACTOR OPERAT", critical, "success", "The chain reaction is running at power."),
      cell("REACTOR STARTUP", !r.scrammed && r.neutrons <= 0.02 && r.reactivity.net > -300, "success", "The core is at or close to criticality."),
      cell("REACTOR SHTDWN", r.scrammed || (r.neutrons <= 0.02 && r.reactivity.net <= -300), "warning", "The core is subcritical.", true),
      cell("REACTOR TRIP", r.scrammed, "error", "All rods were dropped. Fix the cause, then press Reset trips."),

      cell("REACT INCR", r.growthRate > 0.004, "warning", "Reactor power is increasing. Blinks when the period is below 15 s.", r.growthRate < 1 / 15),
      cell("REACT DECR", r.neutrons > 1e-3 && r.growthRate < -0.004, "warning", "Reactor power is decreasing.", true),
      cell("REACT HIGH", r.neutrons > 1.04, "error", `Power is above the rated ${RATED_THERMAL} MWth.`),
      cell("FLOW LOW", this.coreFlow < 0.7, "error", "Coolant is moving too slowly through the core."),

      cell("AXIAL OFFSET", !this.offsetInBand, "warning", `The power has shifted too far to the ${this.offsetError > 0 ? "top" : "bottom"} of the core: more than ${OFFSET_BAND * 100}% of rated power away from its reference. See the Core tab.`),
      cell("LINEAR POWER", r.peakLinearPower > PEAK_POWER_LIMIT, "error", `The hottest spot of the fuel makes more than ${PEAK_POWER_LIMIT} W/cm. Load increase and rod ${r.peakInUpperHalf ? "withdrawal" : "insertion"} are blocked. The reactor trips at ${PEAK_POWER_TRIP} W/cm.`),
      cell("RODS MOVING", r.rodsMoving, "warning", "Rods are travelling to their target.", true),
      cell("RODS FAIL", r.stuck !== null, "error", "A rod is stuck and ignores commands."),

      cell("SG LEVEL LOW", this.sgs.some((sg) => sg.level < LOW_LEVEL && !sg.isolated), "error", "A steam generator is running dry. Check feedwater."),
      cell("STEAM RELIEF", this.sgs.some((sg) => sg.reliefFlow > 1), "warning", `Steam is vented outside, because it is above ${Math.round(RELIEF_TEMP)} K or MSRT is held open. This uses up water.`),
      cell("COOLANT HOT", this.hotLeg > this.boilingTemp - 10, "error", `At this pressure the coolant boils at ${Math.round(this.boilingTemp)} K.`),
      cell("XENON HIGH", r.xenon > 1.3, "warning", "Xenon is absorbing neutrons. It fades with time.", true),

      cell("PRIM PRESS", z.pressure > 160 || z.pressure < 138, "error", `Primary pressure should stay between 138 and 160 bar. The reactor trips above ${HIGH_PRESSURE_TRIP} and below ${LOW_PRESSURE_TRIP} bar.`),
      cell("PZR LEVEL", z.level < 0.2 || z.level > 0.8, "warning", "The pressurizer should be between 20% and 80% full."),
      cell("PZR SAFETY VLV", z.safetyFlow > 0, "error", "The primary circuit is over its pressure limit and loses water through the pressurizer safety valves."),
      cell("CORE DRY", this.coreUncovered > 0, "error", "So much primary water is lost that the fuel sticks out of it and overheats."),

      cell("SAFETY INJECT", this.siSignal, "error", "The primary pressure fell below 115 bar. The MHSI and LHSI pumps start and the steam generators cool the plant down to 60 bar. Reset the signal on the Safety tab."),
      cell("PRIMARY LEAK", this.containment.steam > LEAK_STEAM, "error", "There is steam in the containment. It comes from the primary circuit."),
      cell("SG ACTIVITY", this.sgs.some((sg) => this.isContaminated(sg)), "error", "The steam of a steam generator is radioactive: primary water leaks into it. The Safety tab shows which one."),
      cell("CONT PRESS", this.containment.pressure > CONTAINMENT_ALARM, "warning", `The containment is built for ${CONTAINMENT_DESIGN} bar. CHRS sprays water to bring the pressure down.`),

      cell("TURBINE TRIP", t.tripped, "error", "The turbine shut itself off. Fix the cause, then press Reset trips."),
      cell("PUMP FAULT", this.pumps().some(({ pump }) => pump.fault > 0), "error", "A pump is under repair."),
      cell("OFF DEMAND", t.breaker && !this.grid.split && Math.abs(this.surplus - (t.primary + t.secondary) * RATED_ELECTRIC) > OFF_DEMAND * RATED_ELECTRIC, "warning", `Output is more than ${Math.round(OFF_DEMAND * RATED_ELECTRIC)} MW away from what the grid asks for. Other plants have to make up for it.`, true),
      cell("GRID FREQ", this.gridAvailable && Math.abs(this.grid.deviation) > FREQUENCY_RANGE, "warning", `The grid is more than ${FREQUENCY_RANGE * 1000} mHz away from ${GRID_FREQUENCY} Hz: ${this.grid.deviation < 0 ? "too little" : "too much"} power for what people use. Primary and secondary control on the Grid tab help.`),
    ];
  }

  /** Highest unacknowledged alarm level, used to drive the buzzer. */
  get buzzer(): "error" | "warning" | null {
    const loud = this.alarms().filter((a) => !a.steady);
    if (loud.some((a) => a.state === "error")) return "error";
    return loud.some((a) => a.state === "warning") ? "warning" : null;
  }

  private announceAlarms() {
    this.nextAlarmCheck = this.time + 1;
    for (const a of this.alarms()) {
      if (a.state === "success" || a.state === "nominal") {
        this.acknowledged.delete(a.label);
        continue;
      }
      const seen = this.announced.get(a.label);
      this.announced.set(a.label, this.time);
      const message = ALARM_MESSAGES[a.label];
      if (message && (seen === undefined || this.time - seen > QUIET_TIME)) this.write(a.state, message);
    }
  }

  private write(level: LogLevel, text: string) {
    if (level === "error") this.alerts++;
    this.log.push({ id: this.logId++, time: this.time, level, text });
    if (this.log.length > 80) this.log.shift();
  }
}
