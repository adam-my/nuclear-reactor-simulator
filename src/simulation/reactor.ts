import { DAY, HOUR } from "./clock";
import { MEAN_COOLANT, RATED_THERMAL, ROD_SPEED } from "./epr";
import { approach, clamp, sum } from "./util";

export const ROD_GROUPS = ["CR-G1", "CR-G2", "CR-G3", "CR-X"] as const;
/** Index of the safety bank, which is only used by SCRAM. */
export const SAFETY_BANK = 3;

/** Reactivity worth of each fully inserted bank, pcm. */
const ROD_WORTH = [1500, 1500, 1500, 3500];
const SCRAM_SPEED = 0.4;

const BETA = 650; // delayed neutron fraction, pcm
const LAMBDA = 0.08; // delayed neutron precursor decay, 1/s
const SOURCE = 7e-6; // neutron source, keeps a shut down core faintly alive

/**
 * 241 assemblies of 265 rods with 4.2 m of fuel [IAEA-TECDOC-1391] hold about 147 t of UO2
 * (pellets of 8.2 mm and 10.4 g/cm3 assumed), at 0.312 kJ/(kg K) at 1000 K [IAEA-TECDOC-1496].
 */
const FUEL_HEAT_CAPACITY = 147 * 0.312; // MJ/K
/** How much hotter than the coolant the fuel is at rated power, K. */
const FUEL_RISE = 420;
const FUEL_CONDUCTANCE = RATED_THERMAL / FUEL_RISE; // MW/K at full flow

/** Worth of the three control groups together, pcm. */
export const ROD_CONTROL_WORTH = ROD_WORTH[0] + ROD_WORTH[1] + ROD_WORTH[2];
export const FULL_POWER_INSERTION = 0.3;

const DOPPLER = -2.5; // pcm/K of fuel temperature
export const MODERATOR = -20; // pcm/K of coolant temperature
const XENON = -1500; // pcm at full power equilibrium
const BORON = -7; // pcm/ppm
/** Reactivity gained when the fuel cools down from full to zero power, pcm. */
export const POWER_DEFECT = -DOPPLER * FUEL_RISE;

export const NOMINAL_BORON = 1000;
const REF_COOLANT = MEAN_COOLANT;
const REF_FUEL = REF_COOLANT + FUEL_RISE;
/** Built-in excess reactivity such that the core is critical at full power with the rods at FULL_POWER_INSERTION. */
const EXCESS = -XENON + ROD_CONTROL_WORTH * rodCurve(FULL_POWER_INSERTION);

export const FUEL_DAMAGE_TEMP = 1500; // K
const FUEL_MELT_TEMP = 2800; // K

const I_DECAY = Math.LN2 / (6.57 * HOUR); // 1/s
const XE_DECAY = Math.LN2 / (9.14 * HOUR); // 1/s
const XE_BURN = 3.5 * XE_DECAY;

/**
 * Decay heat groups: fraction of rated power and time constant in seconds. Fitted to the U-235 curve of
 * ANSI/ANS-5.1-1979 after a year at full power, within 5% from a second to two weeks after shutdown.
 */
const DECAY_GROUPS = [
  { fraction: 0.0131, tau: 3 },
  { fraction: 0.019, tau: 30 },
  { fraction: 0.0122, tau: 300 },
  { fraction: 0.0112, tau: 3e3 },
  { fraction: 0.0052, tau: 3e4 },
  { fraction: 0.0024, tau: 3e5 },
  { fraction: 0.0021, tau: 1e7 },
];
/** How long the core has been shut down at the start of a startup. Leaves 2% of the xenon, which is ignored. */
const SHUTDOWN_TIME = 3 * DAY;
const DECAY_TOTAL = sum(DECAY_GROUPS.map((g) => g.fraction));

/** Integral worth: rods bite hardest while their tip is mid-core. 0 = out, 1 = in. */
export function rodCurve(insertion: number) {
  return insertion - Math.sin(2 * Math.PI * insertion) / (2 * Math.PI);
}

export type Reactivity = {
  excess: number;
  rods: number;
  boron: number;
  doppler: number;
  moderator: number;
  xenon: number;
  net: number;
};

export class Reactor {
  /** Fission power as a fraction of rated. */
  neutrons = 1;
  private precursors = 1;

  /** Insertion of the three rods of each bank, 0 = withdrawn, 1 = inserted. */
  rods: number[][];
  targets: number[];
  stuck: { bank: number; rod: number; time: number } | null = null;
  scrammed = false;
  /** Rods are being dropped to their targets to cut power, without shutting the reactor down. */
  runback = false;

  fuelTemp = REF_FUEL;
  boron = NOMINAL_BORON;
  iodine = 1;
  xenon = 1;
  private decay = DECAY_GROUPS.map(() => 1);

  /** Fuel cladding integrity, 1 = pristine, 0 = destroyed. */
  integrity = 1;
  reactivity: Reactivity = { excess: 0, rods: 0, boron: 0, doppler: 0, moderator: 0, xenon: 0, net: 0 };

  constructor(insertions: number[]) {
    this.targets = [...insertions];
    this.rods = insertions.map((p) => [p, p, p]);
  }

  /** Put the core in a xenon-free state at a uniform temperature, `SHUTDOWN_TIME` after running at full power. */
  makeCold(temp: number) {
    this.neutrons = 1e-4;
    this.precursors = 1e-4;
    this.fuelTemp = temp;
    this.iodine = 0;
    this.xenon = 0;
    this.decay = DECAY_GROUPS.map((g) => Math.exp(-SHUTDOWN_TIME / g.tau));
  }

  get decayPower() {
    return RATED_THERMAL * sum(DECAY_GROUPS.map((g, i) => g.fraction * this.decay[i]));
  }

  /** Total heat released in the fuel, MW. */
  get thermalPower() {
    return this.neutrons * (1 - DECAY_TOTAL) * RATED_THERMAL + this.decayPower;
  }

  /** Net reactivity, capped because the kinetics equations blow up as it approaches BETA. */
  private get cappedReactivity() {
    return Math.min(this.reactivity.net, 0.8 * BETA);
  }

  /** Relative growth rate of the chain reaction, 1/s. */
  get growthRate() {
    const rho = this.cappedReactivity;
    return (LAMBDA * rho) / (BETA - rho);
  }

  /** Seconds for power to change by a factor e. Infinity when steady. */
  get period() {
    return Math.abs(this.growthRate) < 1e-5 ? Infinity : 1 / this.growthRate;
  }

  get rodsMoving() {
    return this.rods.some((bank, b) => bank.some((p, r) => !this.isStuck(b, r) && Math.abs(p - this.targetOf(b)) > 0.002));
  }

  bankPosition(bank: number) {
    return sum(this.rods[bank]) / 3;
  }

  private isStuck(bank: number, rod: number) {
    return this.stuck?.bank === bank && this.stuck.rod === rod;
  }

  private targetOf(bank: number) {
    return this.scrammed ? 1 : this.targets[bank];
  }

  scram() {
    this.scrammed = true;
    this.targets = this.targets.map(() => 1);
  }

  /**
   * Partial trip: cuts power within seconds. A real EPR drops a few rods all the way. Here all control groups drop part
   * of the way, which has the same effect on a core without a power shape.
   */
  fastInsert(insertion: number) {
    for (let b = 0; b < SAFETY_BANK; b++) this.targets[b] = Math.max(this.bankPosition(b), insertion);
    this.runback = true;
  }

  /** @param uncovered part of the core without water, 0..1  @param flow core coolant flow, 0..1  @returns heat passed to the coolant, MW */
  step(dt: number, coolantTemp: number, uncovered: number, flow: number): number {
    this.stepRods(dt);
    this.stepKinetics(dt, coolantTemp);
    this.stepPoisons(dt);

    // Steam hardly cools the fuel. The 0.5% that is left stands for steam cooling and radiation.
    // Pumps cannot push water through a part of the core that has none.
    const pumped = 0.9 * Math.pow(flow * (1 - uncovered), 0.8);
    const conductance = FUEL_CONDUCTANCE * (0.1 + pumped) * (1 - 0.995 * uncovered);
    const toCoolant = conductance * (this.fuelTemp - coolantTemp);
    this.fuelTemp += ((this.thermalPower - toCoolant) / FUEL_HEAT_CAPACITY) * dt;

    if (this.fuelTemp > FUEL_DAMAGE_TEMP) {
      const severity = (this.fuelTemp - FUEL_DAMAGE_TEMP) / (FUEL_MELT_TEMP - FUEL_DAMAGE_TEMP);
      this.integrity = Math.max(0, this.integrity - 0.03 * severity * dt);
    }
    if (this.fuelTemp > FUEL_MELT_TEMP) this.integrity = 0;
    return toCoolant;
  }

  private stepRods(dt: number) {
    if (this.stuck) {
      this.stuck.time -= dt;
      if (this.stuck.time <= 0) this.stuck = null;
    }
    if (!this.rodsMoving) this.runback = false;
    this.rods.forEach((bank, b) => {
      for (let r = 0; r < bank.length; r++) {
        if (this.isStuck(b, r)) continue;
        const target = this.targetOf(b);
        // Rods fall into the core, but the drives have to pull them out.
        const dropping = this.scrammed || (this.runback && target > bank[r]);
        const step = (dropping ? SCRAM_SPEED : ROD_SPEED) * dt;
        // Rods within a bank never move in perfect lockstep.
        bank[r] = approach(bank[r], target, step * (1 - 0.06 * r));
      }
    });
  }

  private stepKinetics(dt: number, coolantTemp: number) {
    const r = this.reactivity;
    r.excess = EXCESS;
    r.rods = -sum(this.rods.map((bank, b) => (ROD_WORTH[b] / 3) * sum(bank.map(rodCurve))));
    r.boron = BORON * (this.boron - NOMINAL_BORON);
    r.doppler = DOPPLER * (this.fuelTemp - REF_FUEL);
    r.moderator = MODERATOR * (coolantTemp - REF_COOLANT);
    r.xenon = XENON * this.xenon;
    r.net = r.excess + r.rods + r.boron + r.doppler + r.moderator + r.xenon;

    // Point kinetics with one delayed group and the prompt-jump approximation:
    // stable at any time step, and still shows prompt drop and delayed tail.
    this.precursors = this.precursors * Math.exp(this.growthRate * dt) + SOURCE * dt;
    this.neutrons = (BETA * this.precursors) / (BETA - this.cappedReactivity);
  }

  private stepPoisons(dt: number) {
    const n = this.neutrons;
    this.iodine += I_DECAY * (n - this.iodine) * dt;
    this.xenon += ((XE_DECAY + XE_BURN) * (0.95 * this.iodine + 0.05 * n)
      - (XE_DECAY + XE_BURN * n) * this.xenon) * dt;
    this.xenon = Math.max(0, this.xenon);
    DECAY_GROUPS.forEach((g, i) => {
      this.decay[i] += ((n - this.decay[i]) / g.tau) * dt;
    });
  }
}
