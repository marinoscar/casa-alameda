// Random numbers that are the same on every run. Each stream has its own name, for
// example a day and a shop, so what one part of the simulation draws never moves
// what another part gets.

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export class Random {
  constructor(name) {
    this.a = hash(name);
    this.b = hash(`${name}#`);
    this.c = 0x9e3779b9;
    this.d = 1;
    for (let i = 0; i < 12; i += 1) this.next();
  }

  /** From 0 to 1, without 1. */
  next() {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = ((this.c << 21) | (this.c >>> 11)) + t | 0;
    return (t >>> 0) / 4294967296;
  }

  chance(p) { return this.next() < p; }
  between(low, high) { return low + (high - low) * this.next(); }
  /** A whole number, both ends included. */
  whole(low, high) { return low + Math.floor(this.next() * (high - low + 1)); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  /** Bell curve, never further than three deviations. */
  normal(mean, deviation) {
    const z = Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185307 * this.next());
    return mean + deviation * Math.max(-3, Math.min(3, z));
  }
  /** Waiting time with this mean. */
  wait(mean) { return -Math.log(1 - this.next()) * mean; }
  count(mean) {
    if (mean <= 0) return 0;
    if (mean > 40) return Math.max(0, Math.round(this.normal(mean, Math.sqrt(mean))));
    const limit = Math.exp(-mean);
    let n = 0;
    for (let p = this.next(); p > limit; p *= this.next()) n += 1;
    return n;
  }
  /** Position in a list of running totals. */
  index(totals) {
    const x = this.next() * totals[totals.length - 1];
    let low = 0;
    let high = totals.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (totals[middle] > x) high = middle; else low = middle + 1;
    }
    return low;
  }
}

export function totalsOf(weights) {
  let sum = 0;
  return weights.map((w) => (sum += w));
}
