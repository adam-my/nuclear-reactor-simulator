import { GENERATOR_POLE_PAIRS, GENERATOR_RATING, HOUSE_LOAD, RATED_ELECTRIC, RATED_THERMAL, TURBINE_RPM } from "./epr";
import { GRID_FREQUENCY } from "./grid";
import { STEAM_ENERGY, TOTAL_STEAM } from "./steam-generator";
import { approach, clamp } from "./util";

export const SYNC_RPM = TURBINE_RPM;
const SYNC_WINDOW = 6; // rpm
export const SYNC_ANGLE = 30; // largest phase error at which the breaker may close, degrees
export const OVERSPEED_RPM = 1.1 * SYNC_RPM;

/** Stored at 1500 rpm, MJ. Assumption: 5 s at the generator rating of 1950 MVA [T1391], in the usual range of large turbine generators. */
const ROTOR_ENERGY = 10000;
const FRICTION = 68; // MW at 1500 rpm
const EFFICIENCY = (RATED_ELECTRIC + FRICTION) / RATED_THERMAL;

const VALVE_SPEED = 0.15; // of full opening per second in normal operation
const FAST_CLOSING = 4; // of full opening per second once the generator has lost its load
const RUNBACK_SPEED = 0.05; // of rated load per second, when a pump is lost
/** Load change of the fastest setting, per second. */
export const FASTEST_RAMP = 0.05;

/**
 * Primary control: a change of the frequency by 4% would change the load by 100%. Typical French units give 25 MW of 900
 * and 34 MW of 1300 for 50 mHz [IAEA NP-T-3.23, table 1], which is 3.6% and 3.8%.
 */
export const DROOP = 0.04;
/** Largest share of rated output for primary control. The EPR is built for 800 000 such steps [PCSR 18.2]. */
export const PRIMARY_RESERVE = 0.025;
/** The same for secondary control. Both together make 10% [T1391]. French plants set aside 5 to 10% [IAEA NP-T-3.23]. */
export const SECONDARY_RESERVE = 0.075;
const SECONDARY_RAMP = 0.01 / 60; // of rated output per second [PCSR 18.2]
/** No support takes the load below this, the lowest power for frequency control [ARIS, section 10.3]. */
const LOWEST_SUPPORTED = 0.25;

/** Synchronous reactance, per unit. Assumption: large turbine generators have about 1.8 to 2. */
const REACTANCE = 1.9;
/**
 * Most power the grid can draw from the generator, MW, reached at STABILITY_LIMIT. The voltage inside the generator is
 * held at the value needed at rated output: E = |V + jXI|, with V and I at 1 per unit.
 */
const RATED_POWER_FACTOR = RATED_ELECTRIC / GENERATOR_RATING;
const INNER_VOLTAGE = Math.hypot(1 + REACTANCE * Math.sqrt(1 - RATED_POWER_FACTOR ** 2), REACTANCE * RATED_POWER_FACTOR);
export const PULL_OUT_POWER = (GENERATOR_RATING * INNER_VOLTAGE) / REACTANCE;
/** Load angle beyond which the grid cannot hold the generator any more, degrees. */
export const STABILITY_LIMIT = 90;
const SWING_DAMPING = 0.5; // of critical, for small load angles. Assumption.

const degrees = (radians: number) => (radians * 180) / Math.PI;

/** Turbine and generator on a single shaft. */
export class Turbine {
  rpm = 0;
  /** Load the operator wants, as a fraction of rated output. */
  target = 0;
  /** Load the turbine controller aims for right now. Moves towards `target` at `ramp`. */
  setpoint = 0;
  /** How quickly the load may change, fraction of rated output per second. */
  ramp = 0.05 / 60;
  /** Whether the turbine changes its load with the grid frequency (primary), and with the signal N (secondary). */
  primaryControl = false;
  secondaryControl = false;
  /** What they add to the setpoint right now, fractions of rated output. */
  primary = 0;
  secondary = 0;
  /** Opening of the steam valves, 0..1. */
  governor = 0;
  tripped = false;
  /** House load operation: cut off from the grid, but still powering the plant itself. */
  island = false;
  /** Generator breaker: closed = locked to the grid. */
  breaker = false;
  steamFlow = 0;
  shaftPower = 0; // MW
  electricPower = 0; // MW

  /**
   * Lead of the generator's wave over the grid's, degrees. Negative = behind. Connected to the grid this is the load
   * angle: the more power the generator delivers, the further its rotor runs ahead.
   */
  phase = 0;
  /** Phase error when the breaker was last closed by hand, degrees. */
  syncAngle: number | null = null;
  /** Frequency of the grid the generator is or can be connected to, Hz. */
  gridFrequency = GRID_FREQUENCY;

  get frequency() {
    return (this.rpm / 60) * GENERATOR_POLE_PAIRS;
  }

  get atSpeed() {
    return Math.abs(this.rpm - SYNC_RPM) <= SYNC_WINDOW;
  }

  get inSync() {
    return this.atSpeed && Math.abs(this.phase) <= SYNC_ANGLE;
  }

  /** @param power MW */
  connectAt(power: number) {
    this.breaker = true;
    this.target = this.setpoint = power / RATED_ELECTRIC;
    this.governor = 1;
    this.steamFlow = TOTAL_STEAM * this.target;
    this.rpm = SYNC_RPM;
    this.electricPower = power;
    this.phase = degrees(Math.asin(power / PULL_OUT_POWER));
  }

  /** Opens the generator breaker. The turbine keeps the plant itself going if it was producing power. */
  disconnect() {
    if (!this.breaker) return;
    this.breaker = false;
    this.primary = this.secondary = 0;
    this.island = !this.tripped;
  }

  trip() {
    this.tripped = true;
    this.breaker = this.island = false;
    this.target = this.setpoint = this.governor = this.primary = this.secondary = 0;
  }

  /** Load that the controller asks for: programme, plus k x frequency deviation, plus N x reserve [IAEA NP-T-3.23, II-5.1]. */
  get reference() {
    return this.setpoint + this.primary + this.secondary;
  }

  /** Part of the rated output that primary and secondary control may use. */
  get reserve() {
    return (this.primaryControl ? PRIMARY_RESERVE : 0) + (this.secondaryControl ? SECONDARY_RESERVE : 0);
  }

  private stepFrequencyControl(dt: number, signal: number, limit: number) {
    const deviation = (this.gridFrequency - GRID_FREQUENCY) / GRID_FREQUENCY;
    const wanted = this.primaryControl ? clamp(-deviation / DROOP, -PRIMARY_RESERVE, PRIMARY_RESERVE) : 0;
    this.secondary = approach(this.secondary, this.secondaryControl ? signal * SECONDARY_RESERVE : 0, SECONDARY_RAMP * dt);
    // Never more than the plant can give. Primary control gets the room that is left.
    const room = Math.max(0, limit - this.setpoint);
    const depth = Math.max(0, this.setpoint - LOWEST_SUPPORTED);
    this.secondary = clamp(this.secondary, -depth, room);
    this.primary = clamp(wanted, -depth - this.secondary, room - this.secondary);
  }

  /** Locks the generator to the grid. It starts without load and then ramps up to the target. */
  connect() {
    this.syncAngle = this.phase;
    this.breaker = true;
    this.island = false;
    this.setpoint = 0;
  }

  /**
   * @param drive steam pressure relative to rated  @param vacuum condenser quality, 1 = design
   * @param limit highest load the rest of the plant can support, fraction of rated output
   * @param signal secondary control signal N, -1..1
   */
  stepGovernor(dt: number, drive: number, vacuum: number, limit: number, signal: number) {
    if (this.tripped) return;
    /** Valve opening that gives this much power at the shaft. */
    const opening = (shaft: number) => clamp(shaft / ((RATED_ELECTRIC + FRICTION) * vacuum * Math.max(0.2, drive)));

    if (this.breaker) {
      const rate = this.setpoint > limit ? RUNBACK_SPEED : this.ramp;
      this.setpoint = approach(this.setpoint, Math.min(this.target, limit), rate * dt);
      this.stepFrequencyControl(dt, signal, limit);
      this.governor = approach(this.governor, opening(this.reference * RATED_ELECTRIC + FRICTION), VALVE_SPEED * dt);
      return;
    }
    // Off the grid, a speed governor throttles the steam to hold just over 1500 rpm,
    // so the generator's wave slowly slides past the grid's and lines up now and then.
    const load = FRICTION + (this.island ? HOUSE_LOAD : 0);
    const speedLimit = clamp(opening(load) + 0.005 + (SYNC_RPM - this.rpm) / 200, 0, 0.2);
    const wanted = this.island || this.target > 0 ? speedLimit : 0;
    this.governor = approach(this.governor, wanted, (wanted < this.governor ? FAST_CLOSING : VALVE_SPEED) * dt);
  }

  /** @param vacuum condenser quality, 1 = design  @param gridFrequency Hz */
  stepRotor(dt: number, steamFlow: number, vacuum: number, gridFrequency: number) {
    this.gridFrequency = gridFrequency;
    this.steamFlow = steamFlow;
    this.shaftPower = steamFlow * STEAM_ENERGY * EFFICIENCY * vacuum;
    const speed = this.rpm / SYNC_RPM;

    if (this.breaker) {
      this.electricPower = this.shaftPower - FRICTION;
      // Swing equation: the grid pulls the rotor back like a spring, towards the angle that fits the power.
      // The power that flows back and forth while it swings is left out of electricPower.
      const stiffness = (2 * Math.PI * GRID_FREQUENCY) / (2 * ROTOR_ENERGY); // rad/s2 per MW
      const swing = Math.sqrt(stiffness * PULL_OUT_POWER); // rad/s for small angles
      let slip = 2 * Math.PI * (this.frequency - gridFrequency); // rad/s
      slip += (stiffness * (this.electricPower - PULL_OUT_POWER * Math.sin((this.phase * Math.PI) / 180))
        - 2 * SWING_DAMPING * swing * slip) * dt;
      this.phase += degrees(slip) * dt;
      this.rpm = (60 * (gridFrequency + slip / (2 * Math.PI))) / GENERATOR_POLE_PAIRS;
      return;
    }
    if (speed < 0.9) this.island = false;
    this.electricPower = this.island ? HOUSE_LOAD : 0;
    const energy = ROTOR_ENERGY * speed * speed
      + (this.shaftPower - this.electricPower - FRICTION * speed * speed * speed - 0.3 * Math.min(1, speed * 20)) * dt;
    this.rpm = SYNC_RPM * Math.sqrt(Math.max(0, energy) / ROTOR_ENERGY);
    const phase = this.phase + (this.frequency - gridFrequency) * 360 * dt;
    this.phase = phase - 360 * Math.round(phase / 360); // -180..180
  }
}
