import { MINUTE } from "./clock";

/** Nominal grid frequency, Hz. */
export const GRID_FREQUENCY = 50;
/**
 * Surplus power that raises the frequency by 1 Hz once the other plants have reacted, MW. The European grid is designed
 * so that losing 3000 MW moves it by 0.2 Hz at most [ENTSO-E], so in practice it is even stiffer than this.
 */
const STIFFNESS = 3000 / 0.2;
/** Other plants take over a lasting surplus or shortage within 15 minutes [ENTSO-E]: three time constants, s. */
const RESTORE_TIME = 5 * MINUTE;
/** Normal range around GRID_FREQUENCY, Hz. */
export const FREQUENCY_RANGE = 0.05;

/** The European grid, as far as this one plant can move it. */
export class PowerGrid {
  /** Surplus that the other plants have already made up for, MW. */
  private balanced: number;
  /** Difference from GRID_FREQUENCY, Hz. */
  deviation = 0;

  /** @param surplus output of the plant minus what the grid asked of it, MW */
  constructor(surplus: number) {
    this.balanced = surplus;
  }

  get frequency() {
    return GRID_FREQUENCY + this.deviation;
  }

  /** @param connected whether the plant has a grid to be connected to */
  step(dt: number, surplus: number, connected: boolean) {
    if (connected) this.balanced += ((surplus - this.balanced) / RESTORE_TIME) * dt;
    else this.balanced = surplus;
    this.deviation = (surplus - this.balanced) / STIFFNESS;
  }
}
