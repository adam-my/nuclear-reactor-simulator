import { Pump, Valve } from "./fluid";
import { clamp } from "./util";

export const NOMINAL_STEAM = 400; // kg/s per steam generator
export const TOTAL_STEAM = 4 * NOMINAL_STEAM;
export const STEAM_TEMP = 553.15; // K at rated load
const FULL_MASS = 35000; // kg of water at 100% level
const TUBE_CONDUCTANCE = 29.45; // MW/K
const PRIMARY_CAPACITY = 50; // MJ/K, primary water in the loop
const SHELL_CAPACITY = 60; // MJ/K, secondary water and metal
const LATENT = 1.5; // MJ/kg to turn water into steam
const FEED_HEATING = 0.375; // MJ/kg to warm the feedwater up
/** Useful heat content of steam relative to feedwater. */
export const STEAM_ENERGY = LATENT + FEED_HEATING;

export const DUMP_TEMP = 557; // steam dump starts opening
export const RELIEF_TEMP = 562; // relief valves start lifting by themselves
const MANUAL_RELIEF = 0.1; // of rated steam flow, when opened by hand

/** Steam generator plus the reactor coolant loop that feeds it. */
export class SteamGenerator {
  pump: Pump;
  feedValve: Valve;
  steamValve: Valve;

  coldLeg = 565;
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

  /** How hard the steam pushes, relative to rated conditions. */
  get drive() {
    return this.level > 0.001 ? Math.pow(this.temp / STEAM_TEMP, 9) : 0;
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
      ? NOMINAL_STEAM * Math.max(0.8 * clamp((this.temp - RELIEF_TEMP) / 6), MANUAL_RELIEF * relief * this.drive)
      : 0;

    const boiled = this.steamFlow + this.reliefFlow;
    this.temp += ((this.heat - boiled * LATENT - feedIn * FEED_HEATING) / SHELL_CAPACITY) * dt;
    this.level = clamp(this.level + ((feedIn - boiled) / FULL_MASS) * dt);
  }
}
