import { GENERATOR_POLE_PAIRS, HOUSE_LOAD, RATED_ELECTRIC, RATED_THERMAL, TURBINE_RPM } from "./epr";
import { STEAM_ENERGY, TOTAL_STEAM } from "./steam-generator";
import { approach, clamp } from "./util";

export const SYNC_RPM = TURBINE_RPM;
/** Grid frequency, Hz. A 4-pole generator makes two waves per turn: 1500 rpm = 50 Hz. */
export const GRID_FREQUENCY = (SYNC_RPM / 60) * GENERATOR_POLE_PAIRS;
const SYNC_WINDOW = 6; // rpm
export const SYNC_ANGLE = 30; // largest phase error at which the breaker may close, degrees
export const PHASE_WARNING = 20; // degrees
export const PHASE_LIMIT = 50; // beyond this the generator is disconnected, degrees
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

const GRID_STIFFNESS = 1190; // MW of surplus the grid could hold back at 90 degrees
const SHORTAGE_PULL = 0.25; // other plants cover most of a shortage, so it drags less than a surplus pushes
const SWING_RATE = 2; // how quickly the phase swings to a new balance, rad/s
const SWING_DAMPING = 0.5;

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

  /** Lead of the generator's wave over the grid's, degrees. Negative = behind. */
  phase = 0;

  get frequency() {
    return (this.rpm / 60) * GENERATOR_POLE_PAIRS;
  }

  /** Degrees per second. */
  get phaseRate() {
    return (this.frequency - GRID_FREQUENCY) * 360;
  }

  get atSpeed() {
    return Math.abs(this.rpm - SYNC_RPM) <= SYNC_WINDOW;
  }

  get inSync() {
    return this.atSpeed && Math.abs(this.phase) <= SYNC_ANGLE;
  }

  /** Phase at which the grid holds back exactly this much surplus, as a sine. */
  private pull(demand: number) {
    const surplus = this.electricPower - demand;
    return (surplus > 0 ? surplus : surplus * SHORTAGE_PULL) / GRID_STIFFNESS;
  }

  connectAt(power: number, demand: number) {
    this.breaker = true;
    this.target = this.setpoint = power / RATED_ELECTRIC;
    this.governor = 1;
    this.steamFlow = TOTAL_STEAM * this.target;
    this.rpm = SYNC_RPM;
    this.electricPower = power;
    this.phase = degrees(Math.asin(clamp(this.pull(demand), -1, 1)));
  }

  /** Opens the generator breaker. The turbine keeps the plant itself going if it was producing power. */
  disconnect() {
    if (!this.breaker) return;
    this.breaker = false;
    this.island = !this.tripped;
  }

  trip() {
    this.tripped = true;
    this.breaker = this.island = false;
    this.target = this.setpoint = this.governor = 0;
  }

  /** Locks the generator to the grid. It starts without load and then ramps up to the target. */
  connect() {
    this.breaker = true;
    this.island = false;
    this.setpoint = 0;
  }

  /**
   * @param drive steam pressure relative to rated  @param vacuum condenser quality, 1 = design
   * @param limit highest load the rest of the plant can support, fraction of rated output
   */
  stepGovernor(dt: number, drive: number, vacuum: number, limit: number) {
    if (this.tripped) return;
    /** Valve opening that gives this much power at the shaft. */
    const opening = (shaft: number) => clamp(shaft / ((RATED_ELECTRIC + FRICTION) * vacuum * Math.max(0.2, drive)));

    if (this.breaker) {
      const rate = this.setpoint > limit ? RUNBACK_SPEED : this.ramp;
      this.setpoint = approach(this.setpoint, Math.min(this.target, limit), rate * dt);
      this.governor = approach(this.governor, opening(this.setpoint * RATED_ELECTRIC + FRICTION), VALVE_SPEED * dt);
      return;
    }
    // Off the grid, a speed governor throttles the steam to hold just over 1500 rpm,
    // so the generator's wave slowly slides past the grid's and lines up now and then.
    const load = FRICTION + (this.island ? HOUSE_LOAD : 0);
    const speedLimit = clamp(opening(load) + 0.005 + (SYNC_RPM - this.rpm) / 200, 0, 0.2);
    const wanted = this.island || this.target > 0 ? speedLimit : 0;
    this.governor = approach(this.governor, wanted, (wanted < this.governor ? FAST_CLOSING : VALVE_SPEED) * dt);
  }

  /** @param vacuum condenser quality, 1 = design  @param demand power the grid wants, MW */
  stepRotor(dt: number, steamFlow: number, vacuum: number, demand: number) {
    this.steamFlow = steamFlow;
    this.shaftPower = steamFlow * STEAM_ENERGY * EFFICIENCY * vacuum;
    const speed = this.rpm / SYNC_RPM;

    if (this.breaker) {
      this.electricPower = this.shaftPower - FRICTION;
      // Like a weight on a spring: the grid pulls the rotor back towards its own phase.
      let slip = 2 * Math.PI * (this.frequency - GRID_FREQUENCY); // rad/s
      slip += (SWING_RATE ** 2 * (this.pull(demand) - Math.sin((this.phase * Math.PI) / 180))
        - 2 * SWING_DAMPING * SWING_RATE * slip) * dt;
      this.phase += degrees(slip) * dt;
      this.rpm = SYNC_RPM + (slip / (2 * Math.PI) / GENERATOR_POLE_PAIRS) * 60;
      return;
    }
    if (speed < 0.9) this.island = false;
    this.electricPower = this.island ? HOUSE_LOAD : 0;
    const energy = ROTOR_ENERGY * speed * speed
      + (this.shaftPower - this.electricPower - FRICTION * speed * speed * speed - 0.3 * Math.min(1, speed * 20)) * dt;
    this.rpm = SYNC_RPM * Math.sqrt(Math.max(0, energy) / ROTOR_ENERGY);
    const phase = this.phase + this.phaseRate * dt;
    this.phase = phase - 360 * Math.round(phase / 360); // -180..180
  }
}
