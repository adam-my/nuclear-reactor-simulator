import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { referenceWorth } from "../src/simulation/control";
import { RATED_ELECTRIC } from "../src/simulation/epr";
import { ROD_SETS } from "../src/simulation/reactor";
import { PULL_OUT_POWER } from "../src/simulation/turbine";
import { Plant } from "../src/simulation/plant";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

for (const set of ROD_SETS) {
  test(`${set.name}: half load for ten hours: boron makes up for xenon and leaves P1 and P2 near their place`, () => {
    const p = new Plant("power", set);
    p.setLoad(0.5);
    p.advance(10 * HOUR);
    p.setLoad(1);
    p.advance(HOUR);
    assert.equal(p.reactor.scrammed, false);
    near(p.electricPower, RATED_ELECTRIC, 5, "electric power");
    // 75 pcm is 15% of the height for a black bank, and twice as much for a grey one.
    near(p.reactor.bankWorth(0) + p.reactor.bankWorth(1), referenceWorth(p.reactor.neutrons, set), 75, "banks P1 and P2, pcm");
  });
}

test("the load angle depends on the output, not on the demand", () => {
  const p = new Plant("power");
  for (const load of [1, 0.5]) {
    p.setLoad(load);
    p.advance(20 * MINUTE);
    near(p.turbine.phase, (Math.asin((load * RATED_ELECTRIC) / PULL_OUT_POWER) * 180) / Math.PI, 0.5, `load angle at ${load}`);
    near(p.turbine.rpm, 30 * p.grid.frequency, 0.1, "speed follows the grid");
  }
});

test("full power through the night, far above the demand, does not disconnect the generator", () => {
  const p = new Plant("power");
  p.advance(18 * HOUR);
  assert.ok(p.surplus > 600, `surplus ${p.surplus} MW`);
  assert.ok(p.turbine.breaker);
  near(p.grid.frequency, 50, 0.1, "frequency");
});

test("dropping the plant lowers the grid frequency, and other plants restore it", () => {
  const p = new Plant("power");
  p.grid.fluctuations = 0;
  p.advance(MINUTE);
  const before = p.grid.deviation;
  const lost = p.electricPower;
  p.disconnectGrid();
  p.advance(40);
  // Primary control and self-regulation of 300 GW: 21 000 MW/Hz [UCTE appendix 1]. Secondary control has begun its work.
  near(p.grid.deviation - before, -lost / 21000, 0.015, "dip");
  p.advance(15 * MINUTE);
  assert.ok(Math.abs(p.grid.deviation) < 0.01, `${p.grid.deviation} Hz after 15 minutes`);
});
