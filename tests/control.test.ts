import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { temperatureProgram } from "../src/simulation/control";
import { HOUSE_LOAD, MEAN_COOLANT, NO_LOAD_TEMP, RATED_ELECTRIC, STEAM_PRESSURE } from "../src/simulation/epr";
import { Plant } from "../src/simulation/plant";
import { BLACK_RODS, GREY_RODS, ROD_SETS } from "../src/simulation/reactor";
import { DUMP_PRESSURE, NOMINAL_STEAM, TOTAL_STEAM } from "../src/simulation/steam-generator";
import { steamFlows } from "../src/simulation/steam-header";
import { FASTEST_RAMP } from "../src/simulation/turbine";
import { sum } from "../src/simulation/util";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

/** Runs the plant and returns the extremes on the way. */
function watch(p: Plant, seconds: number) {
  const seen = { low: Infinity, high: 0, error: 0, relief: 0, rpm: 0 };
  for (const end = p.time + seconds; p.time < end;) {
    p.advance(0.5);
    seen.low = Math.min(seen.low, p.pressurizer.pressure);
    seen.high = Math.max(seen.high, p.pressurizer.pressure);
    seen.error = Math.max(seen.error, Math.abs(p.coolantTemp - temperatureProgram(p.turbine.steamFlow / TOTAL_STEAM)));
    seen.relief = Math.max(seen.relief, sum(p.sgs.map((sg) => sg.reliefFlow)));
    seen.rpm = Math.max(seen.rpm, p.turbine.rpm);
  }
  return seen;
}

/** The EPR is designed to ride through this: no reactor trip, no steam released outside. */
function rodeThrough(p: Plant, seen: ReturnType<typeof watch>) {
  assert.equal(p.reactor.scrammed, false, p.log.map((l) => l.text).join("\n"));
  assert.equal(seen.relief, 0, "steam released outside");
}

test("the coolant temperature program follows the EPR's part load diagram", () => {
  for (const load of [0.6, 0.8, 1]) near(temperatureProgram(load), MEAN_COOLANT, 1e-9, `target at ${load}`);
  near(temperatureProgram(0), NO_LOAD_TEMP, 1e-9, "target without load");
});

test("steam header: rated flow at rated pressure, and no steam from a cold steam generator", () => {
  const line = { pressure: STEAM_PRESSURE, valve: 1, dry: false };
  const rated = steamFlows([line, line, line, line], TOTAL_STEAM, 0, DUMP_PRESSURE);
  near(rated.turbineFlow, TOTAL_STEAM, 1e-3 * TOTAL_STEAM, "rated flow");
  const cold = steamFlows([{ ...line, pressure: 60 }, line, line, line], 0.6 * TOTAL_STEAM, 0, DUMP_PRESSURE);
  assert.equal(cold.flows[0], 0);
  near(sum(cold.flows), cold.turbineFlow + cold.bypassFlow, 1e-6, "steam balance");
  assert.ok(cold.flows[1] < NOMINAL_STEAM);
});

// The EPR is designed for 5% per minute above 60% load and 2.5% below. 10% per minute is twice as fast: too fast for the
// grey rods, which cannot make up for their weakness once the drives run at full speed. The heavy bank P3 has to help.
for (const [set, from, to, perMinute, kelvin] of [
  [GREY_RODS, 1, 0.6, 0.05, 2], [GREY_RODS, 0.6, 0.25, 0.025, 2], [GREY_RODS, 1, 0.6, 0.1, 7],
  [BLACK_RODS, 1, 0.6, 0.05, 2], [BLACK_RODS, 0.6, 0.25, 0.025, 2], [BLACK_RODS, 1, 0.6, 0.1, 3],
] as const) {
  test(`${set.name}: automatic rods follow ${100 * from}-${100 * to}-${100 * from}% at ${100 * perMinute}% per minute`, () => {
    const p = new Plant("power", set);
    if (from < 1) {
      p.setLoad(from);
      p.advance(30 * MINUTE);
    }
    p.turbine.ramp = perMinute / 60;
    const seconds = ((from - to) / perMinute) * MINUTE + 5 * MINUTE;
    for (const load of [to, from]) {
      p.setLoad(load);
      const seen = watch(p, seconds);
      rodeThrough(p, seen);
      near(p.electricPower, load * RATED_ELECTRIC, 5, "electric power");
      assert.ok(seen.error < kelvin, `coolant ${seen.error} K off target`);
      assert.ok(seen.low > 150 && seen.high < 160, `pressure ${seen.low} to ${seen.high} bar`);
    }
  });
}

for (const set of ROD_SETS) {
  test(`${set.name}: automatic rods follow a step of 10%`, () => {
    const p = new Plant("power", set);
    p.turbine.ramp = FASTEST_RAMP;
    for (const load of [0.9, 1]) {
      p.setLoad(load);
      rodeThrough(p, watch(p, 5 * MINUTE));
      near(p.electricPower, load * RATED_ELECTRIC, 5, "electric power");
    }
  });
}

for (const set of ROD_SETS) {
  test(`${set.name}: a step from full to half load drops rods for half load, not for house load`, () => {
    const p = new Plant("power", set);
    p.turbine.ramp = FASTEST_RAMP;
    p.advance(10);
    p.setLoad(0.5);
    rodeThrough(p, watch(p, 10 * MINUTE));
    near(p.electricPower, 0.5 * RATED_ELECTRIC, 5, "electric power");
  });
}

for (const set of ROD_SETS) {
  test(`${set.name}: full load rejection: the plant powers itself and can return to the grid`, () => {
    const p = new Plant("power", set);
    p.advance(10);
    p.disconnectGrid();
    const seen = watch(p, 10 * MINUTE);
    rodeThrough(p, seen);
    assert.equal(p.turbine.tripped, false);
    assert.ok(seen.rpm < 1650, `${seen.rpm} rpm`);
    assert.equal(p.electricPower, HOUSE_LOAD);
    near(p.reactor.neutrons, 0.25, 0.02, "reactor power");
    for (let i = 0; i < 9000 && !p.turbine.inSync; i++) p.advance(0.1);
    p.connectGrid();
    p.setLoad(1);
    rodeThrough(p, watch(p, 40 * MINUTE));
    near(p.electricPower, RATED_ELECTRIC, 5, "electric power");
  });
}

for (const set of ROD_SETS) {
  test(`${set.name}: turbine trip from full power does not trip the reactor`, () => {
    const p = new Plant("power", set);
    p.advance(10);
    p.tripTurbine();
    rodeThrough(p, watch(p, 20 * MINUTE));
    near(p.reactor.neutrons, 0.25, 0.02, "reactor power");
  });
}

test("a turbine trip without condenser still trips the reactor", () => {
  const p = new Plant("power");
  p.advance(10);
  for (const pump of p.cooling.pumps) pump.on = false;
  p.advance(10 * MINUTE);
  assert.ok(p.turbine.tripped && p.reactor.scrammed);
});

for (const set of ROD_SETS) {
  for (const [name, pump, load] of [
    ["coolant", (p: Plant) => p.sgs[0].pump, 0.6],
    ["feedwater", (p: Plant) => p.feedPumps[0], 0.55],
  ] as const) {
    test(`${set.name}: losing one ${name} pump cuts the power instead of tripping the reactor, until the pump is back`, () => {
      const p = new Plant("power", set);
      p.advance(10);
      pump(p).on = false;
      const seen = watch(p, 15 * MINUTE);
      rodeThrough(p, seen);
      near(p.electricPower, load * RATED_ELECTRIC, 10, "electric power");
      pump(p).on = true;
      // The load comes back at the chosen rate, not in one step.
      p.advance(MINUTE);
      assert.ok(p.electricPower < (load + 0.08) * RATED_ELECTRIC, `${p.electricPower} MW after a minute`);
      rodeThrough(p, watch(p, 15 * MINUTE));
      near(p.electricPower, RATED_ELECTRIC, 5, "electric power");
    });
  }
}

test("a stuck rod does not block automatic control after a power limitation", () => {
  const p = new Plant("power");
  p.reactor.stuck = { bank: 1, rod: 0, time: HOUR };
  p.advance(10);
  p.disconnectGrid();
  p.advance(5 * MINUTE);
  assert.equal(p.reactor.partialTrip, false);
  near(p.reactor.neutrons, 0.25, 0.03, "reactor power");
});

test("a power limitation drops rods, but never pulls them out at that speed", () => {
  const p = new Plant("power");
  p.advance(10);
  p.disconnectGrid();
  for (let i = 0; i < 100 && !p.reactor.partialTrip; i++) p.advance(0.05);
  assert.ok(p.reactor.partialTrip);
  const before = p.reactor.bankPosition(0);
  p.setSequence(0);
  p.advance(1);
  assert.ok(before - p.reactor.bankPosition(0) < 0.004, "rods withdrawn too fast");
});

test("automatic rods do not keep up the power when nothing removes the heat", () => {
  const p = new Plant("power");
  p.autoProtection = false;
  p.advance(10);
  for (const sg of p.sgs) sg.steamValve.open = false;
  p.advance(5 * MINUTE);
  assert.ok(p.reactor.neutrons < 0.2, `reactor power ${p.reactor.neutrons}`);
});

test("losing two coolant pumps trips the reactor", () => {
  const p = new Plant("power");
  p.advance(10);
  p.sgs[0].pump.on = p.sgs[2].pump.on = false;
  p.advance(5);
  assert.ok(p.reactor.scrammed);
});

test("touching the rods takes them off automatic, and automatic needs a running reactor", () => {
  const p = new Plant("power");
  p.setRodTarget(0, 0.31);
  assert.equal(p.rodMode, "sequence");
  p.setRodMode("auto");
  assert.equal(p.rodMode, "auto");
  const cold = new Plant("standby");
  cold.setRodMode("auto");
  assert.equal(cold.rodMode, "sequence");
});
