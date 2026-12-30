/**
 * Design data of the EPR, the plant this simulator is modelled on.
 * docs/epr-reference.md lists the sources, the checks and what had to be assumed.
 *
 * [ARIS]  IAEA ARIS, Status Report - EPR (France)
 * [T1391] IAEA-TECDOC-1391 (2004), section 4.6
 */
import { liquidEnthalpy, primaryDensity, saturationTemp, steamEnthalpy } from "./steam-tables";
import { clamp } from "./util";

const CELSIUS = 273.15;

// Power
export const RATED_THERMAL = 4590; // MW [ARIS]
export const RATED_ELECTRIC = 1770; // MW gross [ARIS]
/** Used by the plant itself: gross minus the 1650 MW net output [ARIS]. */
export const HOUSE_LOAD = 120; // MW

// Primary circuit
export const CORE_INLET = 295.2 + CELSIUS; // K [ARIS]
export const CORE_OUTLET = 330 + CELSIUS; // K [ARIS]
export const MEAN_COOLANT = (CORE_INLET + CORE_OUTLET) / 2;
export const PRIMARY_PRESSURE = 155; // bar [ARIS]
export const PRIMARY_DESIGN_PRESSURE = 176; // bar [T1391]
export const PRIMARY_VOLUME = 380; // m3 without the pressurizer [T1391]
export const PRESSURIZER_VOLUME = 75; // m3 [ARIS]
export const HEATER_POWER = 2.592; // MW, all pressurizer heaters [T1391]
export const LOOPS = 4;

// Secondary circuit
export const STEAM_PRESSURE = 77.2; // bar at rated load [ARIS]
export const STEAM_TEMP = saturationTemp(STEAM_PRESSURE);
export const FEEDWATER_TEMP = 230 + CELSIUS; // K [ARIS]
export const BYPASS_CAPACITY = 0.5; // of rated steam flow [T1391]

// Control rods: 75 steps of 10 mm per minute over an active height of 4.2 m [T1391]
export const ROD_SPEED = (75 * 0.01) / 4.2 / 60; // fraction of travel per second

// Turbine generator
export const TURBINE_RPM = 1500; // [T1391]
export const GENERATOR_POLE_PAIRS = 2; // four poles [ARIS]
export const GENERATOR_RATING = 1950; // MVA [T1391]

/** Heat needed to turn feedwater into steam, MJ/kg: first warm it up, then boil it. */
export const FEED_HEATING = liquidEnthalpy(STEAM_TEMP) - liquidEnthalpy(FEEDWATER_TEMP);
export const LATENT = steamEnthalpy(STEAM_TEMP) - liquidEnthalpy(STEAM_TEMP);
/** Steam flow that carries the rated power, kg/s. [ARIS] states 2604 kg/s. */
export const RATED_STEAM = RATED_THERMAL / (FEED_HEATING + LATENT);

/** Heat capacity rate of the primary flow, MW/K: rated power over the core temperature rise. */
export const PRIMARY_FLOW = RATED_THERMAL / (CORE_OUTLET - CORE_INLET);

/** Heat stored by all the water in the loops, MJ/K. */
export const PRIMARY_HEAT_CAPACITY = PRIMARY_VOLUME * primaryDensity(MEAN_COOLANT)
  * ((liquidEnthalpy(CORE_OUTLET) - liquidEnthalpy(CORE_INLET)) / (CORE_OUTLET - CORE_INLET));
/** Half of the loop water sits on the hot side of the steam generators, half on the cold side. */
export const HOT_SIDE_CAPACITY = PRIMARY_HEAT_CAPACITY / 2;
export const COLD_SIDE_CAPACITY = PRIMARY_HEAT_CAPACITY / 2;

/**
 * Heat capacity of water relative to its value at power. Cold water stores less: 4.3 kJ/(kg K) at 400 K, 5.7 around the
 * operating temperature. Straight line between 400 K and 560 K, unchanged above, where the plant normally works.
 */
export const waterCapacity = (temp: number) => 1 - 0.24 * clamp((560 - temp) / 160);

/** How close the primary water gets to the steam temperature in a steam generator, 0..1. */
const EFFECTIVENESS = (CORE_OUTLET - CORE_INLET) / (CORE_OUTLET - STEAM_TEMP);
/** Heat transfer of the tubes of one steam generator that gives the rated steam pressure, MW/K. */
export const TUBE_CONDUCTANCE = -(PRIMARY_FLOW / LOOPS) * Math.log(1 - EFFECTIVENESS);

/**
 * Steam temperature with no load. The EPR keeps the mean coolant temperature constant from
 * 100% down to 60% power, and the steam pressure constant below that [T1391], so the no-load
 * value is the one that the heat balance gives at 60%.
 */
const CONSTANT_PRESSURE_BELOW = 0.6;
export const NO_LOAD_TEMP = MEAN_COOLANT
  - CONSTANT_PRESSURE_BELOW * (CORE_OUTLET - CORE_INLET) * (1 / EFFECTIVENESS - 0.5);
