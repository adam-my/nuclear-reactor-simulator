import assert from "node:assert/strict";
import { test } from "node:test";
import { CORE_INLET, CORE_OUTLET, NO_LOAD_TEMP, PRIMARY_PRESSURE, RATED_ELECTRIC, RATED_STEAM, RATED_THERMAL, STEAM_PRESSURE } from "../src/simulation/epr";
import { startupSteps } from "../src/simulation/guide";
import { Plant } from "../src/simulation/plant";
import { loopMass } from "../src/simulation/pressurizer";
import { saturationPressure, saturationTemp } from "../src/simulation/steam-tables";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

const tripped = (p: Plant) => p.log.filter((l) => l.text.startsWith("REACTOR TRIP")).map((l) => l.text).join() || null;

/** Moves the rods like an operator who keeps the mean coolant temperature on the EPR's part load diagram. */
function followLoad(p: Plant, load: number, seconds: number, rate: number) {
  let rods = p.reactor.targets[0];
  for (let i = 0; i < seconds; i++) {
    const gap = load - p.turbine.demand;
    p.turbine.demand += Math.sign(gap) * Math.min(Math.abs(gap), rate);
    const target = 585.75 - 20 * Math.max(0, 0.6 - p.turbine.demand);
    rods = Math.max(0, Math.min(1, rods + Math.max(-0.003, Math.min(0.003, 0.002 * (p.coolantTemp - target)))));
    p.setAllRods(rods);
    p.advance(1);
  }
}

test("saturation line matches the IAPWS-IF97 verification tables 35 and 36", () => {
  near(saturationPressure(300), 0.0353658941, 1e-9, "p(300 K)");
  near(saturationPressure(500), 26.3889776, 1e-6, "p(500 K)");
  near(saturationPressure(600), 123.443146, 1e-5, "p(600 K)");
  near(saturationTemp(1), 372.755919, 1e-5, "T(1 bar)");
  near(saturationTemp(100), 584.149488, 1e-5, "T(100 bar)");
});

test("the derived steam cycle agrees with published EPR data", () => {
  near(RATED_STEAM, 2604, 0.01 * 2604, "steam flow (ARIS)");
  const noLoad = saturationPressure(NO_LOAD_TEMP);
  assert.ok(noLoad > STEAM_PRESSURE && noLoad < 100, `no-load steam pressure ${noLoad} bar`);
});

test("full power is a steady state at the design values", () => {
  const p = new Plant("power");
  p.advance(600);
  near(p.reactor.thermalPower, RATED_THERMAL, 0.005 * RATED_THERMAL, "thermal power");
  near(p.electricPower, RATED_ELECTRIC, 0.01 * RATED_ELECTRIC, "electric power");
  near(p.hotLeg, CORE_OUTLET, 0.3, "core outlet");
  near(p.coldLeg, CORE_INLET, 0.3, "core inlet");
  near(p.sgs[0].pressure, STEAM_PRESSURE, 0.5, "steam pressure");
  near(p.pressurizer.pressure, PRIMARY_PRESSURE, 0.5, "primary pressure");
  near(p.pressurizer.level, 0.565, 0.005, "pressurizer level");
});

test("primary water is conserved", () => {
  const p = new Plant("power");
  p.autoProtection = false;
  for (const sg of p.sgs) sg.feedValve.open = false;
  let balance = p.pressurizer.totalMass;
  for (let i = 0; i < 6000; i++) {
    p.advance(0.05);
    const z = p.pressurizer;
    balance += (z.makeup - z.safetyFlow) * 0.05;
    if (z.liquid > 0) {
      const cold = p.sgs.reduce((sum, sg) => sum + sg.coldLeg, 0) / 4;
      const inside = loopMass(p.hotLeg, cold) + z.liquid + z.steam;
      // The hot leg still cools a little by boiling after the pressurizer has been balanced.
      near(inside, z.totalMass, 2000, `water in the circuit at ${p.time.toFixed(1)} s`);
    }
  }
  assert.ok(p.pressurizer.totalMass < 250_000, "the safety valves should have released water");
  near(p.pressurizer.totalMass, balance, 200, "total primary mass");
});

test("SCRAM: pressure dips as the water shrinks, then the heaters restore it", () => {
  const p = new Plant("power");
  p.scram();
  let lowest = Infinity;
  for (let i = 0; i < 1200; i++) {
    p.advance(1);
    lowest = Math.min(lowest, p.pressurizer.pressure);
    assert.equal(p.pressurizer.safetyFlow, 0);
  }
  assert.ok(lowest > 132.2 && lowest < 150, `lowest pressure ${lowest} bar`);
  near(p.pressurizer.pressure, PRIMARY_PRESSURE, 1, "pressure after 20 minutes");
  near(p.sgs[0].temp, NO_LOAD_TEMP, 1, "steam temperature after 20 minutes");
});

test("EPR load changes do not trip the reactor: 10% step, 5% and 10% per minute between 60% and 100%", () => {
  const step = new Plant("power");
  step.setGovernor(0.9);
  step.advance(300);
  assert.equal(tripped(step), null);
  for (const perMinute of [0.05, 0.1]) {
    const p = new Plant("power");
    followLoad(p, 0.6, 900, perMinute / 60);
    followLoad(p, 1, 900, perMinute / 60);
    assert.equal(tripped(p), null);
    near(p.reactor.neutrons, 1, 0.03, "fission power after the ramp");
  }
});

test("steam generators last longer than 30 minutes without any feedwater", () => {
  const p = new Plant("power");
  for (const sg of p.sgs) sg.feedValve.open = false;
  p.advance(1800);
  assert.ok(p.reactor.scrammed);
  assert.ok(p.sgs.every((sg) => sg.level > 0.02));
});

test("a core that loses its water melts, and only after it is uncovered", () => {
  const p = new Plant("power");
  p.autoProtection = false;
  for (const sg of p.sgs) sg.feedValve.open = false;
  while (p.reactor.integrity === 1 && p.time < 4000) p.advance(5);
  assert.ok(p.coreUncovered > 0.9, `uncovered ${p.coreUncovered}`);
  // High pressure needs steam: over 200 m3 of empty loops at 110 kg/m3 or more.
  assert.ok(p.pressurizer.pressure > 170 && p.pressurizer.steam > 22_000, `${p.pressurizer.steam} kg of steam`);
  p.advance(2000);
  assert.ok(p.meltdown);
});

test("boron dilution follows the exponential law of a mixed tank", () => {
  const p = new Plant("standby");
  p.boronMode = "dilute";
  const mass = loopMass(p.hotLeg, p.coldLeg);
  p.advance(3600);
  near(p.reactor.boron, 1000 * Math.exp((-10 * 3600) / mass), 2, "boron");
});

test("the startup guide leads to the grid", () => {
  const p = new Plant("standby");
  const wait = (done: () => boolean, dt: number, what: string) => {
    for (let i = 0; i < 20000 && !done(); i++) p.advance(dt);
    assert.ok(done(), `${what} (${tripped(p) ?? "no trip"})`);
  };
  p.setAllRods(0.62);
  wait(() => startupSteps(p)[1].done, 1, "critical");
  p.setAllRods(0.6);
  wait(() => startupSteps(p)[2].done, 1, "15% power");
  p.setGovernor(0.1);
  wait(() => p.turbine.atSpeed, 1, "1500 rpm");
  wait(() => p.turbine.inSync, 0.05, "in phase");
  p.connectGrid();
  assert.ok(p.turbine.breaker);
  let rods = 0.6;
  let governor = 0.1;
  wait(() => {
    if (p.sgs[0].temp > 571) governor = Math.min(1, governor + 0.005);
    if (p.sgs[0].temp < 572 && p.reactor.neutrons < 1.02) rods -= 0.00125;
    p.setGovernor(governor);
    p.setAllRods(rods);
    return startupSteps(p)[5].done;
  }, 2, "demand met");
  assert.equal(tripped(p), null);
});
