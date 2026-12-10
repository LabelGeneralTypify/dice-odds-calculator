// Prints the worked examples quoted in README.md. Run: node examples/examples.js
import { distribution, probability, stats, atLeastFaces, cryptoDice, equivalentTarget } from "../dice-odds.js";

const pct = (x, d = 2) => `${x.toFixed(d)}%`;
const short = (f) => (f.length <= 14 ? f : `${f.split("/")[1].length}-digit fraction`);
const row = (label, r) =>
  console.log(`${label.padEnd(34)} ${short(r.fraction).padEnd(18)} ${pct(r.percent).padStart(8)}  1 in ${r.oneIn.toFixed(2)}`);

console.log("Sum of two six-sided dice");
const d2 = distribution("2d6");
d2.counts.forEach((c, i) => {
  const t = d2.min + i;
  console.log(`  ${String(t).padStart(2)}  ${String(c).padStart(2)}/36  ${pct(probability(d2, "=", t).percent).padStart(7)}`);
});

console.log("\nQuestions");
row("2d6 total exactly 7", probability(d2, "=", 7));
row("2d6 total 9 or more", probability(d2, ">=", 9));
row("3d6 total exactly 10", probability("3d6", "=", 10));
row("3d6 total 15 or more", probability("3d6", ">=", 15));
row("1d20 roll 15 or more", probability("1d20", ">=", 15));
row("2d10 total 2 to 5", probability("2d10", "between", 2, 5));
row("1d6+1d8-1 total 5 to 8", probability("1d6+1d8-1", "between", 5, 8));
row("at least one 6 in 4 rolls", atLeastFaces(4, 6, 1));
row("double six in 24 throws of 2d6", atLeastFaces(24, 36, 1));
row("at least two 6s with 5 dice", atLeastFaces(5, 6, 2));

const s = stats("3d6");
console.log(`\n3d6 mean ${s.mean}, standard deviation ${s.sd.toFixed(4)}, most likely ${s.modes.join(" and ")} (${pct(s.modeChance.percent)} each)`);
const big = probability("100d6", ">=", 400);
console.log(`100d6 total 400 or more: ${big.probability.toExponential(4)}, fraction has ${String(big.den).length} digits below the line`);

console.log("\nRoll-under dice, 1% edge");
console.log("bet           stated   on grid   exact     payout     return");
for (const [t, dir] of [[49.5, "under"], [50.5, "over"], [10, "under"], [90, "over"], [2, "under"], [98, "under"]]) {
  const c = cryptoDice(t, dir, 100);
  console.log(
    `${(dir + " " + c.target).padEnd(13)} ${pct(c.statedChance).padStart(7)}  ${pct(c.gridChance, 4).padStart(8)}  ${pct(c.exactChance, 4).padStart(8)}  ${c.multiplier.toFixed(4).padStart(8)}x  ${c.returnPerUnit.toFixed(5)}`,
  );
}

console.log("\nTabletop odds as a roll-under target, 1% edge");
for (const [label, p] of [
  ["2d6 total 10 or more", probability("2d6", ">=", 10).probability],
  ["3d6 total 15 or more", probability("3d6", ">=", 15).probability],
  ["at least one 6 in 4 rolls", atLeastFaces(4, 6, 1).probability],
]) {
  const c = equivalentTarget(p, 100);
  console.log(`${label.padEnd(28)} ${pct(p * 100, 4).padStart(9)}  under ${c.target}  pays ${c.multiplier.toFixed(4)}x  fair ${(1 / p).toFixed(4)}x`);
}
