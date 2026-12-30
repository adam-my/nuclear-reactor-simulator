/**
 * Automatic core control of the EPR. The rods hold the average coolant temperature and the axial offset at the same
 * time, and the temperature comes first. Boron makes up for slow changes [PCSR 4.3, section 5.2.3].
 * The plant can stay in automatic mode between 25% and 100% power [ARIS, section 10.3].
 *
 * How the rods are shared between the two jobs is an assumption: the light banks P1 and P2 go deep into the core and hold
 * the temperature, the heavy banks P3 to P5 stay near the top and hold the axial offset.
 */
import { MEAN_COOLANT, NO_LOAD_TEMP, ROD_SPEED } from "./epr";
import { CONTROL_BANKS, MODERATOR, POWER_DEFECT, type RodSet } from "./reactor";
import { clamp, sum } from "./util";

/** Lowest power that automatic mode holds. The bypass takes the steam the turbine does not need [ARIS]. */
export const MIN_AUTO_POWER = 0.25;
/** Below this load the steam pressure is constant instead of the coolant temperature [T1391]. */
const CONSTANT_PRESSURE_BELOW = 0.6;

/** The axial offset should stay within 5% of its reference during load following [IAEA NP-T-3.23]. */
export const OFFSET_BAND = 0.05;

// Controller settings. Assumptions, tuned for the load changes the EPR is designed for.
const DEAD_BAND = 0.5; // K
const FULL_SPEED_ERROR = 1.5; // K beyond which rods move at full speed
const ANTICIPATION = 30; // K per unit of sudden mismatch between reactor and turbine power
const ANTICIPATION_TIME = 40; // s after which a mismatch no longer counts as sudden
const POWER_GAIN = 60; // K per unit of power, when holding power instead of temperature
const OFFSET_DEAD_BAND = 0.015;
const OFFSET_FULL_SPEED = 0.05; // axial offset error beyond which the heavy banks move at OFFSET_SPEED
const OFFSET_SPEED = 0.3 * ROD_SPEED;
/** Fraction of full rod speed. Slower temperature corrections than this may go against the axial offset control. */
const TEMPERATURE_FIRST = 0.15;
const BORON_START = 45; // pcm of rods too many or too few that starts a boron change
const BORON_STOP = 15;
/** K off target beyond which boron helps, because the rods cannot hold the temperature on their own. */
const BORON_HELPS = 4;

/** Banks of a group enter the core one after the other, each when the one before is this far in. */
const OVERLAP = 0.5;
export const LIGHT_BANKS = CONTROL_BANKS.slice(0, 2);
export const HEAVY_BANKS = CONTROL_BANKS.slice(2);

/** How far a sequence of banks can travel, in lengths of the core. */
export const sequenceLength = (banks: number) => 1 + OVERLAP * (banks - 1);

/** Insertion of each bank when the sequence has travelled `x`. */
export const sequence = (x: number, banks: number) => Array.from({ length: banks }, (_, b) => clamp(x - OVERLAP * b));

/** Where in the sequence banks with the same total insertion are. */
export function sequencePosition(insertions: number[]) {
  const total = sum(insertions);
  let [low, high] = [0, sequenceLength(insertions.length)];
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    if (sum(sequence(middle, insertions.length)) < total) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Mean coolant temperature the rods aim for at a given turbine load, K (the EPR's part load diagram). */
export function temperatureProgram(load: number) {
  return NO_LOAD_TEMP + (MEAN_COOLANT - NO_LOAD_TEMP) * clamp(load / CONSTANT_PRESSURE_BELOW);
}

/** The light banks keep this part of their worth in reserve, to lower the power further. Assumption. */
const RESERVE = 0.2;

/**
 * How much the light banks should absorb at a given power, pcm: just enough that pulling them out brings the plant back
 * to full power without touching the boron, as far as their worth allows. Boron then only has to follow xenon and make up
 * for the heavy banks.
 */
export function referenceWorth(power: number, { reference, bankWorth }: RodSet) {
  const wanted = sum(LIGHT_BANKS.map((b) => reference.bankWorth[b]))
    + POWER_DEFECT * (1 - power) + MODERATOR * (temperatureProgram(power) - MEAN_COOLANT);
  return Math.min(wanted, (1 - RESERVE) * sum(LIGHT_BANKS.map((b) => bankWorth[b])));
}

export type BoronAction = "borate" | "hold" | "dilute";

type Measurements = {
  /** Reactor power and turbine steam flow, fractions of rated. */
  power: number;
  load: number;
  coolantTemp: number;
  axialOffset: number;
  /** Direction in which the surveillance of the power shape does not let the banks move. */
  blocked: "withdrawal" | "insertion" | null;
};

export class ReactorControl {
  private slowMismatch = 0;
  /** Positions in the sequences P1-P2 and P3-P5. */
  private light = 0;
  private heavy = 0;
  /** Where the operator wants the heavy banks, when the axial offset is controlled by hand. */
  heavyTarget: number | null = null;

  constructor(private readonly rodSet: RodSet) {}

  /** Start from the present state, so that switching to automatic does not make the rods jump. */
  reset({ power, load }: Measurements, targets: number[]) {
    this.slowMismatch = power - load;
    this.follow(targets);
    this.heavyTarget = null;
  }

  /** Take over rod positions that something else has set. */
  follow(targets: number[]) {
    this.light = sequencePosition(LIGHT_BANKS.map((b) => targets[b]));
    this.heavy = sequencePosition(HEAVY_BANKS.map((b) => targets[b]));
  }

  /** @returns new targets of the control banks */
  rods(dt: number, measured: Measurements): number[] {
    const { power, load, coolantTemp, axialOffset, blocked } = measured;
    const allowed = (speed: number) => (blocked === (speed > 0 ? "insertion" : "withdrawal") ? 0 : speed);
    const mismatch = power - load;
    this.slowMismatch += ((mismatch - this.slowMismatch) / ANTICIPATION_TIME) * dt;
    // At low load the bypass sets the temperature, so the rods hold the power. If the bypass or the steam generators
    // cannot take the heat, the coolant still must not get hotter than at full load.
    const error = load < MIN_AUTO_POWER
      ? Math.max(POWER_GAIN * (power - MIN_AUTO_POWER), coolantTemp - MEAN_COOLANT)
      : coolantTemp - temperatureProgram(load) + ANTICIPATION * (mismatch - this.slowMismatch);
    const beyond = Math.sign(error) * Math.max(0, Math.abs(error) - DEAD_BAND);
    // Positive = inserting
    const demand = allowed(clamp(beyond / FULL_SPEED_ERROR, -1, 1));

    const lightEnd = sequenceLength(LIGHT_BANKS.length);
    const heavyEnd = sequenceLength(HEAVY_BANKS.length);
    // Grey rods have to move further for the same effect.
    const lightSpeed = clamp(demand / this.rodSet.strength(LIGHT_BANKS[0]), -1, 1) * ROD_SPEED;
    const light = this.light + lightSpeed * dt;
    this.light = clamp(light, 0, lightEnd);

    // The heavy banks help when the light ones have reached their end or when the temperature is far off.
    let heavySpeed = 0;
    if (light !== this.light || Math.abs(demand) === 1) heavySpeed = demand * ROD_SPEED;
    else if (this.heavyTarget !== null) heavySpeed = clamp((this.heavyTarget - this.heavy) / dt, -ROD_SPEED, ROD_SPEED);
    else if (load >= MIN_AUTO_POWER) {
      const excess = axialOffset - this.rodSet.reference.offset;
      const tilt = Math.sign(excess) * Math.max(0, Math.abs(excess) - OFFSET_DEAD_BAND);
      const wanted = clamp(tilt / OFFSET_FULL_SPEED, -1, 1) * OFFSET_SPEED;
      if (wanted * demand >= 0 || Math.abs(demand) < TEMPERATURE_FIRST) heavySpeed = wanted;
    }
    this.heavy = clamp(this.heavy + allowed(heavySpeed) * dt, 0, heavyEnd);
    return [...sequence(this.light, LIGHT_BANKS.length), ...sequence(this.heavy, HEAVY_BANKS.length)];
  }

  /**
   * Borates while the light banks absorb too much for the present power, dilutes while they absorb too little, and goes on
   * until they are back at their reference. @param worth absorbed by the light banks, pcm
   */
  stepBoron(current: BoronAction, worth: number, { power, load, coolantTemp }: Measurements): BoronAction {
    const error = coolantTemp - (load < MIN_AUTO_POWER ? MEAN_COOLANT : temperatureProgram(load));
    if (error > BORON_HELPS) return "borate";
    if (error < -BORON_HELPS && load >= MIN_AUTO_POWER) return "dilute";
    const surplus = worth - referenceWorth(power, this.rodSet);
    if (surplus > BORON_START) return "borate";
    if (surplus < -BORON_START) return "dilute";
    return Math.abs(surplus) < BORON_STOP ? "hold" : current;
  }
}
