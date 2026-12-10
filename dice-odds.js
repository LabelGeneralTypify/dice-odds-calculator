// dice-odds.js: exact dice probabilities by convolution, plus roll-under dice math.
// Plain ES module with no dependencies. Works in Node 18+ and in any modern browser.
// All counts are BigInt, so results are exact fractions however many dice you roll.

export const LIMITS = { maxDice: 1000, maxSides: 10000, maxSpan: 2000000 };

const gcd = (a, b) => {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
};

function reduce(num, den) {
  const g = gcd(num, den) || 1n;
  return [num / g, den / g];
}

// num / den as a JavaScript number, even when both are far beyond 2^1024.
export function ratio(num, den) {
  if (num === 0n) return 0;
  const shift = BigInt(Math.max(0, den.toString(2).length - 1000));
  return Number(num >> shift) / Number(den >> shift);
}

// "3d6", "2d6+1d8-1", "d20+5", "4d6-2", "1d100".
export function parse(notation) {
  const text = String(notation).replace(/\s+/g, "").toLowerCase();
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(text)) {
    throw new Error(`Cannot read "${notation}". Use dice notation such as 3d6 or 2d6+1d8-1.`);
  }
  const groups = [];
  let modifier = 0;
  for (const [, sign, term] of text.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const s = sign === "-" ? -1 : 1;
    if (term.includes("d")) {
      if (s < 0) throw new Error("Subtracting dice is not supported.");
      const [c, sides] = term.split("d");
      const count = c === "" ? 1 : Number(c);
      groups.push({ count, sides: Number(sides) });
    } else {
      modifier += s * Number(term);
    }
  }
  if (!groups.length) throw new Error("Add at least one die, for example 1d6.");
  return { groups, modifier };
}

function normalize(spec) {
  const s = typeof spec === "string" ? parse(spec) : spec;
  const dice = s.groups.reduce((t, g) => t + g.count, 0);
  if (dice < 1 || dice > LIMITS.maxDice) throw new Error(`Use 1 to ${LIMITS.maxDice} dice in total.`);
  for (const g of s.groups) {
    if (!Number.isInteger(g.count) || g.count < 0) throw new Error("Dice counts must be whole numbers.");
    if (!Number.isInteger(g.sides) || g.sides < 2 || g.sides > LIMITS.maxSides) {
      throw new Error(`Dice need 2 to ${LIMITS.maxSides} sides.`);
    }
  }
  const span = s.groups.reduce((t, g) => t + g.count * (g.sides - 1), 0);
  if (span > LIMITS.maxSpan) throw new Error("Too many possible totals for one calculation.");
  return { groups: s.groups, modifier: s.modifier || 0 };
}

// Adds one die with faces 1..sides to a count array. A running window sum keeps it O(length).
function addDie(counts, sides) {
  const out = new Array(counts.length + sides - 1).fill(0n);
  let window = 0n;
  for (let i = 0; i < out.length; i++) {
    if (i < counts.length) window += counts[i];
    if (i - sides >= 0) window -= counts[i - sides];
    out[i] = window;
  }
  return out;
}

// Exact distribution of the total. counts[i] is the number of ways to roll min + i.
export function distribution(spec) {
  const { groups, modifier } = normalize(spec);
  let counts = [1n];
  let min = modifier;
  let total = 1n;
  for (const g of groups) {
    for (let k = 0; k < g.count; k++) {
      counts = addDie(counts, g.sides);
      min += 1;
      total *= BigInt(g.sides);
    }
  }
  return { min, max: min + counts.length - 1, total, counts };
}

const TESTS = {
  "=": (x, a) => x === a,
  ">=": (x, a) => x >= a,
  "<=": (x, a) => x <= a,
  ">": (x, a) => x > a,
  "<": (x, a) => x < a,
  between: (x, a, b) => x >= a && x <= b,
};

// Turns a count of winning outcomes into the forms people ask for.
export function describe(num, den) {
  const [n, d] = reduce(num, den);
  const p = ratio(n, d);
  return {
    num: n,
    den: d,
    fraction: `${n}/${d}`,
    probability: p,
    percent: p * 100,
    oneIn: p > 0 ? 1 / p : Infinity,
    oddsAgainst: n > 0n ? `${d - n}:${n}` : "no chance",
  };
}

// probability("2d6", ">=", 9) or probability("3d6", "between", 9, 12).
export function probability(spec, op, a, b = a) {
  const test = TESTS[op];
  if (!test) throw new Error(`Unknown comparison "${op}". Use = >= <= > < or between.`);
  const dist = typeof spec === "object" && spec.counts ? spec : distribution(spec);
  let win = 0n;
  dist.counts.forEach((c, i) => {
    if (test(dist.min + i, a, b)) win += c;
  });
  return describe(win, dist.total);
}

// Mean, standard deviation and most likely totals.
export function stats(spec) {
  const dist = typeof spec === "object" && spec.counts ? spec : distribution(spec);
  let s1 = 0n;
  let s2 = 0n;
  let best = 0n;
  dist.counts.forEach((c, i) => {
    const x = BigInt(dist.min + i);
    s1 += c * x;
    s2 += c * x * x;
    if (c > best) best = c;
  });
  const mean = ratio(s1, dist.total);
  const variance = ratio(s2 * dist.total - s1 * s1, dist.total * dist.total);
  const modes = [];
  dist.counts.forEach((c, i) => c === best && modes.push(dist.min + i));
  return { mean, sd: Math.sqrt(variance), modes, modeChance: describe(best, dist.total) };
}

const binom = (n, k) => {
  let r = 1n;
  for (let i = 1n; i <= BigInt(k); i++) r = (r * (BigInt(n) - i + 1n)) / i;
  return r;
};

// Chance that at least `atLeast` of `dice` dice show one of `faces` chosen faces of `sides`.
// atLeastFaces(4, 6, 1) is "at least one six in four rolls".
export function atLeastFaces(dice, sides, atLeast = 1, faces = 1) {
  if (!(dice >= 1 && dice <= LIMITS.maxDice)) throw new Error(`Use 1 to ${LIMITS.maxDice} dice.`);
  if (!(faces >= 1 && faces <= sides)) throw new Error("Pick between 1 and all faces.");
  let win = 0n;
  const f = BigInt(faces);
  const other = BigInt(sides - faces);
  for (let k = atLeast; k <= dice; k++) {
    win += binom(dice, k) * f ** BigInt(k) * other ** BigInt(dice - k);
  }
  return describe(win, BigInt(sides) ** BigInt(dice));
}

// ---- Roll-under dice: a roll from 0.00 to 100.00 ----
// The roll is scale(n, 10001) hundredths of n, the first 4 digest bytes as a
// big-endian integer (see the provably-fair-algorithm reference, section 5).

export const OUTCOMES = 10001; // 0.00, 0.01, ..., 100.00
const TWO32 = 2n ** 32n;

export function uint32FromBytes(bytes) {
  return ((bytes[0] << 24) >>> 0) + (bytes[1] << 16) + (bytes[2] << 8) + bytes[3];
}

export function rollFromUint32(n) {
  const h = Number((BigInt(n) * BigInt(OUTCOMES)) / TWO32);
  return (h / 100).toFixed(2);
}

// Number of 32-bit inputs whose roll is below m hundredths: ceil(m * 2^32 / 10001).
function inputsBelow(m) {
  const k = BigInt(OUTCOMES);
  return (BigInt(m) * TWO32 + k - 1n) / k;
}

const toHundredths = (target) => {
  const h = Math.round(Number(target) * 100);
  if (!(h >= 1 && h <= 9999)) throw new Error("Target must be from 0.01 to 99.99.");
  return h;
};

// Stated chance, payout and the exact return for one roll-under or roll-over bet.
// Under wins when the roll is below the target, over when it is above it.
// edgeBp is the house edge in basis points: 100 = 1%.
export function cryptoDice(target, direction = "under", edgeBp = 100) {
  const t = toHundredths(target);
  if (!(edgeBp >= 0 && edgeBp < 10000)) throw new Error("Edge must be from 0 to 99.99%.");
  const winOutcomes = direction === "under" ? t : 10000 - t;
  if (winOutcomes < 1) throw new Error("No roll can win this bet.");
  const chanceBp = winOutcomes; // the chance a site displays, in basis points
  const multiplierTimes1e4 = Math.floor(((10000 - edgeBp) * 10000) / chanceBp);
  const winInputs =
    direction === "under" ? inputsBelow(t) : TWO32 - inputsBelow(t + 1);
  const exact = describe(winInputs, TWO32);
  return {
    direction,
    target: (t / 100).toFixed(2),
    winOutcomes,
    statedChance: chanceBp / 100,
    gridChance: (winOutcomes / OUTCOMES) * 100,
    exactChance: exact.percent,
    multiplier: multiplierTimes1e4 / 10000,
    returnPerUnit: (multiplierTimes1e4 / 10000) * exact.probability,
  };
}

// The roll-under target with the same stated chance as a tabletop probability.
export function equivalentTarget(p, edgeBp = 100) {
  const t = Math.min(9999, Math.max(1, Math.round(p * 10000)));
  return cryptoDice(t / 100, "under", edgeBp);
}
