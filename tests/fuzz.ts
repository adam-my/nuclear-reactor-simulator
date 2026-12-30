import assert from "node:assert/strict";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { Plant, SCENARIOS } from "../src/simulation/plant";
import { ROD_SETS } from "../src/simulation/reactor";
import { stateFunctions, strategy } from "../src/simulation/diagnosis";
import { guide } from "../src/simulation/guide";
import { FASTEST_RAMP } from "../src/simulation/turbine";

const RUNS_PER_BATCH = 12;

/** Presses random buttons on seeded plants and checks that the state stays physical. Each batch has its own seeds. */
export function fuzz(batch: number) {
  const first = batch * RUNS_PER_BATCH;
  // Small seeded generator (mulberry32), so that a failure can be repeated.
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let seed = first; seed < first + RUNS_PER_BATCH; seed++) {
    const rnd = random(seed);
    const p = new Plant(SCENARIOS[seed % SCENARIOS.length].id, ROD_SETS[seed % 3 === 0 ? 1 : 0]);
    p.autoProtection = rnd() < 0.5;
    p.rodMode = (["auto", "sequence", "bank"] as const)[Math.floor(rnd() * 3)];
    const pumps = [...p.sgs.map((sg) => sg.pump), ...p.feedPumps, ...p.cooling.pumps, p.auxCoolantPump, p.emergencyFeedPump, p.diesel, ...p.safeguards.pumps.map(({ pump }) => pump), p.containment.chrs];
    const valves = [...p.sgs.flatMap((sg) => [sg.feedValve, sg.steamValve]), p.dumpValve, p.reliefValve, p.bleedValve];
    const actions = [
      () => p.setRodTarget(Math.floor(rnd() * 5), rnd()),
      () => p.setLoad(rnd()),
      () => p.setOffsetControl(rnd() < 0.5),
      () => p.driveRods((["withdraw", "stop", "insert"] as const)[Math.floor(rnd() * 3)]),
      () => { p.turbine.ramp = [0.025 / 60, 0.1 / 60, FASTEST_RAMP][Math.floor(rnd() * 3)]; },
      () => p.setRodMode(rnd() < 0.7 ? "auto" : "bank"),
      () => { p.remoteDispatch = true; },
      () => { if (rnd() < 0.3) p.disconnectGrid(); },
      () => { pumps[Math.floor(rnd() * pumps.length)].on = rnd() < 0.5; },
      () => { valves[Math.floor(rnd() * valves.length)].open = rnd() < 0.5; },
      () => { p.boronMode = (["dilute", "hold", "borate", "auto"] as const)[Math.floor(rnd() * 4)]; },
      () => p.reset(),
      () => p.connectGrid(),
      () => { if (rnd() < 0.2) p.scram(); },
      () => { if (rnd() < 0.1) p.startLeak({ area: 10 ** (3 * rnd()), leg: rnd() < 0.5 ? "cold" : "hot" }); },
      () => { if (rnd() < 0.2) p.breakTube(Math.floor(rnd() * 4)); },
      () => p.setCooldown((["hold", "partial", "normal"] as const)[Math.floor(rnd() * 3)]),
      () => { if (rnd() < 0.2) p.startSafetyInjection(); },
      () => p.resetSafetyInjection(),
      () => p.setRhr(rnd() < 0.5),
      () => { p.turbine.primaryControl = rnd() < 0.7; },
      () => { p.turbine.secondaryControl = rnd() < 0.7; },
      () => { if (rnd() < 0.3) p.splitGrid(); },
      () => { if (rnd() < 0.3) p.loseOtherPlants(3000 * rnd()); },
      () => p.setIsolated(Math.floor(rnd() * 4), rnd() < 0.5),
    ];
    for (let i = 0; i < 60 && !p.meltdown; i++) {
      actions[Math.floor(rnd() * actions.length)]();
      p.advance(rnd() < 0.02 ? HOUR : rnd() * 2 * MINUTE);
      const z = p.pressurizer;
      const state = [p.hotLeg, p.coldLeg, z.pressure, z.level, z.steam, z.totalMass, p.reactor.fuelTemp, p.reactor.neutrons, p.reactor.axialOffset, p.reactor.xenon, p.reactor.boron, p.containment.pressure, p.safeguards.irwst, p.safeguards.irwstTemp, ...p.sgs.map((sg) => sg.temp)];
      const where = `seed ${seed}, ${p.time.toFixed(0)} s: ${state.map((v) => v.toPrecision(5)).join(" ")}`;
      assert.ok(state.every(Number.isFinite), where);
      assert.ok(p.reactor.shape.power.every((v) => v >= 0) && Math.abs(p.reactor.axialOffset) <= 1, where);
      assert.ok(p.reactor.rods.flat().every((v) => v >= 0 && v <= 1), where);
      assert.ok(z.pressure > 0 && z.pressure <= 176.01 && p.containment.pressure >= 0.99, where);
      assert.ok(p.reactor.boron >= 0 && p.reactor.boron < 11_200, where);
      assert.ok(Math.abs(p.grid.deviation) < 2.6 && Math.abs(p.grid.signal) <= 1, `${where} ${p.grid.deviation} Hz`);
      assert.ok(p.turbine.reference >= -1e-9 && p.turbine.reference <= 1 + 1e-9, `${where} load ${p.turbine.reference}`);
      stateFunctions(p);
      assert.ok(strategy(p).title && guide(p).steps.length, where);
      assert.ok(z.steam >= 0 && z.level >= 0 && z.level <= 1 && z.totalMass > 0, where);
    }
  }
}
