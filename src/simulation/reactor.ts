/**
 * The reactor core: point kinetics for the total power, and a power shape over the height (axial.ts) that follows from
 * the rods, the fuel and coolant temperature and the xenon of each slice.
 *
 * [PCSR 4.3], [PCSR 4.4]  UK EPR Pre-Construction Safety Report, sub-chapters 4.3 and 4.4. Where the report lists several
 * cores, the values here are all for uranium fuel in 22 month cycles at the beginning of life.
 */
import { AxialShape, covered, offset, SLICES } from "./axial";
import { DAY, HOUR } from "./clock";
import { CORE_INLET, CORE_OUTLET, MEAN_COOLANT, RATED_THERMAL, ROD_SPEED } from "./epr";
import { primaryDensity } from "./steam-tables";
import { approach, sum } from "./util";

/** Rod banks with the number of rod cluster assemblies in each [PCSR 4.3, figure 29, sequence S1]. */
export const ROD_BANKS = [
  { name: "P1", clusters: 4 },
  { name: "P2", clusters: 4 },
  { name: "P3", clusters: 8 },
  { name: "P4", clusters: 8 },
  { name: "P5", clusters: 12 },
  { name: "N", clusters: 53 },
] as const;
/** Index of the shutdown bank N, which only moves for a reactor trip. The banks before it control the power. */
export const SHUTDOWN_BANK = 5;
export const CONTROL_BANKS = [0, 1, 2, 3, 4] as const;
/** Each bank is followed as four quarters, so that a single stuck rod can be told apart. */
export const QUARTERS = 4;

/** All 89 clusters fully inserted, pcm [PCSR 4.3, table 5]. */
const TOTAL_ROD_WORTH = 10930;
/** Worth of each fully inserted bank, pcm. Every cluster is assumed to absorb the same. */
export const BANK_WORTH = ROD_BANKS.map(({ clusters }) => (TOTAL_ROD_WORTH * clusters) / sum(ROD_BANKS.map((b) => b.clusters)));
const TRIP_SPEED = 0.4;

const BETA = 650; // delayed neutron fraction, pcm. [PCSR 4.3, table 3] gives 450 to 730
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

/** pcm/K of fuel temperature. [PCSR 4.3, table 3] gives -4.03 to -1.98 */
const DOPPLER = -2.5;
export const MODERATOR = -20.6; // pcm/K of coolant temperature [PCSR 4.3, table 3]
/** Warmer water counts because it is thinner, so bubbles do the same as this many kelvins, if they took up all of the space. */
const VOID_AS_KELVIN = primaryDensity(MEAN_COOLANT) / ((primaryDensity(MEAN_COOLANT - 5) - primaryDensity(MEAN_COOLANT + 5)) / 10);
const BORON = -6; // pcm/ppm [PCSR 4.3, table 3]
/** pcm at full power equilibrium: it takes 1971 - 1535 = 436 ppm of boron to replace it [PCSR 4.3, table 4]. */
const XENON = BORON * (1971 - 1535);
/** Reactivity gained when the fuel cools down from full to zero power, pcm. */
export const POWER_DEFECT = -DOPPLER * FUEL_RISE;

/** Boron at full power with xenon, ppm. With all rods out the core needs 1535 ppm [PCSR 4.3, table 4]. */
export const NOMINAL_BORON = 1500;
/** Boron of a hot, shut down core that waits for its startup, ppm. Makes it critical with the rods about half way. */
export const STARTUP_BORON = 2000;
const REF_FUEL = MEAN_COOLANT + FUEL_RISE;

/** Average linear power density of the fuel rods at rated power, W/cm [ARIS]. */
const MEAN_LINEAR_POWER = 166.7;
/** The hottest fuel rod makes this much more than the average, uncertainties included [PCSR 4.3, table 1]. */
const HOT_ROD = 1.8;
/** Linear power density of that rod at rated power, averaged over its height, W/cm. */
export const HOT_ROD_POWER = MEAN_LINEAR_POWER * HOT_ROD;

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

/** Contributions to the reactivity of the core, pcm. Each slice counts with the square of its flux. */
export type Reactivity = {
  /** What fresh fuel has in excess, minus the neutrons that leave the core. Changes a little with the power shape. */
  excess: number;
  rods: number;
  boron: number;
  doppler: number;
  moderator: number;
  xenon: number;
  net: number;
};

export type CoolantState = {
  /** Mean of the core inlet and outlet, K. */
  temp: number;
  /** From the inlet to the outlet, K. */
  rise: number;
  /** Relative to rated, 0..1. */
  flow: number;
  /** Part of the core without water, from the top, 0..1. */
  uncovered: number;
  /** Share of the loops filled with steam, 0..1. Water with bubbles slows down fewer neutrons. */
  voids: number;
};

/** What fresh fuel has in excess, pcm. Set at the end of this file, by solving the core at full power. */
let excess = 0;

// The loops below run thousands of times a second. A constant of this file is much faster there than an imported one.
const COUNT = SLICES;
const cover = covered;

const RATED_RISE = CORE_OUTLET - CORE_INLET;
const slices = (value: number) => new Float64Array(SLICES).fill(value);
const mean = (profile: Float64Array) => profile.reduce((a, b) => a + b, 0) / SLICES;

/** Coolant temperature halfway up each slice above the mean of inlet and outlet, as a fraction of the total rise. */
function heating(power: Float64Array, result: Float64Array) {
  let below = 0;
  for (let i = 0; i < COUNT; i++) {
    result[i] = (below + power[i] / 2) / COUNT - 0.5;
    below += power[i];
  }
}

export class Reactor {
  /** Fission power as a fraction of rated. */
  neutrons = 1;
  private precursors = 1;

  /** Insertion of the quarters of each bank, 0 = withdrawn, 1 = inserted. */
  rods: number[][];
  targets: number[];
  stuck: { bank: number; rod: number; time: number } | null = null;
  scrammed = false;
  /** Whole banks are being dropped to cut power, without shutting the reactor down. */
  partialTrip = false;
  /** Direction in which the drives may not move the control banks. Falling rods are not affected. */
  blocked: "withdrawal" | "insertion" | null = null;

  boron = NOMINAL_BORON;

  // Profiles over the height, one value per slice from the bottom up. Averages are in the getters below.
  readonly shape = new AxialShape();
  readonly fuelProfile = slices(REF_FUEL);
  /** Relative to the equilibrium at rated power. */
  readonly iodineProfile = slices(1);
  readonly xenonProfile = slices(1);
  /** Fuel cladding integrity, 1 = pristine, 0 = destroyed. */
  readonly integrityProfile = slices(1);
  /** Part of each slice that the clusters of each bank cover, 0..1. */
  private readonly coverage = ROD_BANKS.map(() => slices(0));
  /** Reactivity taken by the rods in each slice, pcm (positive). */
  readonly absorption = slices(0);
  private readonly decay = DECAY_GROUPS.map(() => slices(1));
  private readonly local = slices(0);
  private readonly heating = slices(0);

  reactivity: Reactivity = { excess: 0, rods: 0, boron: 0, doppler: 0, moderator: 0, xenon: 0, net: 0 };

  /** A core at rated power with the given bank insertions, at equilibrium. */
  constructor(insertions: number[]) {
    this.targets = [...insertions];
    this.rods = insertions.map((p) => Array<number>(QUARTERS).fill(p));
    ROD_BANKS.forEach((_, b) => this.updateCoverage(b));
    this.updateAbsorption();
    this.settle();
  }

  /** Fuel temperature averaged over the core, K. */
  get fuelTemp() {
    return mean(this.fuelProfile);
  }

  /** Fuel temperature of the hottest slice, K. */
  get peakFuelTemp() {
    return Math.max(...this.fuelProfile);
  }

  get iodine() {
    return mean(this.iodineProfile);
  }

  get xenon() {
    return mean(this.xenonProfile);
  }

  get integrity() {
    return mean(this.integrityProfile);
  }

  /** How much more power the upper half makes than the lower half, relative to the total: -1..1. */
  get axialOffset() {
    return offset(this.shape.power);
  }

  /** Xenon in the upper half minus the lower half, relative to the total. It pushes the power the other way. */
  get xenonOffset() {
    return offset(this.xenonProfile);
  }

  /** Linear power density at the hottest spot of the core, W/cm. */
  get peakLinearPower() {
    return HOT_ROD_POWER * this.neutrons * this.shape.peak;
  }

  /** Whether that spot is in the upper half of the core. */
  get peakInUpperHalf() {
    return this.shape.peakSlice >= SLICES / 2;
  }

  /** Temperatures, xenon and power shape of a core that has been at rated power for days. */
  private settle() {
    const { shape, fuelProfile, iodineProfile, xenonProfile } = this;
    const before = new Float64Array(SLICES);
    for (let i = 0; i < 2000; i++) {
      before.set(shape.power);
      heating(shape.power, this.heating);
      for (let j = 0; j < COUNT; j++) {
        const power = shape.power[j];
        fuelProfile[j] = MEAN_COOLANT + RATED_RISE * this.heating[j] + FUEL_RISE * power;
        iodineProfile[j] = power;
        // Half steps, because xenon and power push each other to and fro.
        xenonProfile[j] += 0.1 * (((XE_DECAY + XE_BURN) * power) / (XE_DECAY + XE_BURN * power) - xenonProfile[j]);
        for (const group of this.decay) group[j] = power;
      }
      this.updateReactivity(MEAN_COOLANT, RATED_RISE);
      // Fuel temperature follows power at once here, so damp the shape as well.
      for (let j = 0; j < COUNT; j++) shape.power[j] = before[j] + 0.2 * (shape.power[j] - before[j]);
      if (shape.power.every((p, j) => Math.abs(p - before[j]) < 1e-9)) return;
    }
    throw new Error("The power shape at rated power does not converge.");
  }

  /** Put the core in a xenon-free state at a uniform temperature, `SHUTDOWN_TIME` after running at full power. */
  makeCold(temp: number) {
    this.neutrons = 1e-4;
    this.precursors = 1e-4;
    this.boron = STARTUP_BORON;
    this.fuelProfile.fill(temp);
    this.iodineProfile.fill(0);
    this.xenonProfile.fill(0);
    this.decay.forEach((group, g) => group.forEach((_, i) => { group[i] *= Math.exp(-SHUTDOWN_TIME / DECAY_GROUPS[g].tau); }));
    for (let i = 0; i < 200; i++) this.updateReactivity(temp, 0);
  }

  /** Move xenon and iodine up (positive) or down, as after a clumsy load change. @param size relative change at the ends */
  tiltXenon(iodine: number, xenon: number) {
    for (let i = 0; i < COUNT; i++) {
      const height = Math.sin(Math.PI * ((i + 0.5) / SLICES - 0.5));
      this.iodineProfile[i] *= 1 + iodine * height;
      this.xenonProfile[i] *= 1 + xenon * height;
    }
  }

  private decayAt(i: number) {
    let power = 0;
    for (let g = 0; g < DECAY_GROUPS.length; g++) power += DECAY_GROUPS[g].fraction * this.decay[g][i];
    return power;
  }

  get decayPower() {
    return RATED_THERMAL * sum(DECAY_GROUPS.map((g, i) => g.fraction * mean(this.decay[i])));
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
    return sum(this.rods[bank]) / QUARTERS;
  }

  /** Reactivity that a bank takes at the moment, pcm (positive). */
  bankWorth(bank: number) {
    return BANK_WORTH[bank] * this.shape.average(this.coverage[bank]);
  }

  private isStuck(bank: number, rod: number) {
    return this.stuck?.bank === bank && this.stuck.rod === rod;
  }

  private targetOf(bank: number) {
    return this.scrammed ? 1 : this.targets[bank];
  }

  scram() {
    this.scrammed = true;
    this.partialTrip = false;
    this.targets = this.targets.map(() => 1);
  }

  /** Cut power within seconds by dropping whole banks, P1 first, until they absorb at least `worth` pcm more. */
  dropBanks(worth: number) {
    let missing = worth;
    for (const b of CONTROL_BANKS) {
      if (missing <= 0) break;
      missing -= BANK_WORTH[b] - this.bankWorth(b);
      this.targets[b] = 1;
      this.partialTrip = true;
    }
  }

  /** @returns heat passed to the coolant, MW */
  step(dt: number, coolant: CoolantState): number {
    this.stepRods(dt);
    this.updateReactivity(coolant.temp + coolant.voids * VOID_AS_KELVIN, coolant.rise);

    // Point kinetics with one delayed group and the prompt-jump approximation:
    // stable at any time step, and still shows prompt drop and delayed tail.
    this.precursors = this.precursors * Math.exp(this.growthRate * dt) + SOURCE * dt;
    this.neutrons = (BETA * this.precursors) / (BETA - this.cappedReactivity);

    this.stepPoisons(dt);
    return this.stepFuel(dt, coolant);
  }

  private stepFuel(dt: number, { temp, rise, flow, uncovered }: CoolantState) {
    const { shape, fuelProfile, integrityProfile } = this;
    // Pumps cannot push water through a part of the core that has none.
    const conductance = FUEL_CONDUCTANCE * (0.1 + 0.9 * Math.pow(flow * (1 - uncovered), 0.8));
    const fission = this.neutrons * (1 - DECAY_TOTAL);
    let toCoolant = 0;
    for (let i = 0; i < COUNT; i++) {
      // Water is lost from the top. Steam hardly cools the fuel: the 0.5% that is left stands for steam and radiation.
      const dry = uncovered > 0 ? cover(i, uncovered) : 0;
      const passed = conductance * (1 - 0.995 * dry) * (fuelProfile[i] - temp - rise * this.heating[i]);
      const made = RATED_THERMAL * (fission * shape.power[i] + this.decayAt(i));
      fuelProfile[i] += ((made - passed) / FUEL_HEAT_CAPACITY) * dt;
      toCoolant += passed / COUNT;

      if (fuelProfile[i] > FUEL_DAMAGE_TEMP) {
        const severity = (fuelProfile[i] - FUEL_DAMAGE_TEMP) / (FUEL_MELT_TEMP - FUEL_DAMAGE_TEMP);
        integrityProfile[i] = Math.max(0, integrityProfile[i] - 0.03 * severity * dt);
      }
      if (fuelProfile[i] > FUEL_MELT_TEMP) integrityProfile[i] = 0;
    }
    return toCoolant;
  }

  private stepRods(dt: number) {
    if (this.stuck) {
      this.stuck.time -= dt;
      if (this.stuck.time <= 0) this.stuck = null;
    }
    if (this.partialTrip && !this.rodsMoving) this.partialTrip = false;
    let anyMoved = false;
    this.rods.forEach((bank, b) => {
      let moved = false;
      const target = this.targetOf(b);
      for (let r = 0; r < QUARTERS; r++) {
        if (bank[r] === target || this.isStuck(b, r)) continue;
        // Rods fall into the core, but the drives have to pull them out.
        const dropping = this.scrammed || (this.partialTrip && target > bank[r]);
        if (!dropping && b !== SHUTDOWN_BANK && this.blocked === (target > bank[r] ? "insertion" : "withdrawal")) continue;
        const step = (dropping ? TRIP_SPEED : ROD_SPEED) * dt;
        // Rods within a bank never move in perfect lockstep.
        bank[r] = approach(bank[r], target, step * (1 - 0.04 * r));
        moved = true;
      }
      if (moved) this.updateCoverage(b);
      anyMoved ||= moved;
    });
    if (anyMoved) this.updateAbsorption();
  }

  private updateCoverage(bank: number) {
    const coverage = this.coverage[bank];
    coverage.fill(0);
    for (const position of this.rods[bank]) {
      for (let i = 0; i < COUNT; i++) coverage[i] += cover(i, position) / QUARTERS;
    }
  }

  private updateAbsorption() {
    const { absorption } = this;
    absorption.fill(0);
    this.coverage.forEach((coverage, b) => {
      const worth = BANK_WORTH[b];
      for (let i = 0; i < COUNT; i++) absorption[i] += worth * coverage[i];
    });
  }

  private updateReactivity(coolantTemp: number, rise: number) {
    const { shape, local, fuelProfile, xenonProfile, absorption } = this;
    heating(shape.power, this.heating);
    const uniform = BORON * (this.boron - NOMINAL_BORON);
    for (let i = 0; i < COUNT; i++) {
      local[i] = uniform - absorption[i] + XENON * xenonProfile[i] + DOPPLER * (fuelProfile[i] - REF_FUEL)
        + MODERATOR * (coolantTemp + rise * this.heating[i] - MEAN_COOLANT);
    }
    shape.update(local);

    const r = this.reactivity;
    r.excess = excess + shape.leakage;
    r.boron = uniform;
    r.rods = -shape.average(absorption);
    r.xenon = XENON * shape.average(xenonProfile);
    r.doppler = DOPPLER * (shape.average(fuelProfile) - REF_FUEL);
    r.moderator = MODERATOR * (coolantTemp + rise * shape.average(this.heating) - MEAN_COOLANT);
    r.net = excess + shape.eigenvalue;
  }

  private stepPoisons(dt: number) {
    const { iodineProfile, xenonProfile, shape } = this;
    for (let i = 0; i < COUNT; i++) {
      const n = this.neutrons * shape.power[i];
      iodineProfile[i] += I_DECAY * (n - iodineProfile[i]) * dt;
      xenonProfile[i] += ((XE_DECAY + XE_BURN) * (0.95 * iodineProfile[i] + 0.05 * n)
        - (XE_DECAY + XE_BURN * n) * xenonProfile[i]) * dt;
    }
    for (let g = 0; g < DECAY_GROUPS.length; g++) {
      const group = this.decay[g];
      const share = dt / DECAY_GROUPS[g].tau;
      for (let i = 0; i < COUNT; i++) group[i] += (this.neutrons * shape.power[i] - group[i]) * share;
    }
  }
}

/** Where the rods stand at full power: P1 half way, the others nearly out. Assumption, worth about 300 pcm. */
export const FULL_POWER_RODS = [0.45, 0, 0.1, 0, 0, 0];

// The core is exactly critical at full power with FULL_POWER_RODS and NOMINAL_BORON.
const reference = new Reactor(FULL_POWER_RODS);
excess = -reference.shape.eigenvalue;
/** Axial offset of that core. Automatic control keeps the power shape close to it. */
export const REFERENCE_OFFSET = reference.axialOffset;
export const REFERENCE_XENON_OFFSET = reference.xenonOffset;
/** Its power shape, xenon and what each rod bank takes (pcm), to compare with. */
export const REFERENCE = {
  power: reference.shape.power,
  xenon: reference.xenonProfile,
  bankWorth: ROD_BANKS.map((_, b) => reference.bankWorth(b)),
};
