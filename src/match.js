// Nearest-neighbour matching: how far is the shown gesture from each symbol's gesture?
import { SYMBOLS } from './symbols.js';

const EXTENSION = { 0: 0, h: 0.5, 1: 1 };
const D = Math.SQRT1_2;
const DIRECTIONS = {
  up: [0, 1], down: [0, -1], in: [1, 0], out: [-1, 0], side: [1, 0],
  upin: [D, D], upout: [-D, D], downin: [D, -D], downout: [-D, -D],
};
const SPREADS = { 0: [0, 0, 0], 1: [1, 1, 1], vulkan: [0, 1, 0] };
const TOUCHES = ['thumb', 'index', 'middle', 'pinky', 'wrist', 'frame'];
// Price for a trait a gesture leaves open, so that a gesture which names it and fits wins.
const OPEN = 0.05;

// inward: screen direction towards the other hand (0 for a single hand).
function handCost(spec, hand, inward) {
  let cost = 0;
  hand.fingers.forEach((e, i) => {
    cost += (i === 0 ? 0.8 : 1.2) * (e - EXTENSION[spec.fingers[i]]) ** 2;
  });

  const [dx, dy] = DIRECTIONS[spec.dir];
  const x = spec.dir === 'side' || !inward ? Math.abs(hand.dir.x) : hand.dir.x * inward;
  cost += 1.4 * (1 - (x * dx + hand.dir.y * dy));

  if (spec.spread === undefined) cost += OPEN;
  else {
    const seen = hand.spread.flatMap((s, i) => (s === null ? [] : [(s - SPREADS[spec.spread][i]) ** 2]));
    if (seen.length) cost += (0.6 * seen.reduce((a, b) => a + b)) / seen.length;
  }

  cost += spec.palm ? 0.15 * (hand.palm - spec.palm) ** 2 : OPEN;
  cost += spec.thumb ? 0.6 * (1 - hand.thumbDir.y * (spec.thumb === 'up' ? 1 : -1)) : OPEN;
  cost += 1.2 * (hand.cross - (spec.cross ? 1 : 0)) ** 2;
  hand.pinch.forEach((p, i) => {
    cost += 0.6 * (p - (spec.pinch?.includes(i + 1) ? 1 : 0)) ** 2;
  });
  return cost;
}

function pairCost(gesture, a, b, rel, inward) {
  let cost = handCost(gesture.hands[0], a, inward) + handCost(gesture.hands[1], b, -inward);
  cost += gesture.gap === undefined ? OPEN : 0.2 * (rel.gap - gesture.gap) ** 2;
  cost += 0.5 * (rel.above - (gesture.above ? 1 : 0)) ** 2;
  cost += 0.8 * (rel.cross - (gesture.cross ? 1 : 0)) ** 2;
  for (const t of TOUCHES) cost += 0.5 * (rel.touch[t] - (gesture.touch?.includes(t) ? 1 : 0)) ** 2;
  return cost;
}

// One cost per symbol, in SYMBOLS order; Infinity when the number of hands differs.
export function gestureCosts({ hands, relation }) {
  return SYMBOLS.map(({ geste }) => {
    if (geste.hands.length !== hands.length) return Infinity;
    if (hands.length === 1) return handCost(geste.hands[0], hands[0], 0);
    const [a, b] = hands;
    return Math.min(
      pairCost(geste, a, b, relation, 1),
      pairCost(geste, b, a, { ...relation, above: -relation.above }, -1),
    );
  });
}

export const bestSymbol = (costs) => SYMBOLS[costs.indexOf(Math.min(...costs))];
