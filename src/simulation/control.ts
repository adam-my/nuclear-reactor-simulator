/**
 * Automatic reactor control of the EPR: rods hold the coolant temperature, boron makes up for slow changes, and
 * a limitation function cuts power quickly when the plant loses its load, a coolant pump or a feed pump.
 * The plant can stay in automatic mode between 25% and 100% power [ARIS, section 10.3].
 */
import { MEAN_COOLANT, NO_LOAD_TEMP, ROD_SPEED } from "./epr";
import { FULL_POWER_INSERTION, POWER_DEFECT, rodCurve, ROD_CONTROL_WORTH, MODERATOR } from "./reactor";
import { clamp } from "./util";

/** Lowest power that automatic mode holds. The bypass takes the steam the turbine does not need [ARIS]. */
export const MIN_AUTO_POWER = 0.25;
/** Below this load the steam pressure is constant instead of the coolant temperature [T1391]. */
const CONSTANT_PRESSURE_BELOW = 0.6;

// Controller settings. Assumptions, tuned for the load changes the EPR is designed for.
const DEAD_BAND = 0.5; // K
const FULL_SPEED_ERROR = 3; // K beyond which rods move at full speed
const ANTICIPATION = 30; // K per unit of sudden mismatch between reactor and turbine power
const ANTICIPATION_TIME = 40; // s after which a mismatch no longer counts as sudden
const POWER_GAIN = 60; // K per unit of power, when holding power instead of temperature
const BORON_START = 0.04; // rods this far from their reference start a boron change
const BORON_STOP = 0.01;

/** Mean coolant temperature the rods aim for at a given turbine load, K (the EPR's part load diagram). */
export function temperatureProgram(load: number) {
  return NO_LOAD_TEMP + (MEAN_COOLANT - NO_LOAD_TEMP) * clamp(load / CONSTANT_PRESSURE_BELOW);
}

/** Rod insertion that changes reactivity by `worth` pcm compared to `from`. */
export function insertionAfter(from: number, worth: number) {
  const goal = rodCurve(from) - worth / ROD_CONTROL_WORTH;
  let [low, high] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (rodCurve(middle) < goal) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/**
 * Where the rods belong at a given power: just deep enough that pulling them out brings the plant back to full
 * power without touching the boron. Boron then only has to follow xenon.
 */
export function referenceInsertion(power: number) {
  const cooler = MODERATOR * (temperatureProgram(power) - MEAN_COOLANT);
  return insertionAfter(FULL_POWER_INSERTION, -(POWER_DEFECT * (1 - power) + cooler));
}

export type BoronAction = "borate" | "hold" | "dilute";

export class ReactorControl {
  private slowMismatch = 0;

  /** Forget the past, so that switching to automatic does not make the rods jump. @param mismatch reactor minus turbine power */
  reset(mismatch: number) {
    this.slowMismatch = mismatch;
  }

  /** @returns rod speed, positive = inserting, in fractions of full travel per second */
  rodSpeed(dt: number, { power, load, coolantTemp }: { power: number; load: number; coolantTemp: number }) {
    const mismatch = power - load;
    this.slowMismatch += ((mismatch - this.slowMismatch) / ANTICIPATION_TIME) * dt;
    // At low load the bypass sets the temperature, so the rods hold the power. If the bypass or the steam generators
    // cannot take the heat, the coolant still must not get hotter than at full load.
    const error = load < MIN_AUTO_POWER
      ? Math.max(POWER_GAIN * (power - MIN_AUTO_POWER), coolantTemp - MEAN_COOLANT)
      : coolantTemp - temperatureProgram(load) + ANTICIPATION * (mismatch - this.slowMismatch);
    const beyond = Math.sign(error) * Math.max(0, Math.abs(error) - DEAD_BAND);
    return ROD_SPEED * clamp(beyond / FULL_SPEED_ERROR, -1, 1);
  }

  /**
   * Borates while the rods are too deep in the core, dilutes while they are too far out, and goes on until they are
   * back at their reference.
   */
  stepBoron(current: BoronAction, insertion: number, power: number): BoronAction {
    const depth = insertion - referenceInsertion(power);
    if (depth > BORON_START) return "borate";
    if (depth < -BORON_START) return "dilute";
    return Math.abs(depth) < BORON_STOP ? "hold" : current;
  }
}
