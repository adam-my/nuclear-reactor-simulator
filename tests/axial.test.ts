import assert from "node:assert/strict";
import { test } from "node:test";
import { AxialShape, CORE_HEIGHT, offset, SLICES } from "../src/simulation/axial";
import { DAY, HOUR, MINUTE } from "../src/simulation/clock";
import { sequence, sequenceLength, sequencePosition } from "../src/simulation/control";
import { CORE_INLET, CORE_OUTLET, MEAN_COOLANT } from "../src/simulation/epr";
import { PEAK_POWER_LIMIT, Plant } from "../src/simulation/plant";
import { BLACK_RODS, FULL_POWER_RODS, GREY_RODS, Reactor, ROD_BANKS, ROD_SETS } from "../src/simulation/reactor";

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

const RATED = { temp: MEAN_COOLANT, rise: CORE_OUTLET - CORE_INLET, flow: 1, uncovered: 0, voids: 0 };

/** Lets the shape settle without moving anything else. */
function solved(local: Float64Array) {
  const shape = new AxialShape();
  for (let i = 0; i < 300; i++) shape.update(local);
  return shape;
}

test("a uniform core has the cosine shape and the leakage of diffusion theory", () => {
  const shape = solved(new Float64Array(SLICES).fill(500));
  const height = CORE_HEIGHT + 2 * 10; // cm, with the extrapolation at both ends
  const leakage = -1e5 * 60 * (Math.PI / height) ** 2;
  near(shape.leakage, leakage, 0.01 * -leakage, "leakage");
  near(shape.eigenvalue, 500 + shape.leakage, 1e-6, "eigenvalue");
  near(offset(shape.power), 0, 1e-9, "axial offset");
  const peak = (Math.PI * CORE_HEIGHT) / height / 2 / Math.sin((Math.PI * CORE_HEIGHT) / height / 2);
  near(shape.peak, peak, 0.01 * peak, "peak");
});

test("the axial solver finds the main shape from any start", () => {
  const local = new Float64Array(SLICES).map((_, i) => (i < 6 ? 900 : i > 14 ? -2000 : 0));
  const expected = solved(local);
  const shape = new AxialShape();
  shape.power.forEach((_, i) => { shape.power[i] = i > 14 ? 5 : 0.1; });
  for (let i = 0; i < 300; i++) shape.update(local);
  near(shape.eigenvalue, expected.eigenvalue, 1e-6, "eigenvalue");
  shape.power.forEach((p, i) => near(p, expected.power[i], 1e-6, `slice ${i}`));
});

test("the power shape at full power lies within the published range of an EPR cycle", () => {
  const reactor = new Reactor(FULL_POWER_RODS, GREY_RODS);
  // PCSR 4.3, figures 19 and 20: from -17% with a peak of 1.40 at the beginning of the first cycle to -3% with 1.33.
  assert.ok(reactor.axialOffset > -0.19 && reactor.axialOffset < -0.03, `axial offset ${reactor.axialOffset}`);
  assert.ok(reactor.shape.peak > 1.25 && reactor.shape.peak < 1.45, `peak ${reactor.shape.peak}`);
  assert.ok(reactor.peakLinearPower < PEAK_POWER_LIMIT, `${reactor.peakLinearPower} W/cm`);
});

test("rod banks: published number and total worth, all of it when fully inserted", () => {
  assert.equal(ROD_BANKS.reduce((n, b) => n + b.clusters, 0), 89);
  near(BLACK_RODS.bankWorth.reduce((a, b) => a + b, 0), 10930, 1e-6, "total worth");
  for (const set of ROD_SETS) {
    const reactor = new Reactor(FULL_POWER_RODS, set);
    reactor.scram();
    for (let i = 0; i < 200; i++) reactor.step(0.05, RATED);
    near(reactor.reactivity.rods, -set.bankWorth.reduce((a, b) => a + b, 0), 1e-6, "all rods in");
    ROD_BANKS.forEach((_, b) => near(reactor.bankWorth(b), set.bankWorth[b], 1e-6, `bank ${b}`));
  }
});

test("the contributions to the reactivity add up", () => {
  const p = new Plant("xenon");
  p.setLoad(0.6);
  for (let i = 0; i < 20; i++) {
    p.advance(MINUTE);
    const { excess, rods, boron, doppler, moderator, xenon, net } = p.reactor.reactivity;
    near(excess + rods + boron + doppler + moderator + xenon, net, 1e-6, "sum");
  }
});

test("banks move in sequence with an overlap of half a core", () => {
  assert.deepEqual(sequence(1.25, 5), [1, 0.75, 0.25, 0, 0]);
  assert.deepEqual(sequence(sequenceLength(5), 5), [1, 1, 1, 1, 1]);
  for (const x of [0, 0.3, 1.25, 2.9, 3]) near(sequencePosition(sequence(x, 5)), x, 1e-6, "position");
});

test("a xenon oscillation has the period of about 30 hours known from large PWRs, and dies out", () => {
  const reactor = new Reactor(FULL_POWER_RODS, GREY_RODS);
  reactor.tiltXenon(0.05, 0);
  const extremes: { t: number; value: number }[] = [];
  const dt = 0.5; // s. Xenon changes over hours, the fuel within seconds.
  let [before, last] = [0, 0];
  for (let t = 0; t < 2.5 * DAY; t += dt) {
    // A plant at constant power: boron takes the reactivity to where the power returns to 100%.
    reactor.boron += (reactor.reactivity.net + 200 * (reactor.neutrons - 1)) / 6;
    reactor.step(dt, RATED);
    near(reactor.neutrons, 1, 0.01, "power");
    const now = reactor.axialOffset - GREY_RODS.reference.offset;
    if (t > HOUR && (last - before) * (now - last) < 0) extremes.push({ t, value: last });
    [before, last] = [last, now];
  }
  assert.ok(extremes.length >= 3, `${extremes.length} extremes`);
  const [a, , c] = extremes;
  const hours = (c.t - a.t) / HOUR;
  assert.ok(hours > 25 && hours < 35, `period ${hours} h`);
  assert.ok(c.value * a.value > 0 && Math.abs(c.value) < 0.7 * Math.abs(a.value), `from ${a.value} to ${c.value}`);
});

test("too much power in one spot trips the reactor", () => {
  const p = new Plant("power");
  p.setRodMode("bank");
  p.boronMode = "hold";
  // Far more than any real swing, so protection waits until the fuel has settled.
  p.autoProtection = false;
  p.reactor.tiltXenon(1, 1);
  // The shape is the point here, so boron keeps the power near 100%.
  for (let i = 0; i < 60 / 0.05; i++) {
    p.reactor.boron += (p.reactor.reactivity.net + 200 * (p.reactor.neutrons - 1)) / 6;
    p.advance(0.05);
  }
  assert.ok(p.reactor.neutrons < 1.15, `power ${p.reactor.neutrons}`);
  p.autoProtection = true;
  p.advance(1);
  assert.ok(p.log.some((l) => l.text === "REACTOR TRIP: high linear power density."), p.log.map((l) => l.text).join("\n"));
});

test("above the operating limit, rods may not move the wrong way", () => {
  const reactor = new Reactor(FULL_POWER_RODS, GREY_RODS);
  reactor.blocked = "withdrawal";
  reactor.targets[0] = 0;
  reactor.targets[2] = 0.5;
  for (let i = 0; i < 200; i++) reactor.step(0.05, RATED);
  assert.equal(reactor.bankPosition(0), 0.45);
  assert.ok(reactor.bankPosition(2) > 0.1);
});
