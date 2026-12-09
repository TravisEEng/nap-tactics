// Seeded, serializable RNG (mulberry32). The state lives in GameState.rngState
// so the same (state, action) always produces the same result.

export type Rng = {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max], inclusive. */
  int(min: number, max: number): number;
  /** Float in [0, 100), for percentage rolls. */
  percent(): number;
  pick<T>(items: readonly T[]): T;
};

export function createRng(holder: { rngState: number }): Rng {
  const next = () => {
    holder.rngState = (holder.rngState + 0x6d2b79f5) | 0;
    let t = holder.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    percent: () => next() * 100,
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}
