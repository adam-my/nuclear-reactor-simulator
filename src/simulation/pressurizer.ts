import {
  CORE_INLET, CORE_OUTLET, HEATER_POWER, HOT_SIDE_CAPACITY, MEAN_COOLANT, NO_LOAD_TEMP, PRESSURIZER_VOLUME, PRIMARY_DESIGN_PRESSURE,
  PRIMARY_PRESSURE, PRIMARY_VOLUME,
} from "./epr";
import {
  liquidDensityFromEnthalpy, liquidEnthalpy, primaryDensity, saturationPressure, saturationTemp, steamDensity,
  steamEnthalpy, steamTempFromDensity, STEAM_TABLE_MIN_TEMP,
} from "./steam-tables";
import { clamp } from "./util";

// Pressure control bands, bar. IAEA PCTRAN generic PWR (TCS-68, appendix A.1 and A.2).
const SPRAY_START = 0.6; // above the setpoint
const SPRAY_FULL = 5;
const HEATER_FULL = 1.1; // below the setpoint
const HEATER_MIN_LEVEL = 0.17; // heaters switch off before they run dry
const FULL_POWER_LEVEL = 0.565;

/**
 * Share of the loop water that is lost when the core starts to run dry and when it is dry.
 * PCTRAN: 90 of 180 m3 lie above the fuel, the core itself takes up 7 m2 x 3.67 m.
 */
const UNCOVERY_STARTS = 0.5;
const UNCOVERY_ENDS = 0.643;

// Assumptions, no published EPR value found.
const SPRAY_FLOW = 40; // kg/s, typical of a PWR with four loops
const SAFETY_OPENS = 174; // bar, so that the valves are fully open at the design pressure
const SAFETY_CAPACITY = 250; // kg/s of steam just below the design pressure. At that pressure they are never too small.
const CVCS_CAPACITY = 10; // kg/s the level controller can add or remove

const FLASH_TIME = 1; // s, how quickly overheated water boils off
/** Smallest steam bubble, m3. Below it the circuit counts as full of water. */
const MIN_BUBBLE = 0.5;
const DESIGN_BOILING = saturationTemp(PRIMARY_DESIGN_PRESSURE);
const DESIGN_DENSITY = steamDensity(DESIGN_BOILING);

/** Water in the loops, kg. Half of the volume is on the hot side of the steam generators, half on the cold side. */
export function loopMass(hot: number, cold: number) {
  return (PRIMARY_VOLUME / 2) * (primaryDensity(hot) + primaryDensity(cold));
}

/** Level that holds the same amount of primary water at no load as FULL_POWER_LEVEL does at full power. */
const NO_LOAD_LEVEL = FULL_POWER_LEVEL
  - (loopMass(NO_LOAD_TEMP, NO_LOAD_TEMP) - loopMass(CORE_OUTLET, CORE_INLET))
    / liquidDensityFromEnthalpy(liquidEnthalpy(saturationTemp(PRIMARY_PRESSURE))) / PRESSURIZER_VOLUME;

/** Level the controller aims for: water that swells as it heats up needs room. */
export function levelProgram(coolantTemp: number) {
  const load = clamp((coolantTemp - NO_LOAD_TEMP) / (MEAN_COOLANT - NO_LOAD_TEMP));
  return NO_LOAD_LEVEL + load * (FULL_POWER_LEVEL - NO_LOAD_LEVEL);
}

export type PressurizerInputs = {
  /** Mean temperature on the hot and cold side of the loops, K. */
  hot: number;
  cold: number;
  /** Fraction of nominal flow in the loops, which drives the spray. */
  flow: number;
  heaterPower: boolean;
  chargingPower: boolean;
};

/**
 * Pressurizer: a tank of boiling water with a steam bubble on top, connected to a hot leg.
 *
 * The loops are full, so when their water swells it is pushed in here and squeezes the bubble. The bubble is
 * treated as saturated steam: its density gives the pressure. The water has its own temperature, because water
 * from the hot leg arrives below the boiling point.
 */
export class Pressurizer {
  /** Primary pressure, bar. */
  pressure = PRIMARY_PRESSURE;
  /** All water and steam in the primary circuit, kg. */
  totalMass: number;
  /** Water and steam in the pressurizer, kg. */
  liquid: number;
  steam: number;
  /** Enthalpy of the water, MJ/kg. */
  private enthalpy = liquidEnthalpy(saturationTemp(PRIMARY_PRESSURE));

  heater = 0; // 0..1
  spray = 0; // 0..1
  /** Steam or water leaving through the safety valves, kg/s. */
  safetyFlow = 0;
  /** Net flow the chemical and volume control system adds, kg/s. */
  makeup = 0;

  constructor(hot: number, cold: number) {
    const level = levelProgram((hot + cold) / 2);
    this.liquid = level * PRESSURIZER_VOLUME * liquidDensityFromEnthalpy(this.enthalpy);
    this.steam = (1 - level) * PRESSURIZER_VOLUME * steamDensity(saturationTemp(PRIMARY_PRESSURE));
    this.totalMass = loopMass(hot, cold) + this.liquid + this.steam;
  }

  /** Water level, 0..1. */
  get level() {
    return this.liquid / liquidDensityFromEnthalpy(this.enthalpy) / PRESSURIZER_VOLUME;
  }

  /** Temperature at which the primary water boils, K. */
  get boilingTemp() {
    return saturationTemp(this.pressure);
  }

  /** Water missing from the loops once the pressurizer has run empty, kg. */
  private voidMass(hot: number, cold: number) {
    return Math.max(0, loopMass(hot, cold) + this.liquid + this.steam - this.totalMass);
  }

  /** Part of the core that has lost its water, 0..1. The core is the last place to run dry. */
  uncovered(hot: number, cold: number) {
    const missing = this.voidMass(hot, cold) / loopMass(hot, cold);
    return clamp((missing - UNCOVERY_STARTS) / (UNCOVERY_ENDS - UNCOVERY_STARTS));
  }

  /** @returns heat the loop water has spent on boiling, MJ */
  step(dt: number, { hot, cold, flow, heaterPower, chargingPower }: PressurizerInputs) {
    const boiling = this.boilingTemp;
    const water = liquidEnthalpy(boiling);
    const latent = steamEnthalpy(boiling) - water;
    const error = this.pressure - PRIMARY_PRESSURE;

    this.heater = heaterPower && this.level > HEATER_MIN_LEVEL ? clamp(-error / HEATER_FULL) : 0;
    this.spray = clamp((error - SPRAY_START) / (SPRAY_FULL - SPRAY_START)) * clamp(flow);
    // Full correction when the level is 5% off.
    this.makeup = chargingPower ? CVCS_CAPACITY * clamp((levelProgram((hot + cold) / 2) - this.level) / 0.05, -1, 1) : 0;

    // The spray condenses steam until its droplets are as hot as the steam.
    const spray = SPRAY_FLOW * this.spray;
    const available = (0.1 * this.steam) / dt; // no single process uses up the bubble within one step
    const condensed = Math.min((spray * (water - liquidEnthalpy(cold))) / latent, available);
    const flashed = Math.max(0, (this.liquid * (this.enthalpy - water)) / latent / FLASH_TIME);
    const opening = clamp((this.pressure - SAFETY_OPENS) / (PRIMARY_DESIGN_PRESSURE - SAFETY_OPENS));
    this.safetyFlow = Math.min(SAFETY_CAPACITY * opening, available);

    this.steam += (flashed - condensed - this.safetyFlow) * dt;
    this.totalMass += (this.makeup - this.safetyFlow) * dt;

    // Whatever does not fit into the loops ends up here.
    const loops = loopMass(hot, cold);
    const liquid = Math.max(0, this.totalMass - loops - this.steam);
    const surge = liquid - this.liquid - (spray + condensed - flashed) * dt;
    const energy = this.liquid * this.enthalpy
      + ((spray + condensed) * water - flashed * (water + latent) + HEATER_POWER * this.heater) * dt
      + surge * (surge > 0 ? liquidEnthalpy(hot) : this.enthalpy);
    this.enthalpy = liquid > 1 ? energy / liquid : water;
    this.liquid = liquid;

    return this.settle(dt, hot, cold);
  }

  /** Works out the pressure from the space that is left for the steam. */
  private settle(dt: number, hot: number, cold: number) {
    const space = PRESSURIZER_VOLUME * (1 - this.level) + this.voidMass(hot, cold) / primaryDensity(cold);
    const bubble = Math.max(space, MIN_BUBBLE);
    const latent = (temp: number) => steamEnthalpy(temp) - liquidEnthalpy(temp);
    // Steam that has to boil off to fill the bubble at `temp`. The water it came from leaves room for more.
    const needed = (temp: number) => {
      const density = steamDensity(temp);
      return (bubble * density - this.steam) / (1 - density / primaryDensity(cold));
    };
    // Heat left over if the hot water cools down to `temp` by boiling, MJ.
    const surplus = (temp: number) => (hot - temp) * HOT_SIDE_CAPACITY - needed(temp) * latent(temp);

    const squeezed = space < MIN_BUBBLE || this.steam / bubble > DESIGN_DENSITY;
    if (squeezed || (hot > DESIGN_BOILING && surplus(DESIGN_BOILING) >= 0)) {
      // At the design pressure the safety valves let out whatever does not fit: water if the pressurizer
      // is full, and the steam made by loop water that is above its boiling point.
      this.pressure = PRIMARY_DESIGN_PRESSURE;
      const heat = Math.max(0, hot - DESIGN_BOILING) * HOT_SIDE_CAPACITY;
      const water = (bubble - space) * liquidDensityFromEnthalpy(this.enthalpy);
      const steam = this.steam + heat / latent(DESIGN_BOILING);
      const kept = bubble * DESIGN_DENSITY;
      const refill = water > 0 ? Math.max(0, kept - steam) : 0; // a little water boils to keep the bubble alive
      const lost = water + Math.max(0, steam - kept);
      this.steam = Math.min(steam + refill, kept);
      this.liquid -= water + refill;
      this.totalMass -= lost;
      this.safetyFlow += lost / dt;
      return heat;
    }

    const temp = steamTempFromDensity(Math.max(this.steam / bubble, steamDensity(STEAM_TABLE_MIN_TEMP)));
    if (temp >= hot) {
      this.pressure = saturationPressure(temp);
      return 0;
    }
    // The loop water is hotter than the bubble. It boils, which cools the water and raises the pressure,
    // until both are at the same boiling point. Found by bisection.
    let [low, high] = [temp, Math.min(hot, DESIGN_BOILING)];
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (surplus(middle) > 0) low = middle;
      else high = middle;
    }
    const boiled = needed(low);
    this.steam += boiled;
    this.pressure = saturationPressure(low);
    return boiled * latent(low);
  }
}
