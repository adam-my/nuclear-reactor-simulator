/**
 * Water and steam properties. Temperatures in K, pressures in bar (absolute),
 * densities in kg/m3, enthalpies in MJ/kg.
 *
 * Saturation pressure: IAPWS-IF97, region 4 (exact formulation).
 * Tables: generated with CoolProp 8.2.0 (IAPWS-95) and interpolated linearly in temperature.
 */

const N = [
  0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7,
  0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3,
];
const T_MIN = 273.15;
const T_CRITICAL = 647.096;

function assertRange(value: number, lo: number, hi: number, name: string) {
  if (!(value >= lo && value <= hi)) throw new RangeError(`${name} = ${value} is outside ${lo}..${hi}`);
}

/** Pressure at which water boils, bar. IF97 eq. 30. */
export function saturationPressure(temp: number) {
  assertRange(temp, T_MIN, T_CRITICAL, "Saturation temperature (K)");
  const v = temp + N[8] / (temp - N[9]);
  const a = v * v + N[0] * v + N[1];
  const b = N[2] * v * v + N[3] * v + N[4];
  const c = N[5] * v * v + N[6] * v + N[7];
  return 10 * ((2 * c) / (-b + Math.sqrt(b * b - 4 * a * c))) ** 4;
}

/** Temperature at which water boils, K. IF97 eq. 31. */
export function saturationTemp(pressure: number) {
  assertRange(pressure, 0.00611213, 220.64, "Saturation pressure (bar)");
  const beta = (pressure / 10) ** 0.25;
  const e = beta * beta + N[2] * beta + N[5];
  const f = N[0] * beta * beta + N[3] * beta + N[6];
  const g = N[1] * beta * beta + N[4] * beta + N[7];
  const d = (2 * g) / (-f - Math.sqrt(f * f - 4 * e * g));
  return (N[9] + d - Math.sqrt((N[9] + d) ** 2 - 4 * (N[8] + N[9] * d))) / 2;
}

/** Saturation line: T, liquid density, steam density, liquid enthalpy, steam enthalpy. */
const SATURATION = [
  [280, 999.86, 0.0076812, 0.02880, 2.51345],
  [290, 998.76, 0.014363, 0.07073, 2.53170],
  [300, 996.51, 0.02559, 0.11256, 2.54985],
  [310, 993.34, 0.043663, 0.15437, 2.56787],
  [320, 989.39, 0.071662, 0.19617, 2.58571],
  [330, 984.75, 0.11357, 0.23800, 2.60334],
  [340, 979.50, 0.1744, 0.27987, 2.62069],
  [350, 973.70, 0.26029, 0.32179, 2.63773],
  [360, 967.39, 0.37858, 0.36379, 2.65438],
  [370, 960.59, 0.5379, 0.40588, 2.67057],
  [380, 953.33, 0.7483, 0.44809, 2.68625],
  [390, 945.62, 1.0212, 0.49044, 2.70132],
  [400, 937.49, 1.3694, 0.53295, 2.71570],
  [410, 928.92, 1.8076, 0.57566, 2.72932],
  [420, 919.93, 2.3518, 0.61860, 2.74209],
  [430, 910.51, 3.0202, 0.66180, 2.75392],
  [440, 900.65, 3.8329, 0.70531, 2.76473],
  [450, 890.34, 4.8120, 0.74916, 2.77441],
  [460, 879.57, 5.9826, 0.79341, 2.78288],
  [470, 868.31, 7.3727, 0.83809, 2.79004],
  [480, 856.54, 9.0139, 0.88328, 2.79578],
  [490, 844.22, 10.9421, 0.92904, 2.79997],
  [500, 831.31, 13.1989, 0.97543, 2.80248],
  [510, 817.77, 15.8325, 1.02255, 2.80315],
  [520, 803.53, 18.9001, 1.07048, 2.80181],
  [530, 788.53, 22.4702, 1.11935, 2.79823],
  [540, 772.66, 26.6266, 1.16929, 2.79217],
  [550, 755.81, 31.4741, 1.22047, 2.78330],
  [560, 737.83, 37.1469, 1.27311, 2.77124],
  [570, 718.53, 43.8216, 1.32747, 2.75547],
  [580, 697.64, 51.7391, 1.38393, 2.73533],
  [590, 674.78, 61.2415, 1.44298, 2.70990],
  [600, 649.41, 72.8423, 1.50536, 2.67781],
  [610, 620.65, 87.3692, 1.57224, 2.63701],
  [620, 586.88, 106.3071, 1.64574, 2.58390],
  [630, 544.25, 132.8396, 1.73074, 2.51108],
  [640, 481.53, 177.1455, 1.84177, 2.39551],
  [645, 425.05, 224.4505, 1.93111, 2.28102],
];

/** Liquid at 155 bar: T, density. Above its boiling point (618 K): saturated liquid. */
const PRIMARY_LIQUID = [
  [290, 1005.82],
  [310, 1000.06],
  [330, 991.40],
  [350, 980.47],
  [370, 967.61],
  [390, 953.03],
  [410, 936.83],
  [430, 919.02],
  [450, 899.57],
  [470, 878.36],
  [480, 867.04],
  [490, 855.20],
  [500, 842.78],
  [510, 829.75],
  [520, 816.02],
  [530, 801.52],
  [540, 786.13],
  [550, 769.71],
  [560, 752.06],
  [570, 732.91],
  [580, 711.87],
  [585, 700.45],
  [590, 688.30],
  [595, 675.26],
  [600, 661.14],
  [605, 645.62],
  [610, 628.22],
  [615, 608.11],
  [620, 586.88],
  [625, 567.09],
  [630, 544.25],
  [635, 516.71],
  [640, 481.53],
  [645, 425.05],
];

/** Linear interpolation of column `y` against the increasing column `x`. Throws outside the table. */
function lookup(table: number[][], x: number, y: number, value: number) {
  const last = table.length - 1;
  assertRange(value, table[0][x], table[last][x], "Steam table input");
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid][x] <= value) lo = mid;
    else hi = mid;
  }
  const share = (value - table[lo][x]) / (table[hi][x] - table[lo][x]);
  return table[lo][y] + share * (table[hi][y] - table[lo][y]);
}

/** Steam density changes almost exponentially with temperature, so it is interpolated as a logarithm. */
const STEAM_DENSITY = SATURATION.map((row) => [row[0], Math.log(row[2])]);

export const STEAM_TABLE_MIN_TEMP = SATURATION[0][0];
export const STEAM_TABLE_MAX_TEMP = SATURATION[SATURATION.length - 1][0];

export const steamDensity = (temp: number) => Math.exp(lookup(STEAM_DENSITY, 0, 1, temp));
/** Temperature of saturated steam with this density, K. */
export const steamTempFromDensity = (density: number) => lookup(STEAM_DENSITY, 1, 0, Math.log(density));
export const steamEnthalpy = (temp: number) => lookup(SATURATION, 0, 4, temp);
export const liquidEnthalpy = (temp: number) => lookup(SATURATION, 0, 3, temp);
export const liquidDensityFromEnthalpy = (enthalpy: number) => lookup(SATURATION, 3, 1, enthalpy);

/**
 * Density of the water in the reactor coolant loops. The effect of pressure is left out:
 * 10 bar changes it by about 0.3%, one kelvin at full power by about as much.
 */
export const primaryDensity = (temp: number) => lookup(PRIMARY_LIQUID, 0, 1, temp);
