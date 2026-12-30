import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { RATED_ELECTRIC } from "../src/simulation/epr";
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
