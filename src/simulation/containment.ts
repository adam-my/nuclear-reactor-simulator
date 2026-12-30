import { Pump } from "./fluid";
import { liquidEnthalpy, saturationPressure, steamDensity, steamEnthalpy, steamTempFromDensity } from "./steam-tables";

export const CONTAINMENT_VOLUME = 80235; // m3 [PCSR 6.2]
export const CONTAINMENT_DESIGN = 5.5; // bar absolute [PCSR 6.2]
const START_TEMP = 303; // K
const AIR = 1; // bar at START_TEMP
/** Steam that is in the air from the start, bar. */
const HUMIDITY = saturationPressure(START_TEMP);
/** Heat passed to walls and equipment, and what they can store. Set so that the pressure peaks near the 4.5 bar of [PCSR 6.2]. */
const WALL_TRANSFER = 1.2; // MW/K
const WALL_CAPACITY = 2500; // MJ/K, the part of 100 000 t of concrete and steel that warms up within hours
/** Walls pass their heat on to the concrete behind them. */
const WALL_LOSS = 0.15; // MW/K

/** Heat that the spray carries to its coolers. Assumption: 30 MW at 150 °C. */
const SPRAY_COOLING = 0.25; // MW/K

/** The building around the primary circuit. What leaves through a break boils here, and the rest runs into the IRWST. */
export class Containment {
  /** Containment heat removal system: sprays cooled water under the dome. */
  chrs = new Pump(false, 3, 10);
  temp = START_TEMP;
  /** Steam from the break in the air, kg. */
  steam = 0;
  wallTemp = START_TEMP;

  get pressure() {
    return AIR * (this.temp / START_TEMP) + saturationPressure(this.temp) - HUMIDITY;
  }

  /**
   * @param water, steam mass flow out of the break, kg/s
   * @param enthalpy of that water, MJ/kg
   * @param powered whether the spray pumps have power
   * @returns water that runs into the IRWST, kg/s, and its enthalpy
   */
  step(dt: number, water: number, enthalpy: number, steam: number, powered: boolean) {
    this.chrs.step(dt, powered);
    const boiling = liquidEnthalpy(this.temp);
    const latent = steamEnthalpy(this.temp) - boiling;
    const flashed = Math.max(0, (water * (enthalpy - boiling)) / latent);
    const toWall = WALL_TRANSFER * Math.max(0, this.temp - this.wallTemp);
    const toSpray = SPRAY_COOLING * this.chrs.speed * Math.max(0, this.temp - START_TEMP);
    const condensed = Math.min((toWall + toSpray) / latent, this.steam / dt);
    this.wallTemp += (((condensed * latent * toWall) / Math.max(toWall + toSpray, 1e-9) - WALL_LOSS * (this.wallTemp - START_TEMP)) / WALL_CAPACITY) * dt;
    this.steam += (flashed + steam - condensed) * dt;
    this.temp = steamTempFromDensity(steamDensity(START_TEMP) + this.steam / CONTAINMENT_VOLUME);
    const runoff = water - flashed + condensed;
    return { flow: runoff, enthalpy: runoff > 0 ? ((water - flashed) * Math.min(enthalpy, boiling) + condensed * boiling) / runoff : boiling };
  }
}
