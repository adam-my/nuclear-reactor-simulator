import assert from "node:assert/strict";
import { test } from "node:test";
import { strategy } from "../src/simulation/diagnosis";
import { tubeSteps } from "../src/simulation/guide";
import { tubeLeak } from "../src/simulation/leak";
import { Plant } from "../src/simulation/plant";

const near = (value: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} +- ${tolerance}`);

test("tube leak flows towards the lower pressure and stops when both are equal", () => {
  near(tubeLeak(1, 155, 77.2), 28, 0.01, "PCSR 14.4, one tube at full power, kg/s");
  assert.equal(tubeLeak(1, 90, 90), 0);
  assert.ok(tubeLeak(1, 60, 90) < 0);
});

test("a broken tube empties the pressurizer slowly and does not trip the reactor within 50 minutes", () => {
  const p = new Plant("power");
  p.advance(10);
  p.breakTube(1);
  while (!p.letdownIsolated) p.advance(1);
  near(p.time - 10, 1095, 120, "letdown isolation [PCSR 14.4], s");
  p.advance(3000 - p.time);
  assert.ok(!p.reactor.scrammed && p.isContaminated(p.sgs[1]) && !p.isContaminated(p.sgs[0]));
  assert.equal(strategy(p).title, "Plant shutdown");
});

test("tube rupture scenario: the guide leads to cold shutdown without a release", () => {
  const p = new Plant("tube");
  const done = () => tubeSteps(p).map((s) => s.done);
  const check = (step: number) => assert.ok(done()[step], `step ${step + 1} at ${p.time} s: ${done()}`);
  while (!p.sgs.some((sg) => p.isContaminated(sg))) p.advance(1);
  assert.ok(p.time < 60);
  p.scram();
  check(0);
  p.setIsolated(p.sgs.findIndex((sg) => p.isContaminated(sg)), true);
  check(1);
  p.setCooldown("partial");
  while (!p.partialCooldownDone) p.advance(5);
  p.setCooldown("normal");
  while (!done()[2] && p.time < 3600) p.advance(5);
  check(2);
  while ((p.saturationMargin < 20 || p.pressurizer.level < 0.2) && p.time < 2 * 3600) p.advance(5);
  p.resetSafetyInjection();
  for (const pump of [...p.safeguards.mhsi, ...p.safeguards.lhsi]) pump.on = false;
  p.advance(1);
  check(3);
  while ((p.pressurizer.pressure > 30 || p.hotLeg > 453) && p.time < 5 * 3600) p.advance(10);
  p.setRhr(true);
  p.advance(1);
  check(4);
  while (!done()[5] && p.time < 8 * 3600) p.advance(10);
  check(5);
  const leaking = p.sgs.find((sg) => sg.tubes > 0)!;
  assert.ok(leaking.released < 5000, `released ${leaking.released} kg`);
  assert.ok(p.reactor.reactivity.net < -500, `${p.reactor.reactivity.net} pcm`);
});

test("nobody isolates the leaking steam generator: the protection system does before it overflows", () => {
  const p = new Plant("power");
  p.breakTube(0);
  p.advance(600);
  p.scram();
  p.startSafetyInjection();
  let highest = 0;
  while (p.time < 5 * 3600) {
    p.advance(10);
    highest = Math.max(highest, p.sgs[0].level);
  }
  assert.ok(p.sgs[0].isolated && highest < 1, `level ${highest}`);
  assert.ok(Math.abs(p.sgs[0].leak) < 2, `leak ${p.sgs[0].leak} kg/s`);
});
