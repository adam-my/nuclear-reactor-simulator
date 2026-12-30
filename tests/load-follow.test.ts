import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { RATED_ELECTRIC } from "../src/simulation/epr";
import { PULL_OUT_POWER } from "../src/simulation/turbine";
import { Plant } from "../src/simulation/plant";
import { sum } from "../src/simulation/util";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

test("half load for ten hours: boron makes up for xenon and leaves the rods near their place", () => {
  const p = new Plant("power");
  p.setLoad(0.5);
  p.advance(10 * HOUR);
  p.setLoad(1);
  p.advance(HOUR);
  assert.equal(p.reactor.scrammed, false);
  near(p.electricPower, RATED_ELECTRIC, 5, "electric power");
  near(sum(p.reactor.targets.slice(0, 3)) / 3, 0.3, 0.06, "rods");
});

test("following the grid for a day never disturbs the plant", () => {
  const p = new Plant("power");
  p.remoteDispatch = true;
  p.advance(MINUTE);
  for (let i = 0; i < 24; i++) {
    p.advance(HOUR);
    near(p.electricPower, p.demand, 0.02 * RATED_ELECTRIC, `output after ${i + 1} h`);
  }
  assert.equal(p.reactor.scrammed, false);
});

test("the load angle depends on the output, not on the demand", () => {
  const p = new Plant("power");
  for (const load of [1, 0.5]) {
    p.setLoad(load);
    p.advance(20 * MINUTE);
    near(p.turbine.phase, (Math.asin((load * RATED_ELECTRIC) / PULL_OUT_POWER) * 180) / Math.PI, 0.5, `load angle at ${load}`);
    near(p.turbine.rpm, 1500, 0.5, "speed");
  }
});

test("full power through the night, far above the demand, does not disconnect the generator", () => {
  const p = new Plant("power");
  p.advance(18 * HOUR);
  assert.ok(p.surplus > 600, `surplus ${p.surplus} MW`);
  assert.ok(p.turbine.breaker);
  near(p.grid.frequency, 50, 0.002, "frequency");
});

test("dropping the plant lowers the grid frequency, and other plants restore it", () => {
  const p = new Plant("power");
  p.advance(MINUTE);
  const lost = p.electricPower;
  p.disconnectGrid();
  p.advance(1);
  near(p.grid.deviation, -lost / 15000, 0.001, "dip");
  p.advance(15 * MINUTE);
  assert.ok(Math.abs(p.grid.deviation) < 0.01, `${p.grid.deviation} Hz after 15 minutes`);
});
