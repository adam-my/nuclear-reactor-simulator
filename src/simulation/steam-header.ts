import { STEAM_PRESSURE } from "./epr";
import { NOMINAL_STEAM } from "./steam-generator";
import { clamp, sum } from "./util";

/** Pressure lost between a steam generator and the turbine at rated flow, bar. Assumption. */
const LINE_LOSS = 2;
const RATED_HEADER = STEAM_PRESSURE - LINE_LOSS;
/** The bypass is fully open this far above its setpoint, bar. */
const DUMP_RANGE = 6;

type Line = { pressure: number; valve: number; dry: boolean };

/**
 * The steam lines of all steam generators join before the turbine and the bypass. Check valves keep steam from
 * flowing back, so a steam generator that gets no heat stops delivering instead of being drained by the others.
 *
 * @param turbine capacity of the open turbine valves, kg/s at rated pressure
 * @param bypass capacity of the bypass valves when fully open, kg/s
 * @param dumpPressure pressure at which the bypass starts to open, bar
 */
export function steamFlows(lines: Line[], turbine: number, bypass: number, dumpPressure: number) {
  const highest = Math.max(...lines.map((l) => l.pressure));
  /** Steam arriving minus steam leaving, kg/s, and its slope. Falls steadily as the header pressure rises. */
  const surplus = (header: number) => {
    let balance = -(turbine * header) / RATED_HEADER;
    let slope = -turbine / RATED_HEADER;
    for (const l of lines) {
      if (l.dry || l.pressure <= header) continue;
      const conductance = (l.valve * NOMINAL_STEAM) / LINE_LOSS;
      balance += conductance * (l.pressure - header);
      slope -= conductance;
    }
    const opening = (header - dumpPressure) / DUMP_RANGE;
    balance -= bypass * clamp(opening);
    if (opening > 0 && opening < 1) slope -= bypass / DUMP_RANGE;
    return { balance, slope };
  };

  // The header settles where as much steam arrives as leaves. The balance is made of straight pieces, so Newton's method
  // is exact once it reaches the right one. Bisection keeps it from jumping between pieces.
  let [low, high] = [0, highest];
  let header = highest;
  for (let i = 0; i < 60 && high - low > 1e-9; i++) {
    const { balance, slope } = surplus(header);
    if (Math.abs(balance) < 1e-9) break;
    if (balance > 0) low = header;
    else high = header;
    const next = slope < 0 ? header - balance / slope : low;
    header = next > low && next < high ? next : (low + high) / 2;
  }
  const flows = lines.map((l) => (l.dry ? 0 : (l.valve * NOMINAL_STEAM * Math.max(0, l.pressure - header)) / LINE_LOSS));
  const total = sum(flows);
  // With all valves shut the header keeps its steam, so there is pressure to open against.
  const toTurbine = (turbine * header) / RATED_HEADER;
  const wanted = toTurbine + bypass * clamp((header - dumpPressure) / DUMP_RANGE);
  const turbineFlow = wanted > 0 ? (total * toTurbine) / wanted : 0;
  return { flows, turbineFlow, bypassFlow: Math.max(0, total - turbineFlow), drive: header / RATED_HEADER };
}
