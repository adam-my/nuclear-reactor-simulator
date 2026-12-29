import { Pump } from "./fluid";
import { clamp } from "./util";

export const VACUUM_LOST_TEMP = 333; // K
const DESIGN_TEMP = 308;
// Assumptions, sized to hold DESIGN_TEMP while the EPR rejects its 2750 MW of waste heat.
const CONDENSER_CAPACITY = 570; // MJ/K
const BASIN_CAPACITY = 2150; // MJ/K
const PUMP_FLOW = 143; // MW/K carried by each circulating pump
const TOWER_CONDUCTANCE = 281; // MW/K

export class CoolingCircuit {
  pumps = [new Pump(true, 5), new Pump(true, 5)];
  condenserTemp = 308;
  basinTemp = 298;
  ambient = 288;
  heatOut = 0; // MW

  get flow() {
    return (this.pumps[0].speed + this.pumps[1].speed) / 2;
  }

  /** Turbine efficiency factor: a warm condenser spoils the vacuum. */
  get vacuum() {
    return clamp(1 - 0.008 * (this.condenserTemp - DESIGN_TEMP), 0.5, 1.05);
  }

  get available() {
    return this.condenserTemp < VACUUM_LOST_TEMP;
  }

  step(dt: number, heatIn: number) {
    const carried = 2 * PUMP_FLOW * this.flow * (this.condenserTemp - this.basinTemp);
    this.heatOut = TOWER_CONDUCTANCE * (this.basinTemp - this.ambient);
    this.condenserTemp += ((heatIn - carried) / CONDENSER_CAPACITY) * dt;
    this.basinTemp += ((carried - this.heatOut) / BASIN_CAPACITY) * dt;
  }
}
