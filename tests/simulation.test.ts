import assert from "node:assert/strict";
import { test } from "node:test";
import { CORE_INLET, CORE_OUTLET, NO_LOAD_TEMP, PRIMARY_PRESSURE, RATED_ELECTRIC, RATED_STEAM, RATED_THERMAL, STEAM_PRESSURE } from "../src/simulation/epr";
import { startupSteps } from "../src/simulation/guide";
import { Plant } from "../src/simulation/plant";
import { loopMass } from "../src/simulation/pressurizer";
import { STARTUP_BORON } from "../src/simulation/reactor";
import { saturationPressure, saturationTemp } from "../src/simulation/steam-tables";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

const tripped = (p: Plant) => p.log.filter((l) => l.text.startsWith("REACTOR TRIP")).map((l) => l.text).join() || null;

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
  // The turbine holds the rated output, so a cold day with a better vacuum needs a little less heat.
  near(p.reactor.thermalPower * p.cooling.vacuum, RATED_THERMAL, 0.005 * RATED_THERMAL, "thermal power");
  near(p.electricPower, RATED_ELECTRIC, 0.01 * RATED_ELECTRIC, "electric power");
  // Automatic rods leave the mean coolant temperature alone within a dead band of 0.5 K.
  near(p.hotLeg, CORE_OUTLET, 0.5, "core outlet");
  near(p.coldLeg, CORE_INLET, 0.5, "core inlet");
  near(p.sgs[0].pressure, STEAM_PRESSURE, 0.5, "steam pressure");
  near(p.pressurizer.pressure, PRIMARY_PRESSURE, 0.5, "primary pressure");
  near(p.pressurizer.level, 0.565, 0.005, "pressurizer level");
});

test("primary water is conserved", () => {
  const p = new Plant("power");
  p.autoProtection = false;
  p.setRodMode("bank"); // automatic rods would cut the power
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

test("reactor trip: pressure dips as the water shrinks, then the heaters restore it", () => {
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
  p.setRodMode("bank"); // automatic rods would cut the power
  for (const sg of p.sgs) sg.feedValve.open = false;
  while (p.reactor.integrity === 1 && p.time < 4000) p.advance(5);
  // The top of the core dries out first and is the first to be damaged.
  assert.ok(p.coreUncovered > 0.5 && p.reactor.integrityProfile[0] === 1, `uncovered ${p.coreUncovered}`);
  // High pressure needs steam: over 200 m3 of empty loops at 110 kg/m3 or more.
  assert.ok(p.pressurizer.pressure > 170 && p.pressurizer.steam > 22_000, `${p.pressurizer.steam} kg of steam`);
  p.advance(2000);
  assert.ok(p.meltdown);
});

test("automatic rods delay the meltdown without feedwater, but the water still runs out", () => {
  const p = new Plant("power");
  p.autoProtection = false;
  for (const sg of p.sgs) sg.feedValve.open = false;
  while (!p.meltdown && p.time < 4 * 3600) {
    p.advance(5);
    assert.ok(p.pressurizer.totalMass > 0, `primary mass ${p.pressurizer.totalMass} kg`);
  }
  assert.ok(p.meltdown && p.time > 3600, `after ${p.time} s`);
});

test("boron dilution follows the exponential law of a mixed tank", () => {
  const p = new Plant("standby");
  p.boronMode = "dilute";
  const mass = loopMass(p.hotLeg, p.coldLeg);
  p.advance(3600);
  near(p.reactor.boron, STARTUP_BORON * Math.exp((-10 * 3600) / mass), 0.002 * STARTUP_BORON, "boron");
});

test("the startup guide leads to the grid", () => {
  const p = new Plant("standby");
  const wait = (done: () => boolean, dt: number, what: string) => {
    for (let i = 0; i < 20000 && !done(); i++) p.advance(dt);
    assert.ok(done(), `${what} (${tripped(p) ?? "no trip"})`);
  };
  p.setRodTarget(2, 0.5);
  wait(() => startupSteps(p)[1].done, 1, "critical");
  p.setRodTarget(2, 0.3);
  wait(() => startupSteps(p)[2].done, 1, "15% power");
  p.setRodMode("auto");
  p.setLoad(0.3);
  wait(() => p.turbine.atSpeed, 1, "1500 rpm");
  wait(() => p.turbine.inSync, 0.05, "in phase");
  p.connectGrid();
  assert.ok(p.turbine.breaker);
  p.remoteDispatch = true;
  wait(() => startupSteps(p)[5].done, 2, "demand met");
  assert.equal(tripped(p), null);
});
