// Exact sliding order statistics for finite camera measurements. Keep a circular
// history to identify the outgoing sample and a sorted copy to read any rank.
export class SampleWindow {
  constructor(capacity) {
    this.history = new Float64Array(capacity);
    this.sorted = new Float64Array(capacity);
    this.clear();
  }
  clear() { this.length = this.next = 0; }
  lowerBound(value) {
    let lo = 0, hi = this.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.sorted[mid] < value) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  push(value) {
    if (!Number.isFinite(value)) return;
    if (this.length === this.history.length) {
      const old = this.lowerBound(this.history[this.next]);
      this.sorted.copyWithin(old, old + 1);
      this.length--;
    }
    const i = this.lowerBound(value);
    this.sorted.copyWithin(i + 1, i, this.length);
    this.sorted[i] = value;
    this.length++;
    this.history[this.next] = value;
    this.next = (this.next + 1) % this.history.length;
  }
  rank(q = 0.5) {
    return this.sorted[Math.min(this.length - 1, Math.floor(q * this.length))];
  }
}

export class GuardWindow {
  constructor(size) {
    this.axes = [new SampleWindow(size), new SampleWindow(size), new SampleWindow(size)];
  }
  push(point) {
    for (let i = 0; i < 3; i++) this.axes[i].push(point[i]);
  }
  get length() { return this.axes[0].length; }
  median() { return this.axes.map(axis => axis.rank()); }
}
