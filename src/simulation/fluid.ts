import { approach, lag } from "./util";

/**
 * A pump. Flow is a fraction of nominal: it spins up under power and coasts
 * down on its flywheel when it is switched off or loses its power supply.
 */
export class Pump {
  on: boolean;
  speed: number;
  /** Seconds of repair work left (0 = healthy). */
  fault = 0;
  powered = true;

  constructor(on: boolean, private coastTime = 3, private startTime = 2) {
    this.on = on;
    this.speed = on ? 1 : 0;
  }

  get running() {
    return this.speed > 0.5;
  }

  step(dt: number, powered: boolean) {
    this.powered = powered;
    const drive = this.on && powered && this.fault <= 0;
    this.speed = lag(this.speed, drive ? 1 : 0, drive ? this.startTime : this.coastTime, dt);
    if (!drive && this.speed < 0.001) this.speed = 0;
  }
}

export class Valve {
  position: number;

  constructor(public open: boolean, private strokeTime = 3) {
    this.position = open ? 1 : 0;
  }

  step(dt: number) {
    this.position = approach(this.position, this.open ? 1 : 0, dt / this.strokeTime);
  }
}
