# How Simply Ranked ranks

Simply Ranked turns a list into a complete ranking by asking one question again and again: **which of these two do you prefer?** This document explains how the app picks those questions, how it keeps their number low, how it handles "I can't decide" and contradictions, and how it measures how sure a ranking is.

It is written for anyone who wants to understand or change the ranking. You don't need to read code to follow it, but each section names the file where its part lives. The engine is in [`engine/`](../engine/): plain TypeScript without any browser or framework code, so every part is tested on its own. The decisions behind it are in [DESIGN.md §4](DESIGN.md#4-ranking-engine).

## Contents

1. [Answers are the only truth](#1-answers-are-the-only-truth)
2. [From answers to knowledge](#2-from-answers-to-knowledge)
3. [The ranking so far](#3-the-ranking-so-far)
4. [Choosing the next duel](#4-choosing-the-next-duel)
5. [How many duels it takes](#5-how-many-duels-it-takes)
6. [Skips and parking](#6-skips-and-parking)
7. [Contradictions](#7-contradictions)
8. [Changing a list](#8-changing-a-list)
9. [How sure a ranking is](#9-how-sure-a-ranking-is)
10. [Refine](#10-refine)
11. [Parameters](#11-parameters)
12. [Speed](#12-speed)
13. [Where things live](#13-where-things-live)

## 1. Answers are the only truth

The app never stores an order. It stores a **log**: every answer ("Penne beat Fusilli") and every skip, in the order they happened. Everything else is worked out from that log each time it changes: the current ranking, the next question, how many duels are left.

So undo, deleting or flipping an answer, and importing a file need no repair code. They edit the log, and the ranking follows.

Two rules always hold:

- **No ties.** Every pair of items ends up in a strict order. Resolving indecision is the point of the app.
- **No cycles.** "A beats B, B beats C, C beats A" can't describe any order, so such an answer is never stored ([section 7](#7-contradictions)).

## 2. From answers to knowledge

*Code: [`graph.ts`](../engine/graph.ts), [`knowledge.ts`](../engine/knowledge.ts), [`bitset.ts`](../engine/bitset.ts)*

Each answer becomes an **arrow** from the winner to the loser. Answers say more than they state: if Ravioli beat Penne and Penne beat Fusilli, then Ravioli beats Fusilli as well, although the two never met. Following all arrows to find every such implied relation gives the **transitive closure**.

The engine stores the closure as one row of bits per item. Bit *j* in row *i* is set when item *i* is known to beat item *j*. For 500 items that is 500 rows of 500 bits, about 31 KB.

It fills the rows **losers first** (in reverse topological order). When an item's turn comes, the rows of every item it beat directly are already complete. Its own row is then simply those rows merged, plus the direct losers themselves. Merging two rows is a few 32-bit OR operations, so the whole closure for 500 items takes well under a millisecond.

Two items are **comparable** when either row contains the other. A comparable pair is never asked: its answer is already known.

## 3. The ranking so far

*Code: [`analysis.ts`](../engine/analysis.ts)*

When a list is created, its items are shuffled once. This **insertion order** decides which item gets its duels first, so the order in which you typed the items doesn't bias anything. Items added later are shuffled as a batch and appended.

The engine walks the items in insertion order and builds the **chain**, the ranking so far:

- An item **joins the chain** if its order against every item already in the chain is known. Its position is the number of chain items known to beat it.
- Every other item stays **unplaced**. The chain items known to beat it always form a block at the top of the chain, and the ones it is known to beat form a block at the bottom. This follows from the closure: whatever beats something that beats you, beats you too. The slots between the two blocks are the item's **range**, the places it can still end up. The chain items inside the range are its **candidates**, the ones it still has to meet.

For example, with the chain Ravioli, Penne, Fusilli, Farfalle, and Linguine known to lose to Penne:

```
#1 Ravioli      known to beat Linguine
#2 Penne        known to beat Linguine
     ↓ slot 2
#3 Fusilli      candidate
     ↓ slot 3
#4 Farfalle     candidate
     ↓ slot 4
```

Linguine goes into slot 2, 3 or 4, and still has to meet Fusilli and Farfalle.

**One pass is enough.** The chain only grows, and an item stays out because of an unknown pair with some chain item. That chain item never leaves, so a second pass would find the same unknown pair again.

A list's **status** follows from the chain: *New* without any answers, *Ranked* when every item is in the chain, *In progress* otherwise.

## 4. Choosing the next duel

*Code: [`scheduler.ts`](../engine/scheduler.ts)*

The engine places one item at a time with a **binary search**:

1. Take the first unplaced item in insertion order.
2. Compare it with the candidate in the **middle** of its range. If two candidates are equally close to the middle, take the better-ranked one.
3. Whatever the answer, half of the range is ruled out. Repeat until one slot is left: that is where the item goes.

Here is the whole run for a list of five pasta shapes, inserted in the order Penne, Fusilli, Farfalle, Ravioli, Linguine, by someone whose taste is Ravioli > Penne > Fusilli > Linguine > Farfalle. This is exactly what the engine asks:

| # | Duel | Winner | Chain after the answer | Left (estimate) | Progress |
|---|---|---|---|---|---|
| | | | Penne | 8 | 0 % |
| 1 | Fusilli vs Penne | Penne | Penne, Fusilli | 7 | 13 % |
| 2 | Farfalle vs Penne | Penne | Penne, Fusilli (Farfalle: below Penne) | 6 | 25 % |
| 3 | Farfalle vs Fusilli | Fusilli | Penne, Fusilli, Farfalle | 5 | 38 % |
| 4 | Ravioli vs Fusilli | Ravioli | unchanged (Ravioli: above Fusilli) | 4 | 50 % |
| 5 | Ravioli vs Penne | Ravioli | Ravioli, Penne, Fusilli, Farfalle | 3 | 63 % |
| 6 | Linguine vs Penne | Penne | unchanged (Linguine: below Penne) | 2 | 75 % |
| 7 | Linguine vs Fusilli | Fusilli | unchanged (Linguine: below Fusilli) | 1 | 88 % |
| 8 | Linguine vs Farfalle | Linguine | Ravioli, Penne, Fusilli, Linguine, Farfalle | 0 | 100 % |

Five items have 10 pairs. Two were never asked: Ravioli against Farfalle and against Linguine. Both follow from other answers (Ravioli beat Penne, and Penne beat both).

The first item is placed for free. Duel 6 shows the middle rule: Linguine's candidates were all four chain items, so the middle lay between Penne and Fusilli, and Penne, the better-ranked one, came first.

**Neighbors are always compared directly.** In any ranked list, two neighbors have a direct answer between them. An implied relation needs at least one item in between, and neighbors have none. Sections 8 and 9 rely on this.

## 5. How many duels it takes

*Code: [`estimate.ts`](../engine/estimate.ts)*

Placing an item into a chain of *m* items takes at most ⌈log₂(*m* + 1)⌉ duels, because each duel halves the *m* + 1 slots. Adding up these costs for a fresh list of *n* items gives the worst case:

| Items | 4 | 10 | 15 | 25 | 50 | 100 | 500 |
|---|---|---|---|---|---|---|---|
| **Duels at most** | 5 | 25 | 45 | 94 | 237 | 573 | 3,989 |
| Theoretical minimum, ⌈log₂(*n*!)⌉ | 5 | 22 | 41 | 84 | 215 | 525 | 3,768 |
| Every pair, *n*(*n* − 1) / 2 | 6 | 45 | 105 | 300 | 1,225 | 4,950 | 124,750 |

No method can guarantee fewer duels than the theoretical minimum: *n* items have *n*! possible orders, and each duel at best halves them. Binary insertion stays close to it, 14 % above for 10 items and 6 % above for 500. Asking every pair would take more than 30 times as many duels for 500 items.

The app shows the **remaining estimate** and a progress bar while you rank:

- It walks the unplaced items in their order. An item with a narrowed range costs ⌈log₂(slots)⌉. A fresh item counts against the chain as it will be at its turn, which grows by one with every item before it.
- **Progress** = answers so far ÷ (answers so far + remaining). New lists are at 0 %, ranked lists at 100 %.

## 6. Skips and parking

*Code: [`scheduler.ts`](../engine/scheduler.ts), [`analysis.ts`](../engine/analysis.ts)*

A **skip** means "I can't decide right now". The engine remembers the pair and finds another way:

- **Another candidate.** The scheduler takes the candidate next closest to the middle. In the pasta run, skipping duel 6 (Linguine vs Penne) leads to Linguine vs Fusilli instead. Linguine loses, so Penne can't be its place either (Penne beat Fusilli), and the list is ranked after 7 answers instead of 8, without the skipped pair ever coming back.
- **Parking.** When every candidate of an item was skipped, the item is **parked** and the scheduler moves on to the next unplaced item. Later items may land in its range and give it new candidates.
- **Asking again.** When every unplaced item is parked, the pair that was skipped **longest ago** is asked again. Skipping it once more moves it to the back of the queue. You are never forced to answer: the list simply stays *In progress*.

A skip ends as soon as its pair gets an answer.

## 7. Contradictions

*Code: [`cycles.ts`](../engine/cycles.ts), [`confidence.ts`](../engine/confidence.ts)*

Normal ranking **can't** create a contradiction, because it only asks pairs that aren't known yet. Contradictions can come from three places:

- **Refine** asks known pairs again ([section 10](#10-refine)),
- **flipping** an answer in the history,
- **importing** a file.

A new answer "W beats L" closes a cycle exactly when L is already known to beat W. The engine then finds the **shortest cycle** with a breadth-first search from L back to W, so the conflict dialog can show it as plainly as possible: "You said A > B and B > C, but now C > A."

The dialog lets you drop one step of the cycle, ask those pairs again, or cancel. One step is **pre-selected**: the weakest one, as measured in [section 9](#9-how-sure-a-ranking-is), and the oldest of them on a tie. The new answer counts as one fresh answer and as the newest. Dropping a step drops all of its answers, because a second answer agreeing with the first would keep the cycle alive.

Imported files may already contain a cycle. Then no "losers first" order exists, the closure can't be built, and the engine reports the shortest cycle through an affected item, with the same suggestion.

## 8. Changing a list

*Code: [`state.ts`](../engine/state.ts)*

Every change edits the log, and the ranking is worked out again ([section 1](#1-answers-are-the-only-truth)).

| Change | What happens |
|---|---|
| **Add items** | They are shuffled and appended to the insertion order. A ranked list goes back to *In progress*, and only the new items need duels: about ⌈log₂(*m* + 1)⌉ each in a chain of *m*. |
| **Rename, edit, change an image** | Nothing. The engine never sees names, descriptions or images. |
| **Delete an item from a ranked list** | Its neighbors P > X > Q keep their order. P > X and X > Q are direct answers (neighbors always have one), but P and Q may have been linked only through X. If so, the engine adds an **inherited** answer P > Q. The list stays ranked: everything above X still beats P, everything below X still loses to Q, and P > Q joins the two halves. |
| **Delete an item from a partly ranked list** | It is removed with all its answers and skips, as if it never existed. Items that relied on it may need new duels. |
| **Delete an answer** | It is removed. Items that relied on it become unplaced again. |
| **Flip an answer** | Winner and loser swap. The check for cycles ignores the original answer, so only other answers can contradict the flip. |
| **Undo** | Takes back your newest answer or skip from the duel screen. Inherited and imported answers are never undone this way. |
| **Start over** | Clears all answers, skips and the Refine session. If the list was ranked, its order is kept as the **previous ranking**, so the app can show how items moved. |

## 9. How sure a ranking is

*Code: [`confidence.ts`](../engine/confidence.ts)*

The order is always exact, but some parts of it rest on more evidence than others. **Confidence** measures that, from 0 to 1. It never changes the order: it drives the strength shown on ranked lists, the per-item indicator, Refine, and the suggestion in the conflict dialog.

**One answer** is trusted with 0.9: people sometimes click the wrong card or change their mind. Agreeing answers on the same pair add up: two give 1 − 0.1² = 0.99, three give 0.999. An inherited answer (from deleting an item) counts as certain, 1.0, because it carries an order that was already settled.

**A path** of answers is as strong as all its steps together, so its confidence is the product of its steps: one step 0.9, two steps 0.81, three steps 0.729.

**Several paths** that share no answer are independent evidence. The relation is wrong only if every one of them is wrong, so they combine as 1 − Π(1 − path). A direct answer (0.9) plus a two-step path (0.81) gives 1 − 0.1 × 0.19 = 0.981. Paths that share an answer are not independent, so only a set of paths without shared answers counts, and the engine takes the strongest such set. It tries every combination, which is cheap because a local pair has at most 4 paths. Being a maximum, confidence can only rise when a fitting answer is added.

**Only local pairs count.** In a ranked list, a path between two items only runs through items ranked between them. Pairs at most **3 places apart** therefore have at most 2 items in between, so all their paths are short and few, and the calculation is exact. Pairs further apart follow from the close ones.

- **Ranking strength** = the average confidence of all pairs 1 to 3 places apart. It is shown on ranked lists only.
- **Item indicator** = the average confidence of an item's own local pairs: *high* from 0.95, *medium* from 0.85, *low* below.

**What to expect.** If every item were backed only by its two neighbors, a ranking would sit at about 81 % (0.9, 0.81 and 0.729 for distances 1, 2 and 3). Binary search does better: its earlier pivots leave extra direct answers between nearby items. Measured on real rankings of 5 to 100 items, a fresh ranking sits at about **91 %**. The pasta run ends at 94.5 %:

| Pair | Places apart | Confidence |
|---|---|---|
| Ravioli > Penne | 1 | 0.900 |
| Ravioli > Fusilli | 2 | 0.981 |
| Ravioli > Linguine | 3 | 0.964 |
| Penne > Fusilli | 1 | 0.900 |
| Penne > Linguine | 2 | 0.981 |
| Penne > Farfalle | 3 | 0.996 |
| Fusilli > Linguine | 1 | 0.900 |
| Fusilli > Farfalle | 2 | 0.981 |
| Linguine > Farfalle | 1 | 0.900 |

Neighbors sit at 0.9, since they rest on one answer each. Pairs further apart are often surer than neighbors, because several paths support them.

## 10. Refine

*Code: [`confidence.ts`](../engine/confidence.ts)*

**Refine** makes a ranked list surer by asking known pairs again. It only runs on ranked lists.

- It asks the local pair with the **lowest confidence** that wasn't asked yet in this session. On a tie it takes the pair further apart (an answer there adds a new path), then the better-ranked one.
- An agreeing answer strengthens the pair: it adds a direct answer, or raises an existing one from 0.9 to 0.99. A disagreeing answer is a contradiction and opens the conflict dialog ([section 7](#7-contradictions)).
- It stops at **95 % strength**, when every local pair was asked, or when you leave. A session remembers its pairs, so leaving and coming back continues it.

Measured on the same rankings, Refine reaches 95 % after about **half a duel per item**: about 20 duels for a list of 40.

## 11. Parameters

All tunable values are constants at the top of [`confidence.ts`](../engine/confidence.ts).

| Constant | Value | Meaning |
|---|---|---|
| `ANSWER_WEIGHT` | 0.9 | How sure one answer is |
| `INHERITED_WEIGHT` | 1 | How sure an inherited answer is |
| `LOCAL_DISTANCE` | 3 | Local pairs are this many places apart at most, and paths this many answers long at most |
| `CONFIDENCE_LEVELS` | 0.95 / 0.85 | Item indicator: high from, medium from |
| `REFINE_TARGET` | 0.95 | Refine stops at this strength |

**Changes so far:**

- *Combining paths*: the first design took paths greedily, strongest first. That could lower confidence when an answer was added (one strong new path could push out two weaker ones it shares answers with). The engine now takes the strongest combination instead, and keeps the greedy rule only as a fallback for unusually dense graphs (more than 8 paths for one pair), which only imported data can produce.
- *Expected numbers*: the first estimate of 81 % for fresh rankings and 2 Refine duels per item assumed neighbor-only answers. The measured values are about 91 % and 0.5 duels per item. The parameters themselves are unchanged.

## 12. Speed

All engine work for one answer, building the closure, the chain, the next duel and the estimate, takes about **2 ms for a list of 500 items** on a desktop. A Refine answer also rates every local pair and takes about **5 ms**. The budget is 16 ms on a mid-range phone, so the app never has to wait for the engine. A benchmark test ([`tests/benchmark/engine.test.ts`](../tests/benchmark/engine.test.ts)) checks both, run with `npm run test:bench`.

Rating the local pairs relies on the rule from [section 9](#9-how-sure-a-ranking-is): a path only runs through the items ranked in between. So for each pair the engine only checks the up to 4 routes through those items. Searching all short paths instead would explore every answer of the items used as early pivots, which collect hundreds of answers in a long list.

## 13. Where things live

| File | What it does |
|---|---|
| [`types.ts`](../engine/types.ts) | Items, answers, skips, the log and the ranking state |
| [`graph.ts`](../engine/graph.ts) | Answers as arrows, input checks, shortest paths |
| [`bitset.ts`](../engine/bitset.ts) | The rows of bits behind the closure |
| [`knowledge.ts`](../engine/knowledge.ts) | The closure: which item is known to beat which |
| [`analysis.ts`](../engine/analysis.ts) | Chain, ranges, parking, status, estimate and progress |
| [`estimate.ts`](../engine/estimate.ts) | Worst-case duel counts |
| [`scheduler.ts`](../engine/scheduler.ts) | The next duel |
| [`cycles.ts`](../engine/cycles.ts) | Checking a new answer for contradictions |
| [`confidence.ts`](../engine/confidence.ts) | Confidence, ranking strength, Refine, the suggested drop, and the parameters |
| [`state.ts`](../engine/state.ts) | Every change to a list: add, delete, flip, undo, start over |
| [`pairs.ts`](../engine/pairs.ts) | One key for a pair of items, whichever comes first |
| [`errors.ts`](../engine/errors.ts) | The errors for broken input and for cycles in imported files |
| [`index.ts`](../engine/index.ts) | Everything the app may use, imported as `#engine` |

The tests in [`tests/engine/`](../tests/engine/) read like this document. Most notably, a simulated user ranks thousands of random lists, with and without skips. Every run must reproduce its hidden order exactly, stay within the worst case above, never ask a known pair, and finish.
