import { Pump } from "./fluid";
import { clamp, sum } from "./util";

/** Trains of the safety injection system, one per cold leg [PCSR 6.3]. */
export const TRAINS = 4;
const HOURLY = 1 / 3.6; // t/h to kg/s

/** Smallest guaranteed flow of one pump: pressure in the cold leg, bar, against t/h. Read off the figures in [PCSR 14.1]. */
const MHSI_CURVE = [[0, 200], [31, 150], [57, 100], [75, 50], [85, 0]];
const LHSI_CURVE = [[1, 450], [4.3, 400], [10, 300], [14.6, 200], [17.7, 100], [20, 0]];
export const MHSI_SHUTOFF = 85; // bar, no flow above it
export const LHSI_SHUTOFF = 20; // bar

/** Water in the tank inside the containment: 1850 to 1940 m3, 10 to 50 °C, 2450 to 2750 ppm of boron [PCSR 14.1]. */
export const IRWST_MASS = 1_900_000; // kg
const IRWST_TEMP = 303; // K
export const IRWST_BORON = 2600; // ppm

/** Accumulators: 47 m3 each, 30 to 35 m3 of it water, under 45 to 50 bar of nitrogen [PCSR 14.1]. */
const ACCUMULATOR_VOLUME = 47; // m3
export const ACCUMULATOR_WATER = 32_500; // kg
export const ACCUMULATOR_PRESSURE = 47; // bar
/** Pressure loss of the injection line, 1/m4: dp = K rho Q^2 / 2. 1700 to 2500 [PCSR 14.1]. */
const LINE_LOSS = 2000;
const WATER = 996; // kg/m3 at IRWST_TEMP

/** Extra borating system: boron equal to 11200 ppm of natural boron, against any pressure [PCSR 14.1]. */
export const EBS_FLOW = 2.8; // kg/s per train
export const EBS_BORON = 11200; // ppm

/** Heat exchangers behind the LHSI pumps. Assumption: one train removes 25 MW from water at 100 °C. */
const COOLER = 0.4; // MW/K per train
const COOLING_WATER = 303; // K
const WATER_CAPACITY = 4.2e-3; // MJ/(kg K)
/** The LHSI pumps may take water out of the hot legs below these limits [PCSR 14.1]. */
export const RHR_PRESSURE = 30; // bar
export const RHR_TEMP = 453; // K

function pumpFlow(curve: number[][], pressure: number) {
  const next = curve.findIndex(([p]) => p >= pressure);
  if (next < 0) return 0;
  if (next === 0) return curve[0][1] * HOURLY;
  const [p0, q0] = curve[next - 1];
  const [p1, q1] = curve[next];
  return (q0 + ((q1 - q0) * (pressure - p0)) / (p1 - p0)) * HOURLY;
}

export class Accumulator {
  water = ACCUMULATOR_WATER; // kg
  flow = 0; // kg/s
  open = true;

  /** The nitrogen expands without gaining heat from outside for long: p V^1.2 stays the same. */
  get pressure() {
    const gas = (water: number) => ACCUMULATOR_VOLUME - water / WATER;
    return ACCUMULATOR_PRESSURE * (gas(ACCUMULATOR_WATER) / gas(this.water)) ** 1.2;
  }

  step(dt: number, pressure: number) {
    const push = this.open && this.water > 0 ? this.pressure - pressure : 0;
    this.flow = push > 0 ? Math.min(WATER * Math.sqrt((2 * push * 1e5) / (WATER * LINE_LOSS)), this.water / dt) : 0;
    this.water -= this.flow * dt;
  }
}

/** Everything that puts water back into the primary circuit after an accident. */
export class Safeguards {
  mhsi = Array.from({ length: TRAINS }, () => new Pump(false, 3, 3));
  lhsi = Array.from({ length: TRAINS }, () => new Pump(false, 3, 3));
  accumulators = Array.from({ length: TRAINS }, () => new Accumulator());
  ebs = [new Pump(false, 1, 1), new Pump(false, 1, 1)];
  /** The LHSI pumps circulate primary water through their coolers instead of injecting. */
  rhr = false;

  irwst = IRWST_MASS;
  irwstTemp = IRWST_TEMP;

  mhsiFlow = 0; // kg/s, all trains
  lhsiFlow = 0;
  ebsFlow = 0;
  accumulatorFlow = 0;
  /** Heat taken out of the primary circuit in RHR mode, MW. */
  rhrHeat = 0;

  get injection() {
    return this.mhsiFlow + this.lhsiFlow + this.ebsFlow + this.accumulatorFlow;
  }

  get pumps() {
    return [
      ...this.mhsi.map((pump, i) => ({ pump, name: `MHSI-${i + 1}` })),
      ...this.lhsi.map((pump, i) => ({ pump, name: `LHSI-${i + 1}` })),
      ...this.ebs.map((pump, i) => ({ pump, name: `EBS-${i + 1}` })),
    ];
  }

  /** Mean temperature of the water that is injected, K. */
  get injectionTemp() {
    const fromTank = this.mhsiFlow + this.lhsiFlow;
    return this.injection > 0 ? (fromTank * this.irwstTemp + (this.injection - fromTank) * IRWST_TEMP) / this.injection : IRWST_TEMP;
  }

  get injectionBoron() {
    return this.injection > 0 ? IRWST_BORON + ((EBS_BORON - IRWST_BORON) * this.ebsFlow) / this.injection : IRWST_BORON;
  }

  step(dt: number, powered: boolean, pressure: number, hot: number) {
    for (const { pump } of this.pumps) pump.step(dt, powered);
    const running = (pumps: Pump[]) => sum(pumps.map((p) => p.speed));
    const supply = clamp(this.irwst / 50_000);
    this.mhsiFlow = supply * running(this.mhsi) * pumpFlow(MHSI_CURVE, pressure);
    this.lhsiFlow = this.rhr ? 0 : supply * running(this.lhsi) * pumpFlow(LHSI_CURVE, pressure);
    this.ebsFlow = EBS_FLOW * running(this.ebs);
    for (const a of this.accumulators) a.step(dt, pressure);
    this.accumulatorFlow = sum(this.accumulators.map((a) => a.flow));

    this.irwst -= (this.mhsiFlow + this.lhsiFlow) * dt;
    const cooler = COOLER * running(this.lhsi);
    this.rhrHeat = this.rhr ? cooler * Math.max(0, hot - COOLING_WATER) : 0;
    if (!this.rhr) this.irwstTemp -= ((cooler * (this.irwstTemp - COOLING_WATER)) / (this.irwst * WATER_CAPACITY)) * dt;
  }

  /** Water that comes back from the break. @param enthalpy MJ/kg */
  collect(dt: number, flow: number, enthalpy: number) {
    if (flow <= 0) return;
    const temp = 273.15 + enthalpy / WATER_CAPACITY;
    this.irwst += flow * dt;
    this.irwstTemp += ((temp - this.irwstTemp) * flow * dt) / this.irwst;
  }
}
