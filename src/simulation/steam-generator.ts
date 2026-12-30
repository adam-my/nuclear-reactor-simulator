import {
  COLD_SIDE_CAPACITY, CORE_INLET, FEED_HEATING, LATENT, LOOPS, NO_LOAD_TEMP, RATED_STEAM, STEAM_PRESSURE, STEAM_TEMP,
  TUBE_CONDUCTANCE,
} from "./epr";
import { Pump, Valve } from "./fluid";
import { liquidEnthalpy, saturationPressure, saturationTemp, STEAM_TABLE_MAX_TEMP } from "./steam-tables";
import { clamp } from "./util";

export const TOTAL_STEAM = RATED_STEAM; // kg/s
export const NOMINAL_STEAM = TOTAL_STEAM / LOOPS; // kg/s per steam generator
/**
 * Water at 100% level, kg. Assumption: 80 t at the normal level, which takes longer than the
 * 30 minutes to boil dry without any feedwater that the EPR is designed for.
 */
const FULL_MASS = 160000;
const FULL_VOLUME = 220; // m3 of water at full level, 730 kg/m3
const PRIMARY_CAPACITY = COLD_SIDE_CAPACITY / LOOPS; // MJ/K, primary water in the loop
/** Below this level the alarm sounds. */
export const LOW_LEVEL = 0.4;
/** Reactor trip. Leaves enough water for more than 30 minutes of decay heat, see FULL_MASS. */
export const TRIP_LEVEL = 0.3;
const SHELL_CAPACITY = 440; // MJ/K, 80 t of water at 5.5 kJ/(kg K)
/** Useful heat content of steam relative to feedwater. */
export const STEAM_ENERGY = LATENT + FEED_HEATING;

export const DUMP_TEMP = NO_LOAD_TEMP;
export const DUMP_PRESSURE = saturationPressure(DUMP_TEMP); // bar, the bypass starts opening
// Assumption: the relief valves work between the no-load pressure of 87 bar and the design pressure of 100 bar.
export const RELIEF_PRESSURE = 95; // bar, relief valves start lifting by themselves
export const RELIEF_TEMP = saturationTemp(RELIEF_PRESSURE);
/** Setpoint after isolation, bar, above the pressure that the MHSI pumps can reach. A second valve opens at 105 [PCSR 14.1]. */
export const RELIEF_ISOLATED = 100;
const RELIEF_RANGE = 5; // bar between lifting and fully open
/** Heat transfer to condensing steam in the tubes. Gives the 2 bar between primary and secondary in [PCSR 14.4, small break]. */
const REFLUX = 0.1; // of TUBE_CONDUCTANCE
/**
 * When the primary is colder than an isolated steam generator, the water around the tubes cools down, but hot water stays
 * on top and keeps the steam pressure up. Share of the heat transfer that is left. Assumption.
 */
const STRATIFIED = 0.0005;
const STEAM_DOME = 40; // m3 above the highest water level. Assumption.
/** Primary voids at which water no longer circulates over the top of the tubes, and at which steam has taken over. Assumptions. */
const TUBES_DRAINED = 0.3;
const STEAM_ARRIVES = 0.1;
const MANUAL_RELIEF = 0.1; // of rated steam flow, when opened by hand

/** Steam generator plus the reactor coolant loop that feeds it. */
export class SteamGenerator {
  pump: Pump;
  feedValve: Valve;
  steamValve: Valve;

  coldLeg = CORE_INLET;
  temp = STEAM_TEMP;
  /** Water level, 0..1. Normal is 0.5. */
  level = 0.5;

  /** Heat taken from the primary loop, MW. */
  heat = 0;
  steamFlow = 0; // kg/s
  feedFlow = 0; // kg/s
  reliefFlow = 0; // kg/s
  /** Pressure at which the relief valve lifts, bar. The partial cooldown lowers it. */
  reliefSetpoint = RELIEF_PRESSURE;
  /** Shut off by the operator because of a tube leak. */
  isolated = false;
  /** Broken tubes. */
  tubes = 0;
  /** Water arriving from the primary circuit, kg/s, negative when it flows back. */
  leak = 0;
  /** Primary water in the steam generator, kg. It makes the steam radioactive. */
  contamination = 0;
  /** Contaminated steam and water released to the outside, kg. */
  released = 0;
  /** Heat taken out of steam in the tubes, MW. Part of `heat`. */
  condensing = 0;
  /** Primary flow relative to nominal. */
  flow = 1;

  constructor(running: boolean) {
    this.pump = new Pump(running, 12, 4);
    this.feedValve = new Valve(true);
    this.steamValve = new Valve(true);
  }

  /** Steam pressure, bar. */
  get pressure() {
    return saturationPressure(Math.min(this.temp, STEAM_TABLE_MAX_TEMP));
  }

  /** How hard the steam pushes, relative to rated conditions. */
  get drive() {
    return this.level > 0.001 ? this.pressure / STEAM_PRESSURE : 0;
  }

  /** Water the automatic level controller is asking for, kg/s. */
  get feedDemand() {
    const wanted = this.steamFlow + this.reliefFlow + 4 * NOMINAL_STEAM * (0.5 - this.level);
    return this.feedValve.position * clamp(wanted, 0, 1.3 * NOMINAL_STEAM);
  }

  /**
   * @param loopFlow primary flow as heat capacity rate, MW/K
   * @param steamOut steam drawn by turbine and dump, kg/s
   * @param relief how far the operator holds the relief valve open, 0..1
   * @param voids share of the loops filled with steam, at its boiling temperature hotLeg
   * @param capacity heat stored by the primary water of the cold side relative to a full loop at power
   * @param leakEnthalpy of the water from the primary, MJ/kg
   */
  step(
    dt: number, hotLeg: number, loopFlow: number, steamOut: number, feedIn: number, relief: number,
    voids: number, capacity: number, leakEnthalpy: number,
  ) {
    // Tubes above the water line transfer practically nothing.
    const wetted = clamp(this.level / 0.35);
    // Heat exchanger effectiveness: slow water leaves at almost steam temperature, never below.
    const effectiveness = 1 - Math.exp((-TUBE_CONDUCTANCE * wetted) / loopFlow);
    const fromWater = loopFlow * effectiveness * (hotLeg - this.temp) * clamp(1 - voids / TUBES_DRAINED)
      * (this.isolated && hotLeg < this.temp ? STRATIFIED : 1);
    this.condensing = REFLUX * TUBE_CONDUCTANCE * wetted * clamp(voids / STEAM_ARRIVES) * Math.max(0, hotLeg - this.temp);
    this.heat = fromWater + this.condensing;
    this.coldLeg += ((loopFlow * (hotLeg - this.coldLeg) - fromWater) / (PRIMARY_CAPACITY * capacity)) * dt;

    this.steamFlow = steamOut;
    this.feedFlow = feedIn;
    this.reliefFlow = this.level > 0.001
      ? NOMINAL_STEAM * Math.max(
        0.8 * clamp((this.pressure - this.reliefSetpoint) / RELIEF_RANGE) * Math.min(1, this.pressure / RELIEF_PRESSURE),
        this.isolated ? 0 : MANUAL_RELIEF * relief * this.drive,
      )
      : 0;

    this.reliefFlow *= Math.sqrt(clamp(2 * (1 - 1 / this.pressure))); // nothing comes out below 1 bar

    const boiled = this.steamFlow + this.reliefFlow;
    // In an isolated steam generator colder water stays at the bottom.
    const mixes = this.leak > 0 && !(this.isolated && hotLeg < this.temp);
    const leakHeat = mixes ? this.leak * (leakEnthalpy - liquidEnthalpy(Math.min(this.temp, STEAM_TABLE_MAX_TEMP))) : 0;
    this.temp += ((this.heat + leakHeat - boiled * LATENT - feedIn * FEED_HEATING) / SHELL_CAPACITY) * dt;
    // Shut in, the steam is squeezed by the water that leaks in, until the pressures on both sides of the tubes are equal.
    if (this.isolated && boiled === 0 && this.leak > 0 && this.temp < STEAM_TABLE_MAX_TEMP - 1) {
      const density = FULL_MASS / FULL_VOLUME;
      const steamVolume = STEAM_DOME + (1 - this.level) * FULL_VOLUME;
      const slope = saturationPressure(this.temp + 1) - this.pressure; // bar/K
      this.temp += ((this.pressure * this.leak) / density / steamVolume / slope) * dt;
    }
    const level = this.level + ((feedIn + this.leak - boiled) / FULL_MASS) * dt;
    this.level = clamp(level);
    // A steam generator that is full to the top pushes water out through the relief valve.
    const spilled = Math.max(0, level - 1) * FULL_MASS;
    this.contamination = Math.max(0, this.contamination + this.leak * dt);
    if (this.contamination > 0) this.released += this.reliefFlow * dt + spilled;
  }
}
