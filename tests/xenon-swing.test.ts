import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, MINUTE } from "../src/simulation/clock";
import { PEAK_POWER_LIMIT, Plant } from "../src/simulation/plant";

test("automatic control keeps the axial offset in its band through a night at half load", () => {
  const p = new Plant("power");
  p.setLoad(0.5);
  p.advance(8 * HOUR);
  p.setLoad(1);
  p.advance(DAY);
  assert.equal(p.outOfBand, 0);
  assert.equal(p.reactor.scrammed, false);
});

test("the xenon swing: left alone it reaches the operating limit, without tripping the reactor", () => {
  const p = new Plant("xenon");
  let peak = 0;
  for (let i = 0; i < 40 * 60; i++) {
    p.advance(MINUTE);
    peak = Math.max(peak, p.reactor.peakLinearPower);
  }
  assert.ok(p.outOfBand > 10 * HOUR, `${p.outOfBand} s outside the band`);
  assert.ok(peak > PEAK_POWER_LIMIT, `${peak} W/cm`);
  assert.equal(p.reactor.scrammed, false, p.log.map((l) => l.text).join("\n"));
});
