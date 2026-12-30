import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, MINUTE } from "../src/simulation/clock";
import { RATED_ELECTRIC } from "../src/simulation/epr";
import { PowerGrid, REFERENCE_INCIDENT } from "../src/simulation/grid";
import { splitSteps } from "../src/simulation/guide";
import { Plant, SPLIT_TIME } from "../src/simulation/plant";
import { PRIMARY_RESERVE, SECONDARY_RESERVE } from "../src/simulation/turbine";

const STEP = 0.05;
const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} +- ${tolerance}`);

/** @returns deviation from 50 Hz in mHz at every step */
function run(grid: PowerGrid, seconds: number, each: (t: number) => void = () => {}) {
  return Array.from({ length: Math.round(seconds / STEP) }, (_, i) => {
    each(i * STEP);
    grid.step(STEP, i * STEP, 0, true);
    return 1000 * grid.deviation;
  });
}

test("8 January 2021: the grid model falls and settles as the north-west of Europe did", () => {
  // Everything in table 3.4 and sections 3.2 and 3.3 of the ENTSO-E final report: 326 GW, 5900 MW missing, primary control
  // as measured (3280 MW at 150 mHz, more than the 1862 MW required), secondary control frozen by most grid operators.
  // Its starting time and self-regulation (table 2.4) are the ones the model uses. So this checks that the balance closes
  // and that one rotor with one lag gives the right dip. It does not check the response of 15 000 MW/Hz used in the game.
  const grid = new PowerGrid(0, { load: 326_000, response: 3280 / 0.15, reserve: 0, secondary: 1000, tertiary: false });
  grid.fluctuations = 0;
  grid.incident(5900 + 348 - 48); // plants and customers next to the line where Europe split
  const steps = [
    { below: -200, lost: 341 - 1280 }, // small generators with wrong settings; factories in France
    { below: -250, lost: 279 - 382 - 35 }, // more generators; factories in Italy, other customers
  ];
  const curve = run(grid, 40, (t) => {
    while (steps.length && 1000 * grid.deviation < steps[0].below) grid.incident(steps.shift()!.lost);
    if (Math.abs(t - 10) < STEP / 2) grid.incident(-554); // direct current lines from Great Britain and the Nordic countries
  });
  const lowest = Math.min(...curve);
  // Measured: from 50.02 Hz down to 49.74 Hz within about 15 s, then about 49.85 Hz.
  near(lowest, -270, 60, "lowest, mHz");
  near(curve.indexOf(lowest) * STEP, 11, 6, "time of the lowest frequency, s");
  near(curve.at(-1)!, -155, 40, "settled, mHz");
  console.log(`# model: ${lowest.toFixed(0)} mHz after ${(curve.indexOf(lowest) * STEP).toFixed(1)} s, then ${curve.at(-1)!.toFixed(0)} mHz`);
});

test("losing 3000 MW: no load shedding, less than 180 mHz after primary control, back within 15 minutes", () => {
  const grid = new PowerGrid(0);
  grid.fluctuations = 0;
  grid.incident(REFERENCE_INCIDENT);
  const curve = run(grid, 15 * MINUTE);
  assert.ok(Math.min(...curve) > -800, `${Math.min(...curve)} mHz`);
  assert.ok(Math.min(...curve.slice(30 / STEP)) > -180);
  near(curve.at(-1)!, 0, 15, "after 15 minutes, mHz");
  assert.ok(grid.signal > 0.5);
});

test("an ordinary day has the frequency statistics of continental Europe", () => {
  const curve = run(new PowerGrid(0), DAY);
  const mean = curve.reduce((a, b) => a + b, 0) / curve.length;
  const deviation = Math.sqrt(curve.reduce((a, b) => a + (b - mean) ** 2, 0) / curve.length);
  near(mean, 0, 1, "mean, mHz");
  near(deviation, 21.9, 2, "standard deviation in 2024, mHz");
  // 9000 to 15 400 minutes per year between 2020 and 2024.
  const outside = ((curve.filter((f) => Math.abs(f) > 50).length * STEP) / 60) * 365;
  assert.ok(outside > 6000 && outside < 18_000, `${outside} minutes per year`);
});

test("primary control: full 2.5% within 30 s below full power, nothing without room", () => {
  for (const [load, support] of [[0.8, PRIMARY_RESERVE], [1, 0]]) {
    const p = new Plant("power");
    p.grid.fluctuations = 0;
    p.turbine.primaryControl = true;
    p.setLoad(load);
    p.advance(30 * MINUTE);
    const before = p.electricPower;
    p.loseOtherPlants(3000);
    p.advance(30);
    near(p.electricPower - before, support * RATED_ELECTRIC, 4, `support at ${load}, MW`);
  }
});

test("secondary control follows the signal at 1% per minute", () => {
  const p = new Plant("power");
  p.grid.fluctuations = 0;
  p.setLoad(0.8);
  p.advance(HOUR);
  p.turbine.secondaryControl = true;
  p.loseOtherPlants(3000);
  p.advance(3 * MINUTE);
  near(p.turbine.secondary, 0.03, 0.005, "after 3 minutes");
  p.advance(7 * MINUTE);
  assert.ok(p.turbine.secondary > 0.9 * SECONDARY_RESERVE, `${p.turbine.secondary}`);
});

test("a day on frequency control between 85% and 100% leaves the core alone", () => {
  const p = new Plant("power");
  p.setLoad(0.9);
  p.advance(HOUR);
  p.turbine.primaryControl = p.turbine.secondaryControl = true;
  let [lowest, highest, furthest, largest] = [Infinity, 0, 0, 0];
  const outside = p.outOfBand;
  while (p.time < DAY) {
    p.advance(5);
    lowest = Math.min(lowest, p.pressurizer.pressure);
    highest = Math.max(highest, p.pressurizer.pressure);
    furthest = Math.max(furthest, Math.abs(p.coolantTemp - 585.75));
    largest = Math.max(largest, Math.abs(p.turbine.primary + p.turbine.secondary));
  }
  assert.ok(!p.reactor.scrammed && p.turbine.breaker);
  assert.ok(largest > 0.04, `support ${largest}`);
  assert.ok(lowest > 150 && highest < 160, `${lowest} to ${highest} bar`);
  assert.ok(furthest < 3, `coolant ${furthest} K from its target`);
  assert.equal(p.outOfBand, outside);
});

/** Plays the scenario. @param raise whether the operator gives everything after the split */
function split(load: number, control: boolean, raise: boolean) {
  const p = new Plant("split");
  p.setLoad(load);
  p.turbine.primaryControl = p.turbine.secondaryControl = control;
  p.advance(SPLIT_TIME + MINUTE);
  assert.ok(p.grid.split);
  if (raise) p.setLoad(1);
  let shed = 0;
  while (p.grid.split && p.time < SPLIT_TIME + 2 * HOUR) {
    p.advance(5);
    shed = Math.max(shed, p.grid.shed);
  }
  assert.ok(!p.grid.split && p.gridAvailable && !p.reactor.scrammed);
  return { p, shed, minutes: (p.time - SPLIT_TIME) / MINUTE };
}

test("grid split: with room and action nobody loses power, otherwise the grid operator has to disconnect customers", () => {
  const prepared = split(0.8, true, true);
  assert.equal(prepared.shed, 0);
  assert.ok(prepared.minutes < 15, `${prepared.minutes} minutes`);
  assert.ok(split(0.8, true, false).shed > 0, "automatic control alone is not enough");
  assert.ok(split(1, false, false).shed > split(0.9, true, true).shed, "more room, fewer customers cut off");
});

test("grid split scenario: the guide leads through", () => {
  const p = new Plant("split");
  const done = () => splitSteps(p).map((s) => s.done);
  assert.deepEqual(done(), [false, false, false, false]);
  p.setLoad(0.8);
  p.advance(6 * MINUTE);
  assert.ok(done()[0]);
  p.turbine.primaryControl = p.turbine.secondaryControl = true;
  assert.ok(done()[1]);
  p.advance(SPLIT_TIME + MINUTE - p.time);
  p.setLoad(1);
  while (!done()[2] && p.time < HOUR) p.advance(5);
  p.setLoad(0.8);
  while (!done()[3] && p.time < 2 * HOUR) p.advance(5);
  assert.deepEqual(done(), [true, true, true, true]);
});

test("losing the plant in a cut off region: load shedding at 49 Hz saves the rest", () => {
  const p = new Plant("power");
  p.advance(10);
  p.splitGrid();
  p.advance(MINUTE);
  p.scram();
  let lowest = 0;
  for (let i = 0; i < 12_000; i++) {
    p.advance(STEP);
    lowest = Math.min(lowest, p.grid.deviation);
  }
  assert.ok(lowest < -1 && lowest > -2.5, `${lowest} Hz`);
  assert.ok(p.gridAvailable && p.log.some((l) => l.text.includes("disconnected automatically")));
});
