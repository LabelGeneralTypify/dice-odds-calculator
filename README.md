# Dice Odds Calculator

A dice odds calculator gives the exact chance of any total with any number of dice: two six-sided dice total 7 with probability 6/36 (16.67%), and three dice total 10 in 27 of 216 ways (12.50%). This one counts every outcome by convolution, so it stays exact from one d20 to a thousand d6, and it turns the same odds into the win chance and payout of a roll-under crypto dice bet.

![Dice odds calculator: sum distribution of three dice and three dice faces](assets/banner.webp)

Open `index.html` through GitHub Pages or any static server and it works as a page. Import `dice-odds.js` and it works as a library. There is no build step and nothing to install.

*Updated December 10, 2026.*

## Supported questions

| Question | Input | Example answer |
|---|---|---|
| Chance of an exact total | `probability("2d6", "=", 7)` | 1/6, 16.67% |
| At least, at most, more than, less than | `probability("2d6", ">=", 9)` | 5/18, 27.78% |
| A range of totals | `probability("2d10", "between", 2, 5)` | 1/10, 10.00% |
| Mixed dice with a modifier | `probability("1d6+1d8-1", "between", 5, 8)` | 23/48, 47.92% |
| At least k dice show a face | `atLeastFaces(5, 6, 2)` | 763/3888, 19.62% |
| Mean, spread, most likely total | `stats("3d6")` | 10.5, SD 2.9580, modes 10 and 11 |
| Roll-under dice bet | `cryptoDice(49.5, "under", 100)` | 2.0000x, return 0.98990 |
| Tabletop odds as a dice target | `equivalentTarget(1/6, 100)` | under 16.67, 5.9388x |

Every answer comes back as a reduced fraction, a decimal, a percent, "1 in N" and odds against. Dice notation accepts `NdS` terms joined with `+`, a whole-number modifier, up to 1,000 dice in total and up to 10,000 sides per die.

## Math: convolution of dice

A single die with `s` sides has one way to show each face from 1 to `s`. Adding a die to a pool shifts the count table by one to `s` places and adds the copies together, which is a discrete convolution:

```
ways_after[t] = ways_before[t - 1] + ways_before[t - 2] + ... + ways_before[t - s]
```

Start from one way to total 0, apply that step once per die, and the table holds the number of ways to reach every total. The probability of a total is its count divided by the product of the side counts. The code keeps a running window sum, so each die costs one pass over the table rather than `s` passes, and stores counts as BigInt, so 1000d6 is exact over all 6^1000 outcomes.

For identical dice there is also a closed form. The number of ways `n` dice with `s` sides total `p` is

```
c(p, n, s) = sum over k = 0 .. floor((p - n) / s) of (-1)^k * C(n, k) * C(p - s*k - 1, n - 1)
```

as given by Uspensky (1937) and reproduced on [MathWorld's Dice page](https://mathworld.wolfram.com/Dice.html). The test suite checks every total of 2d6, 3d6, 5d8, 10d6, 7d20 and 40d6 against this formula.

The "at least one six" kind of question is binomial rather than a sum. With `f` chosen faces out of `s`, the chance that exactly `k` of `n` dice land on them is `C(n, k) * f^k * (s - f)^(n - k) / s^n`, summed over the `k` you want. A throw of two dice can be treated as one 36-sided die, which is how the library reproduces the two classic bets of [de Méré's problem](https://mathworld.wolfram.com/deMeresProblem.html): at least one six in four rolls is 0.5177, a double six in 24 throws is 0.4914, and in 25 throws 0.5055.

## Crypto dice conversion

Crypto dice replaces the physical die with a number from 0.00 to 100.00. In the common provably fair scheme the first four bytes of an HMAC-SHA256 digest form an integer `n` from 0 to 2^32 − 1, and the roll is `floor(n × 10001 / 2^32)` hundredths, as written down in the [provably-fair-algorithm reference](https://github.com/LabelGeneralTypify/provably-fair-algorithm). `rollFromUint32` follows that formula and the tests check it against all 16 bet vectors from that repository.

A bet picks a target and a side. Roll under 49.50 wins on 0.00 to 49.49, roll over 50.50 wins on 50.51 to 100.00. The site displays a 49.50% chance and pays `(1 − edge) / chance`, so with a 1% edge:

| Bet | Displayed chance | Exact chance | Payout | Return per 1 staked |
|---|---|---|---|---|
| under 49.50 | 49.50% | 49.4951% | 2.0000x | 0.98990 |
| over 50.50 | 49.50% | 49.4951% | 2.0000x | 0.98990 |
| under 10.00 | 10.00% | 9.9990% | 9.9000x | 0.98990 |
| over 90.00 | 10.00% | 9.9990% | 9.9000x | 0.98990 |
| under 2.00 | 2.00% | 1.9998% | 49.5000x | 0.98990 |
| under 98.00 | 98.00% | 97.9902% | 1.0102x | 0.98990 |

The displayed chance counts winning results out of 10,000, but the roll has 10,001 possible values. That extra value takes a further 0.01% off the return, so a game advertised at 99% returns 0.9899 per unit at every target. The exact chance column counts all 2^32 inputs rather than the 10,001 results. Each result is hit 429,453 or 429,454 times, a difference too small to show at four decimals.

To price a tabletop event as a dice bet, set the target to its probability. A 2d6 total of 10 or more has chance 1/6, so the matching bet is roll under 16.67, which pays 5.9388x against a fair 6.0000x.

| Tabletop event | Probability | Dice target | Payout at 1% edge | Fair payout |
|---|---|---|---|---|
| 2d6 total 10 or more | 16.6667% | under 16.67 | 5.9388x | 6.0000x |
| 3d6 total 15 or more | 9.2593% | under 9.26 | 10.6911x | 10.8000x |
| at least one 6 in 4 rolls | 51.7747% | under 51.77 | 1.9123x | 1.9314x |

Sites differ in how they build the roll, whether "under" includes the target, and how they round the payout. Read the formula your site publishes before trusting any number here. For the commit-and-reveal side of the scheme, see [how provably fair dice rolls are generated and checked](https://labelgeneraltypify.github.io/provably-fair-guide/how-provably-fair-works/?utm_source=github&utm_medium=readme&utm_campaign=LabelGeneralTypify).

No calculator changes the edge. Every target in the table returns less than you stake on average. 18+. Gambling can be addictive, so set a limit in money and time before you play.

## Use as a library

`dice-odds.js` is a single ES module with no dependencies. In Node 18 or later:

```js
import { probability, distribution, stats, atLeastFaces, cryptoDice } from "./dice-odds.js";

probability("3d6", ">=", 15);
// { fraction: "5/54", percent: 9.259..., oneIn: 10.8, oddsAgainst: "49:5", ... }

const d = distribution("2d6+1d8");
d.min, d.max, d.total;   // 3, 20, 288n
d.counts;                // BigInt ways for each total from d.min upward

atLeastFaces(4, 6, 1).fraction;      // "671/1296"
cryptoDice(10, "under", 100);        // { multiplier: 9.9, exactChance: 9.999..., returnPerUnit: 0.9899... }
```

In a browser:

```html
<script type="module">
  import { probability } from "./dice-odds.js";
  console.log(probability("1d20+5", ">=", 15).fraction); // "11/20"
</script>
```

| Function | Returns |
|---|---|
| `parse(notation)` | `{ groups: [{ count, sides }], modifier }` |
| `distribution(spec)` | `{ min, max, total, counts }`, counts as BigInt |
| `probability(spec, op, a, b?)` | fraction, probability, percent, oneIn, oddsAgainst; `op` is `=`, `>=`, `<=`, `>`, `<` or `between` |
| `stats(spec)` | mean, sd, modes, modeChance |
| `atLeastFaces(dice, sides, atLeast, faces)` | the same fields as `probability` |
| `cryptoDice(target, "under" or "over", edgeBp)` | stated, grid and exact chance, multiplier, returnPerUnit |
| `equivalentTarget(p, edgeBp)` | the roll-under bet with stated chance `p` |
| `rollFromUint32(n)` | the roll as a string, `"0.00"` to `"100.00"` |

The edge is in basis points, so 100 means 1%.

To run the page locally, serve the folder over HTTP, because browsers block ES modules opened straight from disk:

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

## Examples

```bash
npm test                  # or: node --test test/*.test.js
node examples/examples.js
```

The tests cover notation parsing, the closed form for six dice sizes, mixed dice, 1000d6, de Méré's bets, payouts and the 16 roll vectors. The example script prints every number used in this README. Part of its output:

```
Questions
2d6 total exactly 7                1/6                  16.67%  1 in 6.00
2d6 total 9 or more                5/18                 27.78%  1 in 3.60
3d6 total exactly 10               1/8                  12.50%  1 in 8.00
3d6 total 15 or more               5/54                  9.26%  1 in 10.80
1d20 roll 15 or more               3/10                 30.00%  1 in 3.33
2d10 total 2 to 5                  1/10                 10.00%  1 in 10.00
1d6+1d8-1 total 5 to 8             23/48                47.92%  1 in 2.09
at least one 6 in 4 rolls          671/1296             51.77%  1 in 1.93
double six in 24 throws of 2d6     38-digit fraction    49.14%  1 in 2.03
at least two 6s with 5 dice        763/3888             19.62%  1 in 5.10

3d6 mean 10.5, standard deviation 2.9580, most likely 10 and 11 (12.50% each)
100d6 total 400 or more: 1.8230e-3, fraction has 78 digits below the line
```

The full 2d6 table, from the same run:

| Total | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Ways | 1 | 2 | 3 | 4 | 5 | 6 | 5 | 4 | 3 | 2 | 1 |
| Chance | 2.78% | 5.56% | 8.33% | 11.11% | 13.89% | 16.67% | 13.89% | 11.11% | 8.33% | 5.56% | 2.78% |

## FAQ

**How do you calculate dice odds?**
Count the outcomes that meet the condition and divide by all outcomes. Two six-sided dice have 36 outcomes, and 6 of them total 7, so the chance is 6/36 = 16.67%. For more dice the counting is done by convolution, one die at a time.

**What are the odds of rolling a 7 with two dice?**
1 in 6, or 16.67%. Seven is the most likely total because six pairs make it: 1+6, 2+5, 3+4, 4+3, 5+2 and 6+1.

**What is the probability of rolling at least one six with four dice?**
671/1296, about 51.77%. The chance of no six is (5/6)^4 = 625/1296, and the rest is at least one six.

**How is crypto dice win chance calculated?**
With a roll from 0.00 to 100.00, roll under T wins on every result below T, which is T × 100 results out of 10,001. Sites display T% and pay (1 − edge) / T%. The extra result at 100.00 trims the real return to 0.9899 per unit at a 1% edge.

**Does a better calculation improve my odds?**
No. It tells you what a bet is worth. A dice game with a house edge returns less than the stake on average at every target and with every betting pattern.

## License

MIT, see [LICENSE](LICENSE). The roll vectors in `test/dice-vectors.json` come from the MIT-licensed provably-fair-algorithm repository of this account.
