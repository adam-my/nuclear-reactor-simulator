import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, formatClock, formatDuration, HOUR, MINUTE } from "../src/simulation/clock";
import { NO_LOAD_TEMP, RATED_THERMAL } from "../src/simulation/epr";
import { RANGES } from "../src/simulation/history";
import { gridDemand, Plant } from "../src/simulation/plant";
import { FULL_POWER_RODS, GREY_RODS, Reactor } from "../src/simulation/reactor";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

/** A core that was at full power until time 0, without the plant around it so that days take a second. */
function shutDownCore() {
  const reactor = new Reactor(FULL_POWER_RODS, GREY_RODS);
  reactor.scram();
  let time = 0;
  const runTo = (end: number) => {
    for (; time < end; time += 0.05) reactor.step(0.05, { temp: NO_LOAD_TEMP, rise: 0, flow: 1, uncovered: 0, voids: 0 });
  };
  return { reactor, runTo };
}

test("times are formatted for people", () => {
  assert.equal(formatClock(13 * HOUR + 61), "2025-01-02 01:01:01");
  assert.deepEqual([44.2, 12 * MINUTE, 1.5 * HOUR, 2 * HOUR].map(formatDuration), ["45 s", "12 min", "1 h 30 min", "2 h"]);
});

test("the speed of the clock does not change the outcome", () => {
  const states = [0.1, 1, 60].map((tick) => {
    const p = new Plant("power");
    p.setLoad(0.9);
    p.boronMode = "borate";
    for (let i = 0; i < Math.round(600 / tick); i++) p.advance(tick);
    return [p.reactor.neutrons, p.reactor.xenon, p.reactor.boron, p.hotLeg, p.pressurizer.pressure];
  });
  for (const state of states) state.forEach((v, i) => near(v, states[0][i], 1e-3 * states[0][i], `value ${i}`));
});

test("decay heat follows ANSI/ANS-5.1-1979 for U-235 after a year at power", () => {
  const { reactor, runTo } = shutDownCore();
  // Fission dies out over minutes after a reactor trip, so the curve is only comparable from an hour on.
  for (const [hours, percent] of [[1, 1.231], [2, 0.978], [8, 0.615], [24, 0.426], [72, 0.306]]) {
    runTo(hours * HOUR);
    near(100 * reactor.thermalPower / RATED_THERMAL, percent, 0.05 * percent, `decay heat after ${hours} h, %`);
  }
});

test("xenon after a reactor trip follows the analytical solution and peaks hours later", () => {
  const { reactor, runTo } = shutDownCore();
  const iodine = Math.LN2 / (6.57 * HOUR);
  const xenon = Math.LN2 / (9.14 * HOUR);
  // Averaged over the core, xenon starts a little below that of a core with an even power.
  const start = reactor.xenon;
  let peak = { t: 0, xenon: start };
  for (let t = 10 * MINUTE; t <= 2 * DAY; t += 10 * MINUTE) {
    runTo(t);
    const exact = start * Math.exp(-xenon * t)
      + (4.5 * xenon * 0.95 * (Math.exp(-iodine * t) - Math.exp(-xenon * t))) / (xenon - iodine);
    near(reactor.xenon, exact, 0.01, `xenon after ${formatDuration(t)}`);
    if (reactor.xenon > peak.xenon) peak = { t, xenon: reactor.xenon };
  }
  assert.ok(peak.t > 7 * HOUR && peak.t < 11.5 * HOUR, `peak after ${formatDuration(peak.t)}`);
});

test("demand has a daily rhythm that rods can follow", () => {
  let steepest = 0;
  for (let t = 0; t < DAY; t += MINUTE) steepest = Math.max(steepest, Math.abs(gridDemand(t + MINUTE) - gridDemand(t)));
  assert.ok(steepest < 0.01 * gridDemand(0), `${steepest} MW per minute`);
  assert.ok(gridDemand(8 * HOUR) > 1.5 * gridDemand(16 * HOUR), "evening should need more than the early morning");
});

test("blackout: a diesel started within the two hours of the batteries saves the core", () => {
  const p = new Plant("blackout");
  p.advance(1.9 * HOUR);
  p.diesel.on = p.emergencyFeedPump.on = p.auxCoolantPump.on = true;
  p.advance(8 * HOUR);
  assert.ok(p.gridAvailable);
  assert.equal(p.reactor.integrity, 1);
  assert.equal(p.coreUncovered, 0);
});

test("blackout: without any action the core melts before the grid is back", () => {
  const p = new Plant("blackout");
  p.advance(3 * HOUR);
  assert.equal(p.coreUncovered, 0);
  p.advance(5 * HOUR);
  assert.ok(p.meltdown);
});

test("the fast clock stops at a new alarm, once", () => {
  const p = new Plant("power");
  p.advance(MINUTE);
  for (const sg of p.sgs) sg.feedValve.open = false;
  assert.equal(p.advanceUntilAlert(HOUR), true);
  assert.ok(p.time < 3 * MINUTE, `stopped after ${p.time} s`);

  const quiet = new Plant("standby");
  assert.equal(quiet.advanceUntilAlert(HOUR), false);
  near(quiet.time, HOUR, 0.1, "time");
});

test("charts keep every range filled without growing", () => {
  const p = new Plant("standby");
  p.advance(2 * HOUR);
  RANGES.forEach(({ span }, i) => {
    const samples = p.samples(i);
    assert.ok(samples.length <= 363);
    near(p.time - samples[0].t, Math.min(span, p.time), span / 100, `range ${i}`);
    near(samples.at(-1)!.t, p.time, 1e-9, "last sample");
  });
});
