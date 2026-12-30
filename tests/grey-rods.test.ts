import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { Plant } from "../src/simulation/plant";
import { BLACK_RODS, FULL_POWER_RODS, GREY_RODS, Reactor, ROD_BANKS, ROD_SETS } from "../src/simulation/reactor";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} +- ${tolerance}`);

test("Flamanville 3 has 8 grey clusters and 81 black ones", () => {
  const count = (grey: boolean) => ROD_BANKS.reduce((n, { clusters }, b) => n + (GREY_RODS.isGrey(b) === grey ? clusters : 0), 0);
  assert.equal(count(true), 8);
  assert.equal(count(false), 81);
});

test("a grey cluster absorbs what was computed for French 1300 MW plants", () => {
  // Areas under the curves in figures 2.7 and 2.8 of the thesis of M. Muniglia: G1 (4 clusters) 171 pcm, G2 (8) 538 pcm,
  // N1 (8) 885 pcm, N2 (8) 941 pcm, R (9) 1260 pcm.
  const [grey, black] = [(171 + 538) / 12, (885 + 941 + 1260) / 25];
  near(GREY_RODS.bankWorth[0] / ROD_BANKS[0].clusters, grey, 2, "grey cluster, pcm");
  near(GREY_RODS.bankWorth[2] / ROD_BANKS[2].clusters, black, 2, "black cluster, pcm");
});

test("both rod sets are exactly critical at full power, and grey rods dent the power less", () => {
  const [grey, black] = [GREY_RODS, BLACK_RODS].map((set) => new Reactor(FULL_POWER_RODS, set));
  for (const core of [grey, black]) near(core.reactivity.net, 0, 1e-6, "net reactivity");
  assert.ok(Math.abs(grey.axialOffset) < Math.abs(black.axialOffset) - 0.02, `${grey.axialOffset} and ${black.axialOffset}`);
  assert.ok(grey.peakLinearPower < black.peakLinearPower - 10, `${grey.peakLinearPower} and ${black.peakLinearPower} W/cm`);
});

test("startup: both rod sets become critical with bank P3 about half way", () => {
  for (const set of ROD_SETS) {
    const p = new Plant("standby", set);
    p.setRodTarget(2, 0.5);
    while (p.reactor.neutrons < 0.01 && p.time < HOUR) p.advance(5);
    assert.ok(p.time < 25 * MINUTE, `${set.name}: ${p.time} s`);
    assert.ok(!p.reactor.scrammed);
  }
});

test("a night at 60%: both rod sets keep the power well spread, the grey rods travel further", () => {
  const [grey, black] = [GREY_RODS, BLACK_RODS].map((set) => {
    const p = new Plant("power", set);
    let travel = 0;
    let before = [...p.reactor.targets];
    const run = (end: number) => {
      while (p.time < end) {
        p.advance(5);
        travel += p.reactor.targets.reduce((sum, t, b) => sum + Math.abs(t - before[b]), 0);
        before = [...p.reactor.targets];
      }
    };
    run(10 * MINUTE);
    p.setLoad(0.6);
    run(8 * HOUR);
    p.setLoad(1);
    run(10 * HOUR);
    assert.ok(!p.reactor.scrammed && p.turbine.breaker, set.name);
    assert.equal(p.outOfBand, 0, set.name);
    near(p.reactor.neutrons, 1, 0.02, `power with ${set.name}`);
    return travel;
  });
  assert.ok(grey > 1.2 * black, `${grey} and ${black} core heights`);
});
