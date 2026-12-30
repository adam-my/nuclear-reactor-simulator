import { DAY, HOUR, MINUTE } from "./clock";

const SAMPLES = 360;

/** Time windows of the charts. Transients take minutes, xenon takes a day. */
export const RANGES = [
  { label: "6 min", span: 6 * MINUTE },
  { label: "1 h", span: HOUR },
  { label: "24 h", span: DAY },
];

/** Keeps the same number of samples for every range, so long ranges are coarser: 1 s, 10 s and 4 min. */
export class History<Sample extends { t: number }> {
  private tracks = RANGES.map(({ span }) => ({ interval: span / SAMPLES, next: 0, samples: [] as Sample[] }));

  record(t: number, take: () => Sample) {
    const due = this.tracks.filter((track) => t >= track.next);
    if (!due.length) return;
    const sample = take();
    for (const track of due) {
      track.next = t + track.interval;
      track.samples.push(sample);
      if (track.samples.length > SAMPLES + 1) track.samples.shift();
    }
  }

  get(range: number): readonly Sample[] {
    return this.tracks[range].samples;
  }
}
