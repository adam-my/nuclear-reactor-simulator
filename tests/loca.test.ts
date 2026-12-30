import assert from "node:assert/strict";
import { test } from "node:test";
import { stateFunctions, strategy } from "../src/simulation/diagnosis";
import { leakSteps } from "../src/simulation/guide";
import { mixtureFlux, steamFlux, waterFlux } from "../src/simulation/leak";
import { Plant } from "../src/simulation/plant";

const near = (value: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} +- ${tolerance}`);

/**
 * A break at full power under the conditions of the safety report: the grid fails with the reactor trip, and only one
 * train of the safety injection works. One accumulator empties itself into the broken pipe.
 */
function breakPipe(area: number, leg: "cold" | "hot", seconds: number) {
  const p = new Plant("power");
  p.advance(10);
  const start = p.time;
  const { mhsi, lhsi, accumulators } = p.safeguards;
  for (const pump of [...mhsi.slice(1), ...lhsi.slice(1)]) pump.fault = 1e9;
  accumulators[3].open = false;
  p.diesel.on = true;
  p.diesel.speed = 1;
  p.startLeak({ area, leg });
  const firstFlow = p.leakWater;
  const times: Record<string, number> = {};
  const mark = (name: string, happened: boolean) => { if (happened && !(name in times)) times[name] = p.time - start; };
  let least = Infinity;
  let hottest = 0;
  let containment = 0;
  while (p.time - start < seconds) {
    p.advance(0.5);
    if (p.reactor.scrammed && p.gridAvailable) p.loseGrid(1e9, false);
    mark("trip", p.reactor.scrammed);
    mark("si", p.siTime !== null);
    mark("mhsi", p.safeguards.mhsiFlow > 0);
    mark("cooldown", p.partialCooldownDone);
    mark("uncovered", p.coreUncovered > 0);
    mark("accumulators", p.safeguards.accumulatorFlow > 0);
    mark("lhsi", p.safeguards.lhsiFlow > 0);
    least = Math.min(least, p.pressurizer.water);
    if (p.time - start > 60) hottest = Math.max(hottest, ...p.reactor.fuelProfile);
    containment = Math.max(containment, p.containment.pressure);
  }
  return { p, times, least, hottest, containment, firstFlow };
}

test("break flow: 215 kg/s of water through 20 cm2 at full power, and steam at its critical flow", () => {
  near(20 * waterFlux(155, 568.4, 1), 215, 10, "PCSR 14.4, figure of the 20 cm2 break, kg/s");
  near(20 * waterFlux(62, 546, 1), 78, 8, "after 1000 s, at 62 bar and a little below boiling, kg/s");
  // Napier's formula for saturated steam: p A / 70 in psia, square inches and lb/s.
  const napier = ((62 * 14.504) * (20 / 6.4516) / 70) * 0.45359;
  near(20 * steamFlux(62, 1), napier, 0.05 * napier, "steam against Napier, kg/s");
  assert.equal(steamFlux(3, 4), 0);
  const flows = [0, 0.05, 0.2, 0.6, 1].map((quality) => mixtureFlux(62, 550, 1, quality));
  assert.ok(flows.every((f, i) => i === 0 || f < flows[i - 1]), "more steam, less flow");
});

test("small break of 20 cm2: the primary pressure settles just above the steam generators", () => {
  const { p, times } = breakPipe(20, "cold", 1500);
  near(times.trip, 82, 20, "reactor trip, s");
  assert.ok(times.mhsi > times.si && times.mhsi < 752, `MHSI at ${times.mhsi} s`);
  near(p.pressurizer.pressure, 62, 2.5, "primary pressure, bar");
  assert.ok(p.pressurizer.pressure > p.sgs[0].pressure);
  near(p.leakWater + p.leakSteam, 90, 20, "break flow, kg/s");
  assert.equal(p.coreUncovered, 0);
});

// Published times in s [PCSR 14.5, section 14.5.6, tables 4 and 5].
for (const { area, leg, seconds, published } of [
  { area: 100, leg: "cold", seconds: 1100, published: { mhsi: 228, cooldown: 484, accumulators: 1142 } },
  { area: 180, leg: "cold", seconds: 1700, published: { mhsi: 217, cooldown: 482, uncovered: 505, accumulators: 589, lhsi: 1279 } },
  // One side of the surge line lets out loop water, the other only empties the pressurizer.
  { area: 830, leg: "hot", seconds: 300, published: { uncovered: 108, accumulators: 120, lhsi: 140 } },
] as const) {
  test(`break of ${area} cm2: safety injection comes when the safety report says, and one train saves the core`, () => {
    const { p, times, least, hottest, containment } = breakPipe(area, leg, seconds);
    for (const [name, time] of Object.entries(published)) {
      assert.ok(name in times, `${name} never happened: ${JSON.stringify(times)}`);
      near(times[name], time, Math.max(0.36 * time, 10), name);
    }
    assert.ok(least > 45_000 && least < 70_000, `least water ${least} kg`);
    assert.ok(hottest < 1200 + 273 && p.reactor.integrity === 1, `hottest fuel ${hottest} K`);
    assert.ok(containment > 2.5 && containment < 5.5, `containment ${containment} bar`);
  });
}

test("no water gets lost between primary circuit, containment and tanks", () => {
  const p = new Plant("power");
  p.advance(10);
  const { safeguards, containment, pressurizer } = p;
  const total = () => pressurizer.totalMass + containment.steam + safeguards.irwst + safeguards.accumulators.reduce((sum, a) => sum + a.water, 0);
  const before = total();
  p.startLeak({ area: 180, leg: "cold" });
  let added = 0;
  for (let i = 0; i < 12000; i++) {
    p.advance(0.05);
    added += (pressurizer.makeup + safeguards.ebsFlow) * 0.05;
  }
  assert.ok(safeguards.accumulators[0].water < 30_000 && safeguards.irwst !== 1_900_000);
  near(total() - before, added, 1, "water balance, kg");
});

test("without safety injection a medium break melts the core", () => {
  const p = new Plant("power");
  for (const { pump } of p.safeguards.pumps) pump.fault = 1e9;
  for (const a of p.safeguards.accumulators) a.open = false;
  p.startLeak({ area: 180, leg: "cold" });
  while (!p.meltdown && p.time < 5000) p.advance(5);
  assert.ok(p.meltdown && p.time > 600, `${p.time} s`);
});

test("feed and bleed replaces the steam generators", () => {
  const p = new Plant("power");
  for (const pump of [...p.feedPumps, p.emergencyFeedPump]) { pump.on = false; pump.fault = 1e9; }
  while (p.sgs[0].level > 0.05) p.advance(10);
  assert.ok(p.reactor.scrammed);
  p.startSafetyInjection();
  p.bleedValve.open = true;
  p.advance(4 * 3600);
  assert.ok(p.reactor.integrity === 1 && p.coreUncovered === 0, `uncovered ${p.coreUncovered}`);
  assert.ok(p.pressurizer.pressure < 85 && p.saturationMargin > 5, `${p.pressurizer.pressure} bar, margin ${p.saturationMargin} K`);
});

test("small break scenario: the guide leads to cold shutdown with two trains", () => {
  const p = new Plant("leak");
  const done = () => leakSteps(p).map((s) => s.done);
  const wait = (step: number, limit: number) => {
    const end = p.time + limit;
    while (!done()[step] && p.time < end) p.advance(5);
    assert.ok(done()[step], `step ${step + 1} at ${p.time} s: ${done()}`);
  };
  assert.ok(stateFunctions(p).every((f) => f.condition === "good"));
  wait(0, 200);
  wait(1, 1000);
  while (!p.partialCooldownDone) p.advance(5);
  p.setCooldown("normal");
  wait(3, 2 * 3600);
  while (p.pressurizer.pressure > 30 || p.hotLeg > 453) p.advance(10);
  p.setRhr(true);
  wait(4, 10);
  wait(5, 4 * 3600);
  assert.ok(done().every(Boolean), `${done()}`);
  assert.equal(strategy(p).title, "Cold shutdown");
  assert.ok(p.time < 6 * 3600, `${p.time} s`);
});
