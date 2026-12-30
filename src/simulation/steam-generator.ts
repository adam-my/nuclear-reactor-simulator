import {
  COLD_SIDE_CAPACITY, CORE_INLET, FEED_HEATING, LATENT, LOOPS, NO_LOAD_TEMP, RATED_STEAM, STEAM_PRESSURE, STEAM_TEMP,
  TUBE_CONDUCTANCE,
} from "./epr";
import { Pump, Valve } from "./fluid";
import { saturationPressure, saturationTemp, STEAM_TABLE_MAX_TEMP } from "./steam-tables";
import { clamp } from "./util";

export const TOTAL_STEAM = RATED_STEAM; // kg/s
export const NOMINAL_STEAM = TOTAL_STEAM / LOOPS; // kg/s per steam generator
/**
 * Water at 100% level, kg. Assumption: 80 t at the normal level, which takes longer than the
 * 30 minutes to boil dry without any feedwater that the EPR is designed for.
 */
const FULL_MASS = 160000;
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
export const RELIEF_TEMP = saturationTemp(95); // relief valves start lifting by themselves
const RELIEF_FULL_TEMP = saturationTemp(100);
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
   */
  step(dt: number, hotLeg: number, loopFlow: number, steamOut: number, feedIn: number, relief: number) {
    // Tubes above the water line transfer practically nothing.
    const wetted = clamp(this.level / 0.35);
    // Heat exchanger effectiveness: slow water leaves at almost steam temperature, never below.
    const effectiveness = 1 - Math.exp((-TUBE_CONDUCTANCE * wetted) / loopFlow);
    this.heat = loopFlow * effectiveness * (hotLeg - this.temp);
    this.coldLeg += ((loopFlow * (hotLeg - this.coldLeg) - this.heat) / PRIMARY_CAPACITY) * dt;

    this.steamFlow = steamOut;
    this.feedFlow = feedIn;
    this.reliefFlow = this.level > 0.001
      ? NOMINAL_STEAM * Math.max(0.8 * clamp((this.temp - RELIEF_TEMP) / (RELIEF_FULL_TEMP - RELIEF_TEMP)), MANUAL_RELIEF * relief * this.drive)
      : 0;

    const boiled = this.steamFlow + this.reliefFlow;
    this.temp += ((this.heat - boiled * LATENT - feedIn * FEED_HEATING) / SHELL_CAPACITY) * dt;
    this.level = clamp(this.level + ((feedIn - boiled) / FULL_MASS) * dt);
  }
}
