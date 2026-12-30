import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { RATED_ELECTRIC } from "../src/simulation/epr";
import { Plant } from "../src/simulation/plant";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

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
