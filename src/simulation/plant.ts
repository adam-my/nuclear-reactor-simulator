import { DAY, formatDuration, HOUR, MINUTE } from "./clock";
import {
  type BoronAction, HEAVY_BANKS, LIGHT_BANKS, MIN_AUTO_POWER, OFFSET_BAND, ReactorControl, sequence, sequenceLength,
  sequencePosition,
} from "./control";
import { CoolingCircuit } from "./cooling";
import {
  BYPASS_CAPACITY, CORE_INLET, CORE_OUTLET, HOT_SIDE_CAPACITY, LOOPS, PRIMARY_FLOW, RATED_ELECTRIC, RATED_THERMAL,
  ROD_SPEED,
} from "./epr";
import { Pump, Valve } from "./fluid";
import { FREQUENCY_RANGE, GRID_FREQUENCY, PowerGrid } from "./grid";
import { History } from "./history";
import { loopMass, Pressurizer } from "./pressurizer";
import {
  CONTROL_BANKS, FUEL_DAMAGE_TEMP, FULL_POWER_RODS, POWER_DEFECT, QUARTERS, Reactor, REFERENCE_OFFSET,
  ROD_BANKS, SHUTDOWN_BANK,
} from "./reactor";
import {
  DUMP_TEMP, LOW_LEVEL, NOMINAL_STEAM, RELIEF_TEMP, STEAM_ENERGY, SteamGenerator, TOTAL_STEAM, TRIP_LEVEL,
} from "./steam-generator";
import { steamFlows } from "./steam-header";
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
const STATION_BLACKOUT = 8 * HOUR;
const FIRST_EVENT = 3 * HOUR;
/** An alarm that comes back within this time is not reported again, so that cycling valves do not flood the log. */
const QUIET_TIME = 10 * MINUTE;
/** Pipes are drawn as if at most this much time, s, passed between two frames. Faster dashes seem to run backwards. */
const MAX_TRAVEL = 0.2;
/** Iodine and xenon moved towards the bottom (negative) or the top at the start of the xenon scenario. */
const XENON_SWING: [number, number] = [-0.35, 0];

// Reactor trip on primary pressure, bar. IAEA PCTRAN generic PWR (TCS-68, appendix A.1).
const HIGH_PRESSURE_TRIP = 165.7;
const LOW_PRESSURE_TRIP = 132.2;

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

/** Destroyed part of the core at which it no longer holds together. About as much melted at Three Mile Island. */
const CORE_LOST = 0.5;

const ALARM_MESSAGES: Record<string, string> = {
  "SG LEVEL LOW": "Steam generator level low.",
  "STEAM RELIEF": "Steam relief valves open.",
  "COOLANT HOT": "Core outlet temperature high.",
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
export type ScenarioId = "standby" | "power" | "xenon" | "blackout";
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
  boron: number;
  /** Axial offset of the power and of the xenon, %. */
  offset: number;
  xenonOffset: number;
  /** Fission power, fraction of rated. */
  neutrons: number;
};

export const SCENARIOS: { id: ScenarioId; label: string; help: string }[] = [
  { id: "standby", label: "Startup", help: "Hot, shut down plant. Bring it to power and connect it to the grid." },
  { id: "power", label: "Full power", help: "Plant running at 100%. Follow the grid demand." },
  { id: "xenon", label: "Xenon swing", help: "The power swings between the top and the bottom of the core. Steady it by hand." },
  { id: "blackout", label: "Blackout", help: "The grid fails at full power and the diesel is off. Keep the core cool." },
];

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
  coreFlow = 1;
  dumpFlow = 0;
  /** Steam pressure at the turbine relative to rated. */
  private steamDrive = 1;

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
  readonly control = new ReactorControl();
  autoProtection = true;
  randomEvents = false;

  meltdown = false;

  log: LogEntry[] = [];
  history = new History<Sample>();
  /** Number of error messages so far. The clock slows down when it goes up. */
  alerts = 0;
  /** Distance travelled by the fluid in each circuit, used to animate pipes. */
  travel = { primary: [0, 0, 0, 0], steam: [0, 0, 0, 0], feed: [0, 0, 0, 0], turbine: 0, dump: 0, cooling: 0 };

  private logId = 0;
  private remainder = 0;
  private nextEvent = FIRST_EVENT;
  private nextAlarmCheck = 0;
  private nextLimitation = 0;
  /** Highest power that keeps the linear power density within its limit. */
  private peakPowerLimit = 1;
  private pace = 1;
  private scheduledBlackout = -1;
  private acknowledged = new Set<string>();
  /** When each reported alarm was last lit. */
  private announced = new Map<string, number>();

  constructor(public scenario: ScenarioId) {
    const running = scenario !== "standby";
    this.reactor = new Reactor(running ? FULL_POWER_RODS : [1, 1, 1, 1, 1, 0]);
    this.sgs = [0, 1, 2, 3].map(() => new SteamGenerator(true));

    if (running) {
      this.turbine.connectAt(RATED_ELECTRIC);
      this.rodMode = "auto";
      this.boronMode = "auto";
      this.control.reset(this.measurements, this.reactor.targets);
    } else {
      this.sequenceTarget = sequenceLength(CONTROL_BANKS.length);
      this.reactor.makeCold(DUMP_TEMP);
      this.hotLeg = this.coldLeg = DUMP_TEMP;
      for (const sg of this.sgs) sg.temp = sg.coldLeg = DUMP_TEMP;
      this.cooling.condenserTemp = this.cooling.basinTemp = this.cooling.ambient;
    }

    this.grid = new PowerGrid(this.surplus);
    this.pressurizer = new Pressurizer(this.hotLeg, this.coldLeg);

    if (scenario === "blackout") {
      this.scheduledBlackout = 5;
      this.write("info", "Storm warning: grid operator reports unstable lines.");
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
    return this.pressurizer.uncovered(this.hotLeg, this.loopTemp);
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
    return this.reactor.axialOffset - REFERENCE_OFFSET;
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

    const coreHeat = reactor.step(dt, {
      temp: this.coolantTemp, rise: this.hotLeg - this.coldLeg, flow: this.coreFlow, uncovered: this.coreUncovered,
    });
    this.hotLeg += ((coreHeat - totalFlow * LOOP_FLOW * (this.hotLeg - this.coldLeg)) / HOT_SIDE_CAPACITY) * dt;

    this.dumpValve.step(dt);
    this.reliefValve.step(dt);
    turbine.stepGovernor(dt, this.steamDrive, cooling.vacuum, this.powerLimit);
    const steam = steamFlows(
      sgs.map((sg) => ({ pressure: sg.pressure, valve: sg.steamValve.position, dry: sg.level <= 0.001 })),
      TOTAL_STEAM * turbine.governor,
      cooling.available ? TOTAL_STEAM * BYPASS_CAPACITY * this.dumpValve.position : 0,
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
      sg.step(dt, this.hotLeg, sg.flow * LOOP_FLOW, steam.flows[i], sg.feedDemand * share, this.reliefValve.position);
      this.travel.primary[i] += sg.flow * dt * this.pace;
      this.travel.steam[i] += (sg.steamFlow / NOMINAL_STEAM) * dt * this.pace;
      this.travel.feed[i] += (sg.feedFlow / NOMINAL_STEAM) * dt * this.pace;
    });

    const boilingHeat = this.pressurizer.step(dt, {
      hot: this.hotLeg,
      cold: this.loopTemp,
      flow: this.coreFlow,
      heaterPower: this.mainPower,
      chargingPower: this.backupAvailable,
    });
    this.hotLeg -= boilingHeat / HOT_SIDE_CAPACITY;

    const turbineSteam = steam.turbineFlow;
    this.grid.step(dt, this.surplus, this.gridAvailable);
    const island = turbine.island;
    turbine.stepRotor(dt, turbineSteam, cooling.vacuum, this.grid.frequency);
    if (island && !turbine.island) this.write("error", "House load lost: not enough steam to keep the generator at speed.");
    cooling.step(dt, (turbineSteam + this.dumpFlow) * STEAM_ENERGY - turbine.shaftPower);
    this.travel.turbine += (turbineSteam / TOTAL_STEAM) * dt * this.pace;
    this.travel.dump += (this.dumpFlow / TOTAL_STEAM) * dt * this.pace;
    this.travel.cooling += cooling.flow * dt * this.pace;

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

  private stepControl(dt: number) {
    const { reactor, turbine, control } = this;
    if (this.remoteDispatch && turbine.breaker) turbine.target = clamp(this.demand / RATED_ELECTRIC);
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
    if (this.scheduledBlackout > 0 && this.time >= this.scheduledBlackout) {
      this.scheduledBlackout = -1;
      this.loseGrid(STATION_BLACKOUT, false);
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
    if (this.hotLeg > this.boilingTemp - 5) return "coolant close to boiling";
    if (this.pressurizer.pressure > HIGH_PRESSURE_TRIP) return "primary pressure high";
    if (r.neutrons > 0.1 && this.pressurizer.pressure < LOW_PRESSURE_TRIP) return "primary pressure low";
    if (r.neutrons > 0.1 && this.sgs.filter((sg) => sg.pump.speed < LOW_PUMP_SPEED).length > 1) return "coolant pumps slowing down";
    if (r.neutrons > 0.15 && this.coreFlow < 0.85 * r.neutrons) return "coolant flow too low for this power";
    if (this.sgs.some((sg) => sg.level < TRIP_LEVEL)) return "steam generator level low";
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
  }

  private stepEvents(dt: number) {
    if (!this.randomEvents || !this.turbine.breaker) return;
    this.nextEvent -= dt;
    if (this.nextEvent > 0) return;
    this.nextEvent = (3 + Math.random() * 5) * HOUR;
    const pick = Math.random();
    if (pick < 0.12) this.loseGrid(GRID_OUTAGE, true);
    else if (pick < 0.3) {
      const bank = Math.floor(Math.random() * SHUTDOWN_BANK);
      this.reactor.stuck = { bank, rod: Math.floor(Math.random() * QUARTERS), time: STUCK_ROD_TIME };
      this.write("error", `A control rod of bank ${ROD_BANKS[bank].name} is stuck.`);
    } else if (pick < 0.42) {
      this.cooling.ambient = 288 + Math.random() * 14;
      this.write("warning", `Weather change: outside air is now ${Math.round(this.cooling.ambient - 273.15)} °C.`);
    } else {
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
  private loseGrid(duration: number, houseLoad: boolean) {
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
      boron: this.reactor.boron,
      offset: 100 * this.reactor.axialOffset,
      xenonOffset: 100 * this.reactor.xenonOffset,
      neutrons: this.reactor.neutrons,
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

      cell("SG LEVEL LOW", this.sgs.some((sg) => sg.level < LOW_LEVEL), "error", "A steam generator is running dry. Check feedwater."),
      cell("STEAM RELIEF", this.sgs.some((sg) => sg.reliefFlow > 1), "warning", `Steam is vented outside, because it is above ${Math.round(RELIEF_TEMP)} K or MSRT is held open. This uses up water.`),
      cell("COOLANT HOT", this.hotLeg > this.boilingTemp - 10, "error", `At this pressure the coolant boils at ${Math.round(this.boilingTemp)} K.`),
      cell("XENON HIGH", r.xenon > 1.3, "warning", "Xenon is absorbing neutrons. It fades with time.", true),

      cell("PRIM PRESS", z.pressure > 160 || z.pressure < 138, "error", `Primary pressure should stay between 138 and 160 bar. The reactor trips above ${HIGH_PRESSURE_TRIP} and below ${LOW_PRESSURE_TRIP} bar.`),
      cell("PZR LEVEL", z.level < 0.2 || z.level > 0.8, "warning", "The pressurizer should be between 20% and 80% full."),
      cell("PZR SAFETY VLV", z.safetyFlow > 0, "error", "The primary circuit is over its pressure limit and loses water through the pressurizer safety valves."),
      cell("CORE DRY", this.coreUncovered > 0, "error", "So much primary water is lost that the fuel sticks out of it and overheats."),

      cell("TURBINE TRIP", t.tripped, "error", "The turbine shut itself off. Fix the cause, then press Reset trips."),
      cell("PUMP FAULT", this.pumps().some(({ pump }) => pump.fault > 0), "error", "A pump is under repair."),
      cell("OFF DEMAND", t.breaker && Math.abs(this.surplus) > OFF_DEMAND * RATED_ELECTRIC, "warning", `Output is more than ${Math.round(OFF_DEMAND * RATED_ELECTRIC)} MW away from what the grid asks for. Other plants have to make up for it.`, true),
      cell("GRID FREQ", this.gridAvailable && Math.abs(this.grid.deviation) > FREQUENCY_RANGE, "warning", `The grid is more than ${FREQUENCY_RANGE * 1000} mHz away from ${GRID_FREQUENCY} Hz, because your output changed faster than other plants could follow.`),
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
