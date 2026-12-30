/**
 * Power shape over the height of the core: one-group diffusion in one dimension.
 *
 *   M² φ'' + ρ(z) φ = λ φ,   φ = 0 a little outside both ends of the fuel
 *
 * φ is the neutron flux, taken as proportional to the power, and ρ(z) the reactivity that each slice would have on its
 * own. The largest eigenvalue λ is the reactivity of the whole core, and its eigenvector is the power shape. The
 * shape is assumed to settle at once, because neutrons cross the core in milliseconds.
 */

/** Slices of the core, counted from the bottom. An even number, so that the two halves can be compared. */
export const SLICES = 20;
export const CORE_HEIGHT = 420; // cm of fuel [T1391]

/** Migration area: how far neutrons spread. Typical of a hot PWR core, no published EPR value found. */
const MIGRATION_AREA = 60; // cm2
/** The water above and below reflects neutrons, as if the flux fell to zero this far outside the fuel. Assumption. */
const EXTRAPOLATION = 10; // cm

const SLICE = CORE_HEIGHT / SLICES; // cm
const PCM = 1e5;
const COUPLING = (PCM * MIGRATION_AREA) / SLICE ** 2; // pcm, between neighbouring slices
const EDGE_LOSS = (PCM * MIGRATION_AREA) / (SLICE * (SLICE / 2 + EXTRAPOLATION)); // pcm, out of the first and last slice
/** How far above the last eigenvalue the solver aims, pcm. Small compared to the ~900 pcm to the next shape. */
const SHIFT = 300;

/** Fraction of slice `i` that a rod covers which is inserted from the top to `insertion`, 0..1. */
export function covered(i: number, insertion: number) {
  return Math.max(0, Math.min(1, i + 1 - (1 - insertion) * SLICES));
}

/** Difference between the upper and the lower half, relative to the total. For power, this is the axial offset. */
export function offset(profile: ArrayLike<number>) {
  let [lower, upper] = [0, 0];
  for (let i = 0; i < SLICES / 2; i++) {
    lower += profile[i];
    upper += profile[i + SLICES / 2];
  }
  return (upper - lower) / (upper + lower);
}

export class AxialShape {
  /** Power of each slice relative to the average, so the mean is 1. */
  readonly power = new Float64Array(SLICES).fill(1);
  /** How much the reactivity of each slice counts for the whole core: φ², with a sum of 1. */
  readonly weight = new Float64Array(SLICES).fill(1 / SLICES);
  /** Highest value of `power`, and the slice where it is. */
  peak = 1;
  peakSlice = 0;
  /** Reactivity lost by neutrons that leave the core, pcm (negative). */
  leakage = 0;
  /** Reactivity of the whole core, pcm. */
  eigenvalue = 0;

  private readonly factor = new Float64Array(SLICES);
  private readonly next = new Float64Array(SLICES);

  /**
   * One step of inverse iteration, starting from the present shape. Because the shape changes slowly, one step per time
   * step follows it closely. @param local reactivity of each slice on its own, pcm
   */
  update(local: Float64Array) {
    // A shift below the eigenvalue would converge to a shape with negative flux. The solver notices, and aims higher.
    for (let shift = SHIFT; !this.solve(local, this.eigenvalue + shift); shift *= 2) {
      if (!Number.isFinite(shift)) throw new Error("Axial power shape: no solution, the reactivity is not a finite number.");
    }
    const { power, weight, next } = this;
    let [total, squares] = [0, 0];
    for (let i = 0; i < SLICES; i++) {
      total += next[i];
      squares += next[i] * next[i];
    }
    this.peak = 0;
    for (let i = 0; i < SLICES; i++) {
      power[i] = (next[i] * SLICES) / total;
      weight[i] = (next[i] * next[i]) / squares;
      if (power[i] > this.peak) {
        this.peak = power[i];
        this.peakSlice = i;
      }
    }
    let lost = EDGE_LOSS * (next[0] ** 2 + next[SLICES - 1] ** 2);
    for (let i = 1; i < SLICES; i++) lost += COUPLING * (next[i] - next[i - 1]) ** 2;
    this.leakage = -lost / squares;
    // Rayleigh quotient: the error is the square of the error of the shape.
    this.eigenvalue = this.leakage + this.average(local);
  }

  /** Average over the core with the weight that counts for reactivity. */
  average(profile: Float64Array) {
    let result = 0;
    for (let i = 0; i < SLICES; i++) result += this.weight[i] * profile[i];
    return result;
  }

  /** Solves (shift - A) next = power for the tridiagonal operator A. @returns false if the shift is too low */
  private solve(local: Float64Array, shift: number) {
    const { power, factor, next } = this;
    for (let i = 0; i < SLICES; i++) {
      const below = i > 0 ? COUPLING : EDGE_LOSS;
      const above = i < SLICES - 1 ? COUPLING : EDGE_LOSS;
      const pivot = shift - local[i] + below + above - (i > 0 ? COUPLING * factor[i - 1] : 0);
      if (!(pivot > 0)) return false;
      factor[i] = COUPLING / pivot;
      next[i] = (power[i] + (i > 0 ? COUPLING * next[i - 1] : 0)) / pivot;
    }
    for (let i = SLICES - 2; i >= 0; i--) next[i] += factor[i] * next[i + 1];
    return true;
  }
}
