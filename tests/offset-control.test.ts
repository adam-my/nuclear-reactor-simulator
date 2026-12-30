import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { OFFSET_BAND } from "../src/simulation/control";
import { Plant } from "../src/simulation/plant";

for (const hand of [true, false]) {
  test(`the xenon swing: ${hand ? "an operator who corrects P3 every half hour" : "automatic control"} steadies the core`, () => {
    const p = new Plant("xenon");
    if (!hand) p.setOffsetControl(true);
    let bank = p.reactor.targets[2];
    for (let i = 0; i < 48; i++) {
      if (hand) {
        bank = Math.min(1, Math.max(0, bank + Math.max(-0.1, Math.min(0.1, 2 * p.offsetError))));
        p.setRodTarget(2, bank);
        assert.ok(Math.abs(p.rodDemand[2] - bank) < 1e-9, "the slider stays where the operator put it");
        assert.equal(p.rodMode, "auto");
      }
      p.advance(30 * MINUTE);
      assert.ok(Math.abs(p.offsetError) < OFFSET_BAND, `${100 * p.offsetError}% off after ${p.time / HOUR} h`);
    }
    assert.equal(p.reactor.scrammed, false);
  });
}
