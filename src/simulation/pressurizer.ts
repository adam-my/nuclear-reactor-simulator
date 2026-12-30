import {
  CORE_INLET, CORE_OUTLET, HEATER_POWER, MEAN_COOLANT, NO_LOAD_TEMP, PRESSURIZER_VOLUME, PRIMARY_DESIGN_PRESSURE,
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
 * Primary water left when the top of the core runs dry, and when all of it is dry, kg. [PCSR 14.5] gives the lowest mass
 * and level for ten break sizes: the core stays covered with 65 t and does not with 59 t, and the level reaches the bottom
 * of the fuel at 28 t. The bubbles in boiling water keep the top wet a little longer than the collapsed level suggests.
 */
export const CORE_COVERED = 62_000;
const CORE_DRY = 28_000;

// Assumptions, no published EPR value found.
const SPRAY_FLOW = 40; // kg/s, typical of a PWR with four loops
const AUXILIARY_SPRAY = 0.15; // of SPRAY_FLOW, from the charging pumps
const SAFETY_OPENS = 174; // bar, so that the valves are fully open at the design pressure
const SAFETY_CAPACITY = 250; // kg/s of steam just below the design pressure. At that pressure they are never too small.
const CVCS_CAPACITY = 10; // kg/s the level controller can add or remove, equal to the letdown flow [PCSR 14.1]
const CHARGING_CAPACITY = 24; // kg/s that both charging pumps add once the letdown line is shut. 20 to 27 [PCSR 14.1]
export const LETDOWN_ISOLATION = 0.12; // level [PCSR 14.1]
const BLEED_CAPACITY = 250; // kg/s of steam at the design pressure, three valves of 300 t/h [PCSR 14.1]
const BLEED_WATER = 375; // kg/s of water at the design pressure, 450 t/h each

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
  /** Pressure that heaters and spray aim for, bar. */
  target: number;
  /** Fraction of nominal flow in the loops, which drives the spray. */
  flow: number;
  heaterPower: boolean;
  chargingPower: boolean;
  /** Letdown and charging lines shut by the protection system. */
  letdownIsolated: boolean;
  chargingIsolated: boolean;
  /** Water that enters the loops (safety injection) minus the water that leaves (break, tube leak), kg/s. */
  inflow: number;
  /** Steam that leaves through a break, kg/s. */
  steamOut: number;
  /** Heat that the steam generators take out of steam in the loops, MW. */
  condensing: number;
  /** How far the operator holds the safety valves open, 0..1. */
  bleed: number;
  /** Heat stored by the water on the hot side, MJ/K. */
  hotCapacity: number;
  /** Pressure outside a break: the circuit cannot fall below it. */
  outside: number;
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
  breakSteam = 0;
  /** Part of it that is water. */
  safetyWater = 0;
  /** Water that boiled in the loops minus steam that condensed there, kg/s. */
  boiled = 0;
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

  /** Water in the whole circuit, kg. */
  get water() {
    return this.totalMass - this.steam;
  }

  /** Share of the loops that has lost its water, 0..1. */
  voids(hot: number, cold: number) {
    return clamp(this.voidMass(hot, cold) / loopMass(hot, cold));
  }

  /** Water missing from the loops once the pressurizer has run empty, kg. */
  private voidMass(hot: number, cold: number) {
    if (this.liquid > 1) return 0; // the loops stay full as long as there is water above them
    return Math.max(0, loopMass(hot, cold) + this.liquid + this.steam - this.totalMass);
  }

  /** Part of the core that has lost its water, 0..1. The core is the last place to run dry. */
  get uncovered() {
    return clamp((CORE_COVERED - this.water) / (CORE_COVERED - CORE_DRY));
  }

  /** @returns heat the loop water has spent on boiling, MJ */
  step(dt: number, inputs: PressurizerInputs) {
    const { hot, cold, flow, heaterPower, chargingPower, letdownIsolated, chargingIsolated } = inputs;
    const boiling = this.boilingTemp;
    const water = liquidEnthalpy(boiling);
    const latent = steamEnthalpy(boiling) - water;
    const error = this.pressure - inputs.target;

    this.heater = heaterPower && this.level > HEATER_MIN_LEVEL ? clamp(-error / HEATER_FULL) : 0;
    // Without coolant pumps the charging pumps can still spray a little.
    const driven = clamp(Math.max(flow, chargingPower ? AUXILIARY_SPRAY : 0));
    this.spray = clamp((error - SPRAY_START) / (SPRAY_FULL - SPRAY_START)) * driven;
    // Full correction when the level is 5% off.
    const wanted = clamp((levelProgram((hot + cold) / 2) - this.level) / 0.05, -1, 1);
    const charging = chargingIsolated ? 0 : letdownIsolated ? CHARGING_CAPACITY : CVCS_CAPACITY;
    this.makeup = chargingPower ? wanted * (wanted > 0 ? charging : letdownIsolated ? 0 : CVCS_CAPACITY) : 0;

    // The spray condenses steam until its droplets are as hot as the steam.
    const spray = SPRAY_FLOW * this.spray;
    const available = (0.1 * this.steam) / dt; // no single process uses up the bubble within one step
    const condensed = Math.min((spray * (water - liquidEnthalpy(cold))) / latent, available);
    const flashed = Math.max(0, (this.liquid * (this.enthalpy - water)) / latent / FLASH_TIME);
    const opening = clamp((this.pressure - SAFETY_OPENS) / (PRIMARY_DESIGN_PRESSURE - SAFETY_OPENS));
    const head = Math.max(0, this.pressure - inputs.outside) / PRIMARY_DESIGN_PRESSURE;
    // A full pressurizer lets out water.
    const full = clamp((this.level - 0.95) / 0.05);
    const relieved = SAFETY_CAPACITY * opening + (1 - full) * BLEED_CAPACITY * inputs.bleed * head;
    this.safetyWater = full * BLEED_WATER * inputs.bleed * Math.sqrt(head);
    const reflux = Math.min(inputs.condensing / latent, available);
    const demand = relieved + inputs.steamOut;
    const share = demand > available ? available / demand : 1;
    this.safetyFlow = relieved * share + this.safetyWater;
    /** Steam that really left through the break. */
    this.breakSteam = inputs.steamOut * share;

    this.steam += (flashed - condensed - reflux - demand * share) * dt;
    this.totalMass += (this.makeup + inputs.inflow - this.breakSteam - this.safetyFlow) * dt;
    this.boiled = -reflux;

    // Whatever does not fit into the loops ends up here.
    const loops = loopMass(hot, cold);
    const liquid = Math.max(0, this.totalMass - loops - this.steam);
    const surge = liquid - this.liquid - (spray + condensed - flashed) * dt;
    const energy = this.liquid * this.enthalpy
      + ((spray + condensed) * water - flashed * (water + latent) + HEATER_POWER * this.heater) * dt
      + surge * (surge > 0 ? liquidEnthalpy(hot) : this.enthalpy);
    this.enthalpy = liquid > 1 ? energy / liquid : water;
    this.liquid = liquid;

    return this.settle(dt, inputs);
  }

  /** Works out the pressure from the space that is left for the steam. */
  private settle(dt: number, { hot, cold, hotCapacity, outside }: PressurizerInputs) {
    const space = PRESSURIZER_VOLUME * (1 - this.level) + this.voidMass(hot, cold) / primaryDensity(cold);
    const bubble = Math.max(space, MIN_BUBBLE);
    const latent = (temp: number) => steamEnthalpy(temp) - liquidEnthalpy(temp);
    // Steam that has to boil off to fill the bubble at `temp`. The water it came from leaves room for more.
    const needed = (temp: number) => {
      const density = steamDensity(temp);
      return (bubble * density - this.steam) / (1 - density / primaryDensity(cold));
    };
    // Heat left over if the hot water cools down to `temp` by boiling, MJ.
    const surplus = (temp: number) => (hot - temp) * hotCapacity - needed(temp) * latent(temp);

    const squeezed = space < MIN_BUBBLE || this.steam / bubble > DESIGN_DENSITY;
    if (squeezed || (hot > DESIGN_BOILING && surplus(DESIGN_BOILING) >= 0)) {
      // At the design pressure the safety valves let out whatever does not fit: water if the pressurizer
      // is full, and the steam made by loop water that is above its boiling point.
      this.pressure = PRIMARY_DESIGN_PRESSURE;
      const heat = Math.max(0, hot - DESIGN_BOILING) * hotCapacity;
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
    // Steam that shares the loops with colder water condenses on it. In a pressurizer it lies on boiling water.
    const mixed = this.voidMass(hot, cold) > 0;
    if (temp >= hot && !mixed) {
      this.pressure = Math.max(outside, saturationPressure(temp));
      return 0;
    }
    // The loop water is hotter than the bubble. It boils, which cools the water and raises the pressure,
    // until both are at the same boiling point. Found by bisection.
    let [low, high] = [Math.min(temp, hot), Math.min(Math.max(temp, hot), DESIGN_BOILING)];
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (surplus(middle) > 0) low = middle;
      else high = middle;
    }
    const boiled = Math.max(needed(low), -0.1 * this.steam);
    this.steam += boiled;
    this.boiled += boiled / dt;
    this.pressure = Math.max(outside, saturationPressure(low));
    return boiled * latent(low);
  }
}
