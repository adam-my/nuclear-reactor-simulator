import { liquidDensityFromEnthalpy, liquidEnthalpy, saturationPressure, saturationTemp, steamDensity } from "./steam-tables";
import { clamp } from "./util";

const BAR = 1e5; // Pa
const CM2 = 1e-4; // m2

export type Leak = {
  /** cm2 */
  area: number;
  /** Side of the loops that the hole is in. */
  leg: "cold" | "hot";
};

/**
 * Pressure in the throat of the hole relative to the boiling pressure of the water: it starts to boil just below its
 * boiling point and the steam chokes the flow. Agrees with the first 1500 s of the 20 cm2 break in [PCSR 14.4].
 */
const THROAT = 0.9;
/** Choked flow of saturated steam: G = 0.635 sqrt(p rho), from the critical pressure ratio of 0.58. */
const STEAM_CHOKING = 0.635;

/** Mass flow of water through 1 cm2, kg/s. @param pressure bar @param temp K @param outside bar */
export function waterFlux(pressure: number, temp: number, outside: number) {
  const water = Math.min(temp, saturationTemp(pressure));
  const throat = Math.max(outside, THROAT * saturationPressure(water));
  return CM2 * Math.sqrt(2 * liquidDensityFromEnthalpy(liquidEnthalpy(water)) * BAR * Math.max(0, pressure - throat));
}

/** Mass flow of saturated steam through 1 cm2, kg/s. */
export function steamFlux(pressure: number, outside: number) {
  if (pressure <= outside) return 0;
  // Below twice the outside pressure the flow is no longer choked and fades out.
  const choking = Math.sqrt(clamp(2 * (1 - outside / pressure)));
  return CM2 * STEAM_CHOKING * choking * Math.sqrt(pressure * BAR * steamDensity(saturationTemp(pressure)));
}

/** Flow of a mixture. @param quality share of steam in the mass that leaves, 0..1 */
export function mixtureFlux(pressure: number, temp: number, outside: number, quality: number) {
  const steam = steamFlux(pressure, outside);
  const water = waterFlux(pressure, temp, outside);
  if (steam === 0 || water === 0) return 0;
  return 1 / Math.sqrt((1 - quality) / water ** 2 + quality / steam ** 2);
}

/**
 * Flow through a broken steam generator tube, kg/s per square root of bar. Gives the 28 kg/s that [PCSR 14.4] states for
 * one tube, broken all the way through, at full power.
 */
const TUBE_FLOW = 28 / Math.sqrt(155 - 77.2);

/** @returns kg/s from the primary into the steam generator, negative if its pressure is higher */
export function tubeLeak(tubes: number, primary: number, secondary: number) {
  const difference = primary - secondary;
  // Straight line close to zero, where the square root is too steep for the time step.
  return tubes * TUBE_FLOW * difference / Math.sqrt(Math.max(Math.abs(difference), 0.5));
}
