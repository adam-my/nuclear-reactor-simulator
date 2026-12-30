import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, MINUTE } from "../src/simulation/clock";
import { type Mission, MISSIONS, temperatureError, Training } from "../src/simulation/missions";
import { Plant } from "../src/simulation/plant";

const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;

/** Plays a mission the way the texts say. */
class Player {
  readonly plant: Plant;
  readonly training: Training;
  display = "Overview";

  constructor(m: Mission) {
    this.plant = new Plant(m.scenario);
    m.setup?.(this.plant);
    this.training = new Training(m);
  }

  look() {
    this.training.observe(this.plant, { display: this.display });
  }

  /** Reads or answers, and goes on. */
  next(title: string, right = true) {
    const { training: t } = this;
    assert.equal(t.task.title, title);
    if (t.task.kind === "ask") t.answer(right ? t.task.answer : 1 - t.task.answer);
    t.next();
  }

  /** Does what the task asks for, and then waits. @param meanwhile what the player does every 5 s */
  do(title: string, action: (p: Plant) => void, limit: number, meanwhile: (p: Plant) => void = () => {}) {
    const { training: t, plant: p } = this;
    assert.equal(t.task.title, title);
    action(p);
    for (const end = p.time + limit; !t.explaining && !t.over && p.time <= end;) {
      this.look();
      if (!t.explaining) p.advance(0.5);
      if (Math.floor(p.time * 2) % 10 === 0) meanwhile(p);
    }
    assert.ok(t.explaining, `"${title}" not done: ${t.failure ?? p.log.slice(-3).map((l) => l.text).join(" ")}`);
    t.next();
  }

  finish(stars: number) {
    const { training: t } = this;
    assert.ok(t.finished);
    assert.equal(t.stars, stars, `lost ${t.lost}`);
  }
}

/** Moves the rods against the temperature error, a little at a time. */
const steer = (p: Plant) => p.setRodTarget(0, p.rodDemand[0] + 0.01 * temperatureError(p));

test("first shift: following the texts earns three stars", () => {
  const run = new Player(mission("first-shift"));
  run.next("Welcome, operator");
  run.next("Where does it go?");
  run.do("Follow the heat", () => { run.display = "Flow"; }, 1);
  run.do("Ease off", (p) => p.setLoad(0.8), 1);
  run.do("Speed up time", () => {}, 6 * MINUTE);
  run.next("Think ahead");
  run.do("Meet the demand", (p) => p.setLoad(p.demand / 1770), 10 * MINUTE);
  run.finish(3);
});

test("hands on the rods: following the texts earns three stars", () => {
  const run = new Player(mission("by-hand"));
  run.do("Take over", (p) => p.setRodMode("sequence"), 1);
  run.do("Push the rods in", (p) => p.setRodTarget(0, 0.7), 1);
  run.next("Predict it");
  run.do("See for yourself", () => {}, 10 * MINUTE);
  let turns = 0;
  run.do("Bring it back", (p) => p.setRodTarget(0, 0.5), HOUR, (p) => { if (++turns % 12 === 0) steer(p); });
  run.do("Now with a moving target", (p) => p.setLoad(0.9), HOUR, (p) => { if (++turns % 6 === 0) steer(p); });
  run.do("Hand it back", (p) => p.setRodMode("auto"), 1);
  run.finish(3);
});

test("wake the reactor: following the texts earns three stars", () => {
  const run = new Player(mission("startup"));
  run.next("How do you light it?");
  run.do("Pull the rods", (p) => p.setRodTarget(2, 0.5), 1);
  run.do("Wait for criticality", () => {}, 20 * MINUTE);
  run.do("Raise the power", (p) => p.setRodTarget(2, 0.3), 10 * MINUTE);
  run.do("Let the computer hold it", (p) => p.setRodMode("auto"), 1);
  run.do("Spin the turbine", (p) => p.setLoad(0.3), HOUR);
  run.do("Catch the wave", () => {}, HOUR, (p) => { if (Math.abs(p.turbine.phase) < 8) p.connectGrid(); });
  run.do("Light up the cities", (p) => { p.remoteDispatch = true; }, HOUR);
  run.finish(3);
});

test("the lines go down: following the texts earns three stars", () => {
  const run = new Player(mission("lost-grid"));
  run.next("Think first");
  run.do("Cut the line", (p) => p.disconnectGrid(), 1);
  run.plant.advance(5);
  run.do("Read the alarms", (p) => p.silence("all"), 1);
  run.do("Where does the steam go?", () => { run.display = "Flow"; }, 1);
  run.do("Let it settle", () => {}, 20 * MINUTE);
  run.do("The line is back", () => {}, HOUR, (p) => { if (Math.abs(p.turbine.phase) < 8) p.connectGrid(); });
  run.do("Back to work", (p) => { p.remoteDispatch = true; }, HOUR);
  run.finish(3);
});

test("lights out: following the texts earns three stars", () => {
  const run = new Player(mission("blackout"));
  run.do("Something is wrong", () => {}, MINUTE);
  run.next("Is it safe now?");
  run.do("Get power", (p) => p.switchPump(p.diesel, "EDG", true), MINUTE);
  run.do("Give it water", (p) => { p.switchPump(p.emergencyFeedPump, "EFWP", true); p.switchPump(p.auxCoolantPump, "ACP", true); }, MINUTE);
  run.do("Hold out", () => {}, 9 * HOUR);
  run.finish(3);
});

test("lights out: doing nothing ends the mission with damaged fuel", () => {
  const run = new Player(mission("blackout"));
  while (!run.training.over && run.plant.time < 9 * HOUR) {
    run.plant.advance(10);
    run.look();
  }
  assert.match(run.training.failure ?? "", /fuel is damaged/);
  assert.equal(run.training.stars, 0);
});

test("wrong answers and slowness cost stars, a trip ends the mission", () => {
  const run = new Player(mission("first-shift"));
  run.next("Welcome, operator");
  run.next("Where does it go?", false);
  assert.equal(run.training.mistakes, 1);
  run.look();
  run.plant.advance(26 * MINUTE);
  run.look();
  assert.deepEqual(run.training.lost, [true, true]);
  run.plant.scram();
  run.look();
  assert.match(run.training.failure ?? "", /^REACTOR TRIP: /);
  run.next("Follow the heat");
  assert.equal(run.training.index, 2, "nothing goes on after the end");
});

test("tasks: every control they point at works in that mission, and the texts fit", () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const { id, controls, tasks } of MISSIONS) {
    for (const t of tasks) {
      const locked = t.spot.filter((s) => !["mwe", "mwth", "tavg", "alarms"].includes(s) && !(controls as readonly string[]).includes(s));
      assert.deepEqual(locked, [], `${id}: ${t.title}`);
      assert.ok(t.text.length <= (t.kind === "ask" ? 150 : 190), `${id}: ${t.title}: ${t.text.length} characters`);
      if (t.kind !== "read") assert.ok(t.why.length <= 230, `${id}: ${t.title}: why has ${t.why.length} characters`);
    }
  }
});
