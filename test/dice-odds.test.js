import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  parse, distribution, probability, stats, atLeastFaces,
  cryptoDice, equivalentTarget, rollFromUint32, uint32FromBytes, OUTCOMES,
} from "../dice-odds.js";

const binom = (n, k) => {
  let r = 1n;
  for (let i = 1n; i <= BigInt(k); i++) r = (r * (BigInt(n) - i + 1n)) / i;
  return r;
};

// Closed form for the number of ways n dice with s sides total p (Uspensky 1937, via MathWorld "Dice").
function uspensky(p, n, s) {
  let c = 0n;
  for (let k = 0; k <= Math.floor((p - n) / s); k++) {
    const term = binom(n, k) * binom(p - s * k - 1, n - 1);
    c += k % 2 ? -term : term;
  }
  return c;
}

test("parse reads dice notation", () => {
  assert.deepEqual(parse("2d6+1d8-1"), { groups: [{ count: 2, sides: 6 }, { count: 1, sides: 8 }], modifier: -1 });
  assert.deepEqual(parse("d20 + 5"), { groups: [{ count: 1, sides: 20 }], modifier: 5 });
  assert.throws(() => parse("2x6"));
  assert.throws(() => parse("5"));
});

test("2d6 has 36 outcomes and 7 is the most common total", () => {
  const d = distribution("2d6");
  assert.equal(d.total, 36n);
  assert.deepEqual(d.counts, [1n, 2n, 3n, 4n, 5n, 6n, 5n, 4n, 3n, 2n, 1n]);
  assert.equal(probability(d, "=", 7).fraction, "1/6");
  assert.equal(probability(d, ">=", 9).fraction, "5/18");
  assert.equal(probability(d, "=", 12).oddsAgainst, "35:1");
});

test("3d6 totals 10 in 27 of 216 ways", () => {
  assert.equal(probability("3d6", "=", 10).fraction, "1/8");
  assert.equal(distribution("3d6").counts[10 - 3], 27n);
});

test("convolution matches the closed form for many dice", () => {
  for (const [n, s] of [[2, 6], [3, 6], [5, 8], [10, 6], [7, 20], [40, 6]]) {
    const d = distribution(`${n}d${s}`);
    let sum = 0n;
    d.counts.forEach((c, i) => {
      assert.equal(c, uspensky(d.min + i, n, s), `${n}d${s} total ${d.min + i}`);
      sum += c;
    });
    assert.equal(sum, BigInt(s) ** BigInt(n));
  }
});

test("mixed dice and modifiers shift the range", () => {
  const d = distribution("1d6+1d8-1");
  assert.equal(d.min, 1);
  assert.equal(d.max, 13);
  assert.equal(d.total, 48n);
  let brute = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 8; b++) if (a + b - 1 >= 5 && a + b - 1 <= 8) brute++;
  assert.equal(brute, 23);
  assert.equal(probability(d, "between", 5, 8).fraction, "23/48");
});

test("mean and standard deviation", () => {
  const s = stats("3d6");
  assert.equal(s.mean, 10.5);
  assert.ok(Math.abs(s.sd - Math.sqrt(35 / 4)) < 1e-12);
  assert.deepEqual(s.modes, [10, 11]);
});

test("1000d6 stays exact", () => {
  const d = distribution("1000d6");
  assert.equal(d.total, 6n ** 1000n);
  const p = probability(d, ">=", 3500);
  assert.ok(p.probability > 0.49 && p.probability < 0.51);
});

test("de Mere's two bets", () => {
  assert.equal(atLeastFaces(4, 6, 1).fraction, "671/1296");
  assert.equal(atLeastFaces(4, 6, 1).probability.toFixed(4), "0.5177");
  // One double six in 24 throws of two dice: 1 face out of 36 per throw.
  assert.equal(atLeastFaces(24, 36, 1).probability.toFixed(4), "0.4914");
  assert.equal(atLeastFaces(25, 36, 1).probability.toFixed(4), "0.5055");
});

test("crypto dice payouts follow (1 - edge) / chance", () => {
  assert.equal(cryptoDice(49.5, "under", 100).multiplier, 2);
  assert.equal(cryptoDice(10, "under", 100).multiplier, 9.9);
  assert.equal(cryptoDice(50.5, "over", 100).multiplier, 2);
  assert.equal(cryptoDice(49.5).winOutcomes, 4950);
  assert.equal(cryptoDice(50.5, "over").winOutcomes, 4950);
});

test("exact chance counts every 32-bit input", () => {
  // Under 0.01 wins only on roll 0.00.
  const low = cryptoDice(0.01, "under");
  const n = 2 ** 32;
  const firstBucket = Math.ceil(n / OUTCOMES);
  assert.equal(rollFromUint32(firstBucket - 1), "0.00");
  assert.equal(rollFromUint32(firstBucket), "0.01");
  assert.equal(low.exactChance, (firstBucket / n) * 100);
  // Under t and over t - 0.01 split all inputs between them.
  const u = cryptoDice(37.42, "under");
  const o = cryptoDice(37.41, "over");
  assert.ok(Math.abs(u.exactChance + o.exactChance - 100) < 1e-9);
});

test("tabletop probability to roll-under target", () => {
  const p = probability("2d6", ">=", 10).probability; // 1/6
  const c = equivalentTarget(p, 100);
  assert.equal(c.target, "16.67");
  assert.equal(c.multiplier, 5.9388);
});

test("rolls match the provably-fair-algorithm vectors", () => {
  const v = JSON.parse(readFileSync(new URL("./dice-vectors.json", import.meta.url)));
  assert.ok(v.bets.length >= 10);
  for (const b of v.bets) {
    const digest = createHmac("sha256", b.serverSeed).update(`${b.clientSeed}:${b.nonce}:0`).digest();
    const n = uint32FromBytes(digest);
    assert.equal(n, b.firstUint32);
    assert.equal(rollFromUint32(n), b.dice);
  }
});
