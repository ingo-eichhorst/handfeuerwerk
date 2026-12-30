// Waits until a gesture is held still and then names the symbol that fitted best
// over the whole time, so a single misread frame does not decide.
import { describeHands, palmSize } from './features.js';
import { bestSymbol, gestureCosts } from './match.js';

const HOLD_MS = 1400;
const LOST_MS = 300; // the detector may drop a hand this long
const MAX_STEP_MS = 100; // a stalled page must not pass for a steady hand
const STILL = 0.35; // allowed drift from the first frame, in palm lengths

const drift = (a, b) =>
  a.points.reduce((s, p, i) => s + Math.hypot(p.x - b.points[i].x, p.y - b.points[i].y), 0) / 21 / palmSize(a.points);

function sameAs(anchor, hands) {
  if (anchor.length !== hands.length) return false;
  const orders = hands.length === 2 ? [hands, [hands[1], hands[0]]] : [hands];
  return orders.some((order) => order.every((h, i) => drift(anchor[i], h) < STILL));
}

export class Hold {
  reset() {
    this.anchor = null;
  }

  update(hands, now) {
    if (this.anchor && !sameAs(this.anchor, hands) && now - this.seen > LOST_MS) this.reset();
    if (!hands.length || (this.anchor && !sameAs(this.anchor, hands))) {
      return { progress: this.anchor ? this.progress : 0, symbol: null };
    }

    const costs = gestureCosts(describeHands(hands));
    if (!this.anchor) {
      this.anchor = hands;
      this.held = 0;
      this.costs = costs;
    } else {
      this.costs = this.costs.map((c, i) => c + costs[i]);
      this.held += Math.min(MAX_STEP_MS, now - this.seen);
    }
    this.seen = now;
    this.progress = Math.min(1, this.held / HOLD_MS);
    return { progress: this.progress, symbol: this.progress === 1 ? bestSymbol(this.costs) : null };
  }
}
