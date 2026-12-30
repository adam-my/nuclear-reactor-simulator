import { HOUR, MINUTE } from "./clock";
import { clamp } from "./util";

/** Nominal grid frequency, Hz. */
export const GRID_FREQUENCY = 50;
/** Standard frequency range around GRID_FREQUENCY, Hz [ENTSO-E LFC report 2024]. */
export const FREQUENCY_RANGE = 0.05;

/** A network whose generators all turn together. */
export type Area = {
  /** Consumption, MW. */
  load: number;
  /** Primary control of all other plants together, MW per Hz. */
  response: number;
  /** Most power that the other plants can still add once their primary control has done its part, MW. */
  reserve: number;
  /** Part of it that the secondary control signal N calls up between 0 and 1, MW. */
  secondary: number;
  /** Slow plants take over from secondary control. */
  tertiary: boolean;
};

/** Largest loss that primary control alone has to handle, MW [UCTE appendix 1]. */
export const REFERENCE_INCIDENT = 3000;

/**
 * Continental Europe on a day with much consumption. All plants together have to add 3000 MW when the frequency falls by
 * 200 mHz [UCTE appendix 1]. The secondary reserve is that of France, 500 to 1180 MW [RTE].
 */
const CONTINENT: Area = { load: 300_000, response: REFERENCE_INCIDENT / 0.2, reserve: Infinity, secondary: 1000, tertiary: true };
/**
 * Region around the plant that is cut off in the "Grid split" scenario. Made up, small enough for one plant to matter. Its
 * plants have the same share in primary control as in its consumption.
 */
const REGION: Area = { load: 20_000, response: 1000, reserve: 400, secondary: 400, tertiary: false };
/** Import that the region loses with its lines, MW. Made up. */
export const LOST_IMPORT = 800;

/** Energy in all rotors, as seconds of consumption: starting time constant of the network, s. */
const STARTING_TIME = 10.7; // [ENTSO-E 2021, table 2.4]
/** Consumption falls by this part per Hz, because motors slow down. */
const SELF_REGULATION = 0.02; // [ENTSO-E 2021, table 2.4]
/** Lag of the other plants' primary control, s. Nearly all of it has to be there after 15 to 30 s [UCTE appendix 1]. */
const PRIMARY_LAG = 8;
/** Secondary and tertiary control bring the frequency back within 15 minutes [ENTSO-E]: three time constants, s. */
const RESTORE_TIME = 5 * MINUTE;
const TERTIARY_TIME = 15 * MINUTE;

/**
 * Imbalance that is always there, standard deviation in MW for the continent. Chosen so that the frequency has the
 * standard deviation of 22 mHz that was measured in 2023 and 2024 [ENTSO-E LFC report 2024].
 */
const FLUCTUATION = 350;
const PERIODS = [47, 83, 149, 263, 467, 823]; // s, without a common multiple
/** Plants change their output on the hour, consumption changes all the time. Largest difference, MW. */
const HOURLY_STEP = 2000;
const HOURLY_RAMP = 10 * MINUTE; // around the full hour

/**
 * Automatic load shedding at 49, 48.5 and 48 Hz: 10 to 20% of the consumption in the first stage, 10 to 15% in the others
 * [UCTE appendix 1].
 */
const SHEDDING_STARTS = 1; // Hz below nominal
const SHEDDING_STEP = 0.5; // Hz between stages
const SHEDDING_STAGES = 3;
const SHEDDING_PART = 0.15;
/** Generators disconnect this far from 50 Hz, and then the whole area is dark [UCTE appendix 1]. */
const COLLAPSE = 2.5;

/** The lines of a region can be closed again once its frequency is this close to the rest of Europe [ENTSO-E 2021], Hz. */
export const RECONNECT_RANGE = 0.1;
const RECONNECT_TIME = MINUTE; // for so long
/** After this time the grid operator cuts off customers by hand to restore the frequency. */
const PATIENCE = 30 * MINUTE;
const MANUAL_SHEDDING = 100 / MINUTE; // MW/s

export type GridEvent = "shed" | "manual" | "reconnected" | "collapsed";

/**
 * The grid as one large rotor. Any shortage of power slows it down until the primary control of all plants has made up
 * for it. Then secondary control brings the frequency back to 50 Hz.
 */
export class PowerGrid {
  private area: Area;
  /** Difference from GRID_FREQUENCY, Hz. */
  deviation = 0;
  /** Set to 0 for a grid that only moves when something happens. */
  fluctuations = 1;
  /** Power that is missing since an incident, MW. */
  private shortage = 0;
  /** Consumption switched off to save the rest, MW. */
  shed = 0;
  /** What the other plants add or take away: primary control, and secondary and tertiary control. MW. */
  private primary = 0;
  private restored = 0;
  private secondary = 0;
  private stages = 0;
  private splitTime = 0;
  private calmTime = 0;
  /** How often lines to a cut off region were closed again. */
  reconnections = 0;

  /**
   * @param expected output of the plant minus what the grid asked of it, MW, that the others have made up for
   * @param whole the network that the plant belongs to as long as all lines work
   */
  constructor(private expected: number, private readonly whole = CONTINENT) {
    this.area = whole;
  }

  get frequency() {
    return GRID_FREQUENCY + this.deviation;
  }

  /** Whether the plant is in a region that has lost its lines to the rest of Europe. */
  get split() {
    return this.area === REGION;
  }

  /** Secondary control signal N, -1..1, that the grid operator sends to all plants that take part. */
  get signal() {
    return clamp(this.secondary / this.area.secondary, -1, 1);
  }

  /** Power still missing at 50 Hz, MW. */
  get missing() {
    return -this.deviation * (this.area.response + SELF_REGULATION * this.area.load);
  }

  /** Plants elsewhere fail. @param lost MW */
  incident(lost: number) {
    this.shortage += lost;
  }

  /** The lines between the region and the rest of Europe trip. @param surplus as in `step` */
  isolate(surplus: number) {
    if (this.split) return;
    this.area = REGION;
    this.settle(surplus);
    this.shortage = LOST_IMPORT;
  }

  private settle(surplus: number) {
    this.expected = surplus;
    this.shortage = this.shed = this.primary = this.restored = this.secondary = 0;
    this.stages = this.splitTime = this.calmTime = 0;
  }

  private reconnect(surplus: number) {
    this.area = this.whole;
    this.settle(surplus);
    this.deviation = 0;
  }

  /** Imbalance from all the small changes, MW. The same for the same plant time, whatever the speed of the clock. */
  private noise(time: number) {
    const waves = PERIODS.reduce((total, period, i) => total + Math.sin((2 * Math.PI * time) / period + i * i), 0) * Math.sqrt(2 / PERIODS.length);
    const hour = time / HOUR + 0.5; // 0 half an hour before each full hour
    const inside = (hour - Math.floor(hour) - 0.5) * HOUR; // s from the nearest full hour
    // Consumption rises steadily, output in steps: too little before the hour, too much after it.
    const steps = clamp(inside / (HOURLY_RAMP / 2), -1, 1) / 2 - inside / HOUR;
    const rising = Math.sign(Math.cos((2 * Math.PI * (time - 100 * MINUTE)) / (24 * HOUR)));
    return this.fluctuations * (this.area.load / CONTINENT.load) * (FLUCTUATION * waves + HOURLY_STEP * rising * steps);
  }

  /**
   * @param surplus output of the plant minus what the grid asks of it, MW
   * @param connected whether the plant has a grid to be connected to
   */
  step(dt: number, time: number, surplus: number, connected: boolean): GridEvent | null {
    if (!connected) {
      this.reconnect(surplus);
      return null;
    }
    const { load, response, reserve, tertiary } = this.area;
    const selfRegulation = SELF_REGULATION * load;
    const inertia = (STARTING_TIME * load) / GRID_FREQUENCY; // MW s/Hz
    const imbalance = surplus - this.expected + this.noise(time) - this.shortage + this.shed + this.primary + this.restored;
    this.deviation += ((imbalance - selfRegulation * this.deviation) / inertia) * dt;
    this.primary += ((-response * this.deviation - this.primary) / PRIMARY_LAG) * dt;

    const wanted = (-(response + selfRegulation) * this.deviation / RESTORE_TIME) * dt;
    const change = Math.min(wanted, reserve - this.restored);
    this.restored += change;
    this.secondary += change - (tertiary ? (this.secondary / TERTIARY_TIME) * dt : 0);

    return this.split ? this.stepRegion(dt, surplus) : null;
  }

  private stepRegion(dt: number, surplus: number): GridEvent | null {
    this.splitTime += dt;
    if (Math.abs(this.deviation) > COLLAPSE) return "collapsed";
    if (this.stages < SHEDDING_STAGES && this.deviation < -(SHEDDING_STARTS + SHEDDING_STEP * this.stages)) {
      this.stages++;
      this.shed += SHEDDING_PART * this.area.load;
      return "shed";
    }
    this.calmTime = Math.abs(this.deviation) < RECONNECT_RANGE ? this.calmTime + dt : 0;
    if (this.calmTime >= RECONNECT_TIME) {
      this.reconnect(surplus);
      this.reconnections++;
      return "reconnected";
    }
    if (this.splitTime > PATIENCE && this.deviation < -RECONNECT_RANGE) {
      const first = this.splitTime - dt <= PATIENCE;
      this.shed += MANUAL_SHEDDING * dt;
      if (first) return "manual";
    }
    return null;
  }
}
