# How Simply Ranked works

Simply Ranked turns a list into a ranking by asking you, again and again, which of two things you prefer. This page explains how it picks those duels, how it copes with skips and contradictions, and how it measures how much of a ranking you checked.

You don't need to read any code to follow it. One small example runs through every section. If you want to see the code anyway, it lives in [`engine/`](../engine/), and [§14](#14-where-to-find-it-in-the-code) says which file does what. The decisions behind it are in [DESIGN.md §4](./DESIGN.md#4-ranking-engine).

Throughout, **A > B** means "A is better than B".

## Contents

1. [Answers are the only truth](#1-answers-are-the-only-truth)
2. [What the answers tell](#2-what-the-answers-tell)
3. [The ranking so far](#3-the-ranking-so-far)
4. [Choosing the next duel](#4-choosing-the-next-duel)
5. [Skips and parking](#5-skips-and-parking)
6. [How many duels](#6-how-many-duels)
7. [Conflicts](#7-conflicts)
8. [Confidence](#8-confidence)
9. [Refine](#9-refine)
10. [Changing a list](#10-changing-a-list)
11. [Speed](#11-speed)
12. [Parameters](#12-parameters)
13. [Changes](#13-changes)
14. [Where to find it in the code](#14-where-to-find-it-in-the-code)

## 1. Answers are the only truth

Every time you pick a winner, the app stores an **answer**, like "Sushi > Pizza". Skips are stored too. Together they make up the list's **log**, in the order they happened.

The ranking itself is never stored. Whenever something changes, it is worked out again from the log. That has real advantages:

- Undo simply removes the newest entry, and the ranking is exactly what it was before.
- Deleting or flipping an old answer can never leave the list half updated.
- An imported list behaves exactly like one you ranked yourself.

Working everything out again sounds slow, but takes a few milliseconds even for 500 items ([§11](#11-speed)).

### The running example

Five dishes: Pizza, Sushi, Tacos, Ramen and Curry. Secretly, you like them in this order:

> Sushi > Pizza > Ramen > Tacos > Curry

The app doesn't know that yet. The next sections show how it finds out.

## 2. What the answers tell

### Answers as arrows

Think of each answer as an arrow from the winner to the loser. All the answers together form a network of arrows, the **answer graph**. If a pair has several answers the same way, they share one arrow and count as extra evidence ([§8](#8-confidence)).

### Following the arrows

If Sushi > Tacos and Tacos > Curry, then Sushi > Curry as well. Nobody needs to ask. In general, A is better than B whenever you can follow arrows from A to B. Mathematicians call the full set of these relations the **transitive closure**.

The app works it out for every item at once and keeps, per item, the set of items it is better than. Each set is a row of bits, one bit per item: bit B in A's row says "A > B". For 500 items that is 500 rows of 500 bits, about 31 KB.

To fill the rows, it visits the items from the bottom up, so every loser comes before its winners. Each item's row is then its direct losers plus everything already in their rows. Combining two rows handles 32 items in one step, so this is very fast.

With just the two answers Sushi > Tacos and Tacos > Curry:

| Visited | Item | Direct losers | Better than |
|---|---|---|---|
| 1st | Curry | none | nothing |
| 2nd | Tacos | Curry | Curry |
| 3rd | Sushi | Tacos | Tacos, and from Tacos's row: Curry |

Two items are **comparable** if one of them is known to be better than the other. The app never asks about a comparable pair, since the answer is already known.

## 3. The ranking so far

### The chain

The **chain** is the part of the ranking that is certain: items whose order against each other is fully known.

To build it, the app walks through the items in their **insertion order**. That is the list's own order, shuffled once when the list is created ([§4](#4-choosing-the-next-duel)). An item joins the chain if its order against every item already in the chain is known. Its place follows from how many chain items are better than it.

One pass is enough. The chain only grows, so an item that doesn't fit when its turn comes won't fit later in the same pass either.

### Unplaced items and their range

Every other item is **unplaced**. Since the chain is strictly ordered, the chain items known to be better than an unplaced item sit together at the top, and those known to be worse sit together at the bottom. The gap in between is its **range**: the places it can still go, like "between #3 and #7".

### Status

- **New**: no answers yet.
- **Ranked**: every item is in the chain.
- **In progress**: anything else.

## 4. Choosing the next duel

The app uses **binary insertion**. It's how you'd slot a card into a sorted hand: compare with the card in the middle, then with the middle of the half where it belongs, and so on. Every answer halves the range.

1. Take the first unplaced item, in insertion order, that still has a pair left to ask.
2. Compare it with the chain item closest to the middle of its range. On a tie, the better-ranked one.
3. Once its range has narrowed to one place, it joins the chain, and the next item starts.

The insertion order is shuffled once when the list is created. Items you add later are shuffled among themselves and go to the end. Without the shuffle, a list typed in a meaningful order, best first for example, would always start the same lopsided way. Separately, the duel screen decides at random which item shows on the left, so the position doesn't sway you.

### Worked example

After shuffling, the insertion order is Tacos, Sushi, Curry, Pizza, Ramen. Tacos is first, with nothing to compare against, so it starts the chain for free.

| Duel | Pair | Winner | What the app knows now |
|---|---|---|---|
| 1 | Sushi vs Tacos | Sushi | Chain: Sushi, Tacos |
| 2 | Curry vs Sushi | Sushi | Curry is below Sushi |
| 3 | Curry vs Tacos | Tacos | Chain: Sushi, Tacos, Curry |
| 4 | Pizza vs Tacos | Pizza | Pizza is above Tacos, so also above Curry |
| 5 | Pizza vs Sushi | Sushi | Chain: Sushi, Pizza, Tacos, Curry |
| 6 | Ramen vs Pizza | Pizza | Ramen is below Pizza, so also below Sushi |
| 7 | Ramen vs Tacos | Ramen | Chain: Sushi, Pizza, Ramen, Tacos, Curry. Ranked! |

- **Duel 2:** Curry could go above Sushi, between the two, or below Tacos. Sushi and Tacos are equally close to the middle, so the better-ranked Sushi is asked.
- **Duel 4:** Tacos sits right in the middle of the three. One answer rules out two places, because Tacos > Curry is already known.
- **Duel 6:** Pizza and Tacos are equally close to the middle of the four, and Pizza ranks higher.

That's 7 duels. Asking every pair would have taken 10. As arrows, the 7 answers look like this:

```mermaid
flowchart TD
  Sushi --> Pizza --> Ramen --> Tacos --> Curry
  Sushi --> Tacos
  Sushi --> Curry
  Pizza --> Tacos
```

### Neighbors always rest on a direct answer

In a ranked list, every two neighbors have a direct answer between them. If P > Q were only known through some other item X, as P > X > Q, then X would rank between P and Q, and they wouldn't be neighbors. Here: Sushi > Pizza (duel 5), Pizza > Ramen (6), Ramen > Tacos (7) and Tacos > Curry (3). This comes back in [§8](#8-confidence) and [§10](#10-changing-a-list).

## 5. Skips and parking

Sometimes you can't decide. A **skip** records nothing about the pair. The app simply looks for another route:

- **Another pivot.** It takes the chain item next closest to the middle that isn't skipped. That still narrows the range, just less evenly.
- **Parking.** If every candidate in an item's range is skipped, the item is **parked**, and the app moves on to the next unplaced item. A parked item comes back once something changes, for example when another item lands inside its range and gives it a new candidate.
- **Asking again.** Only when every unplaced item is parked does a skipped pair come back: the one skipped longest ago. If you skip it again, it goes to the back of the queue. You're never forced to answer, but the list stays *In progress* until you do.

A skip lasts until the pair gets an answer, also across reloads. The log only ever grows, so skipping a pair again adds another skip, and the newest one decides its place in the queue.

### Example

Same list, but at duel 6 you skip Ramen vs Pizza:

| Duel | Pair | Result | What the app knows now |
|---|---|---|---|
| 6 | Ramen vs Pizza | skipped | Nothing new |
| 7 | Ramen vs Tacos | Ramen | Ramen is above Tacos |
| 8 | Ramen vs Sushi | Sushi | Ramen is between Sushi and Tacos. Only Pizza is left to compare, and that's skipped, so Ramen is parked |
| 9 | Ramen vs Pizza | Pizza | Ranked! |

- **Duel 7:** Pizza and Tacos are closest to the middle. Pizza is skipped, so Tacos it is.
- **Duel 9:** No other item is waiting, so the skipped pair comes back. The duel screen points out that you skipped it before and that the ranking needs it to go on.

The skip cost one extra duel.

## 6. How many duels

Placing an item into a chain of *m* items takes at most ⌈log₂(*m* + 1)⌉ duels: there are *m* + 1 places, and every duel halves them. Ranking *n* items from scratch therefore takes at most the sum of that for *m* = 1 to *n* − 1. The first item is free.

| Items | 4 | 10 | 15 | 25 | 50 | 100 | 500 |
|---|---|---|---|---|---|---|---|
| **Simply Ranked, at most** | 5 | 25 | 45 | 94 | 237 | 573 | 3,989 |
| The best any method can promise | 5 | 22 | 41 | 84 | 215 | 525 | 3,768 |
| Every pair once | 6 | 45 | 105 | 300 | 1,225 | 4,950 | 124,750 |

The middle row is the hard limit. *n* items can be ranked in *n*! different ways (*n* × (*n* − 1) × … × 1), and one duel can at best rule out half of them. So no method can promise fewer than log₂(*n*!) duels. Binary insertion comes close to that, and in practice even closer: with a simulated user, 10 items took about 22 duels on average, 50 items about 217, and 100 items about 530.

### Duels left and progress

The duel screen shows an estimate of the duels left, assuming nothing gets skipped:

- An item whose range is down to *k* places needs at most ⌈log₂ *k*⌉ more.
- An item nothing is known about yet goes into the chain as it will be at its turn, one item longer for every item ahead of it.

**Progress** is answers so far ÷ (answers so far + duels left). New lists are at 0 %, ranked lists at 100 %.

In the example after duel 3, the chain has 3 items and Pizza and Ramen are untouched. Pizza needs at most ⌈log₂ 4⌉ = 2, and Ramen, going into a chain of 4 by then, ⌈log₂ 5⌉ = 3. So about 5 duels left, and progress is 3 ÷ 8 ≈ 38 %. It actually took 4.

## 7. Conflicts

A **conflict** is an answer that would close a loop, like Sushi > Pizza > Ramen > Sushi. A loop has no ranking, so it is never stored.

Normal ranking can't create one, because the app only asks pairs whose order is unknown. Conflicts can only come from:

- **Refine**, which checks pairs whose order is already known ([§9](#9-refine))
- **flipping** an old answer in the history
- **importing** data

### Spotting one

A new answer "W > L" closes a loop exactly when L is already known to be better than W. With the bit rows, that's a single lookup.

To show you what went wrong, the app finds the **shortest** loop. It follows the arrows from L outward one step at a time: first everything L beat directly, then everything those beat, and so on, until it reaches W (a *breadth-first search*). The first route found has the fewest steps, so the dialog lists as few answers as possible.

An **imported file** may already hold a loop, from a file edited by hand or made elsewhere. The app replays its answers in the order they were given and stops at the first one that closes a loop. That one is shown as the newest, and since all of them are in the file, any of them can go.

### Example

The list is ranked, and Refine asks Sushi vs Ramen. You pick Ramen. But Sushi > Pizza (duel 5) and Pizza > Ramen (duel 6) already put Sushi first:

> You said **Sushi > Pizza** and **Pizza > Ramen**, but now **Ramen > Sushi**. One of these has to go.

### Solving it

The dialog offers three ways out ([DESIGN §3.7](./DESIGN.md#37-conflict-dialog)): drop one of the answers, answer the pairs in the loop again, or cancel the new answer.

To help you choose, it preselects the **weakest** stored answer: the one whose relation has the lowest confidence ([§8](#8-confidence)), and the oldest on a tie. It goes by the relation, not the single answer, so an answer you gave twice, or one that other routes back up, counts as stronger than a lone one. Here Sushi > Pizza and Pizza > Ramen are both at 80 %, so the older Sushi > Pizza is preselected.

## 8. Confidence

A ranking is always definite, but some parts of it rest on more evidence than others. **Confidence** measures that, from 0 to 100 %. It never changes the order. It decides which duel Refine asks first ([§9](#9-refine)) and which answer the conflict dialog suggests dropping ([§7](#7-conflicts)).

### One arrow

One answer makes the app **D = 80 %** sure. Agreeing answers on the same pair add up, each one removing 80 % of the doubt that's left:

| Agreeing answers | 1 | 2 | 3 |
|---|---|---|---|
| Weight | 80 % | 96 % | 99.2 % |

As a formula, *k* agreeing answers give 1 − (1 − D)^*k*. **Inherited** answers, which the app adds when you delete an item from a ranked list ([§10](#10-changing-a-list)), count as 100 %: they stand for an order the deleted item had already settled.

### A route of arrows

Sushi > Pizza and Pizza > Ramen make Sushi > Ramen, but only as sure as both steps together, so their weights multiply. Routes of 1, 2 and 3 answers give 80 %, 64 % and 51 %.

### Several routes

More routes make a relation surer, as long as they are independent: they share no arrow. The relation is then only wrong if every route is wrong:

> confidence = 1 − (1 − route₁) × (1 − route₂) × …

This way of combining is called **noisy-OR**. Pizza > Tacos, for example, has a direct answer (80 %) and the route through Ramen (64 %). They share no arrow, so together: 1 − 0.2 × 0.36 = 92.8 %.

When routes overlap, not all of them can count. The app tries every set of routes that share no arrow and keeps the best result. That guarantees an answer that fits can only ever add confidence, never take it away. The more obvious rule, strongest route first and then whatever doesn't overlap it, breaks that guarantee ([§13](#13-changes)).

### Only close pairs

In a ranked list, every route from one item down to another passes only through items ranked between them. So for two items at most 3 places apart, a route has at most 3 answers, and there are at most 4 routes. The app only looks at these **local pairs**:

- They're where a ranking can actually be wrong. You rarely mix up your #3 and your #40, but #3 and #4 easily.
- They're cheap: about 3 pairs per item, each with at most 4 routes.

### Ranking strength

The ranking strength says how much of a ranked list you checked: the share of local pairs you compared directly, in a duel, in Refine or by an import. It's shown on ranked lists only.

- **Neighbors** always rest on a direct answer ([§4](#neighbors-always-rest-on-a-direct-answer)), so they count from the start.
- **Pairs 2 and 3 places apart** mostly follow from the answers between them. Comparing them directly checks those answers: if one of them was a slip, the new answer contradicts it, and the conflict dialog opens ([§7](#7-conflicts)).
- **Inherited answers** don't count, since nobody compared those two items.

It doesn't use confidence, so it can reach 100 %: a ranking with nothing left to check reads 100 %, two items right after their duel for example. It's rounded down, so it reads 100 % only then.

### Example

The ranked dishes from [§4](#worked-example) and their 9 local pairs:

| Pair | Apart | Routes | Confidence |
|---|---|---|---|
| Sushi > Pizza | 1 | direct | 80 % |
| Pizza > Ramen | 1 | direct | 80 % |
| Ramen > Tacos | 1 | direct | 80 % |
| Tacos > Curry | 1 | direct | 80 % |
| Sushi > Ramen | 2 | through Pizza | 64 % |
| Pizza > Tacos | 2 | direct, through Ramen | 92.8 % |
| Ramen > Curry | 2 | through Tacos | 64 % |
| Sushi > Tacos | 3 | direct, through Pizza, through Pizza and Ramen | 92.8 % |
| Pizza > Curry | 3 | through Tacos, through Ramen and Tacos | 64 % |

- **Sushi > Tacos:** both routes through Pizza use the arrow Sushi > Pizza, so only one of them can join the direct answer. The better one is through Pizza alone: 1 − 0.2 × 0.36 = 92.8 %.
- **Pizza > Curry:** both routes end with Tacos > Curry, so only one counts: 64 %.

Six of the nine pairs have a direct answer, so the ranking strength is 6 ÷ 9, shown as **66 %**.

For bigger lists, measured with a simulated user, a fresh ranking of 3 items sits at about **89 %**, and one of 10 or more at about **72 %**. Binary insertion compares some close items directly anyway, like Pizza > Tacos above.

## 9. Refine

Refine checks a ranked list by asking the local pairs you haven't compared directly yet.

- **Candidates:** local pairs without a direct answer that weren't asked yet in this Refine session. A pair you compared is done, so Refine never asks it again. A pair you skip waits for the next session.
- **Pick:** the lowest confidence first, so the order with the least support is checked first. On a tie, the pair further apart: it checks a longer stretch of the ranking with one answer. Then the higher-ranked pair.
- **Stop:** when no candidates are left, which is at 100 % unless you skipped some, or when you leave. A reload continues the same session, and Refine on the list page starts a new one.

In practice, pairs 3 places apart tend to come first. A neighbor only comes up when its answer is inherited, and then last, since inherited answers count as certain.

### Example

Sushi > Ramen, Ramen > Curry and Pizza > Curry have no direct answer, and all three are at 64 %. Pizza > Curry is 3 apart, so it comes first. You pick Pizza, and the ranking strength rises to 7 ÷ 9, shown as 77 %. Next up is Sushi > Ramen: still tied with Ramen > Curry, both 2 apart, but higher up. After Ramen > Curry, every local pair is compared, the strength reads 100 %, and Refine is done.

For bigger lists, Refine takes about **0.8 duels per item**, so about 15 for a list of 20.

If a Refine answer causes a conflict and you drop an answer, an item may lose its place. The list is then *In progress* again, and normal duels take over until it's ranked. Then Refine goes on.

## 10. Changing a list

The ranking is always worked out from the log, so every change is a change to the log:

| Change | What happens |
|---|---|
| **Undo** | Removes the newest answer or skip you gave. Inherited and imported answers stay. |
| **Delete an answer** | Removes it. Items that depended on it lose their place and get new duels. |
| **Flip an answer** | Swaps winner and loser. If that closes a loop, the conflict dialog opens. The answer's old direction doesn't count in that check. |
| **Add items** | They're shuffled among themselves and go to the end of the insertion order. Only the new items need duels. |
| **Rename or edit an item** | Nothing. The ranking doesn't depend on names, descriptions or images. |
| **Delete an item** | See below. |
| **Start over** | Clears every answer and skip. If the list was ranked, that ranking is kept, so the new one can show how items moved. |

### Deleting an item

From a list that's still in progress, an item goes with all its answers and skips, as if it never existed. Items that relied on it may lose their place and get new duels.

A ranked list should stay ranked. Take Pizza out of Sushi > Pizza > Ramen > Tacos > Curry, and the only route from Sushi to Ramen is gone. So before removing Pizza, the app adds an **inherited** answer Sushi > Ramen that stands in for it.

One answer is always enough. Every two neighbors in a ranked list have a direct answer between them ([§4](#neighbors-always-rest-on-a-direct-answer)), and together those answers settle the whole order. Deleting an item keeps all of them except the two that touch it. Its old neighbors become new neighbors, and they are the only pair that may need an answer. If they already have one, nothing is added: taking out Ramen leaves Pizza and Tacos next to each other, and Pizza > Tacos was answered in duel 4.

## 11. Speed

Everything the app does after an answer (following the arrows, building the chain and ranges, picking the next duel, estimating the rest) takes about 2 ms for 500 items on a desktop computer. A Refine answer, which also works out confidence again, takes about 4 to 5 ms. The budget is 16 ms on a mid-range phone, one frame of a smooth 60 fps animation. With the processor slowed down to a quarter, as a stand-in for such a phone, it takes about 4 ms, and a Refine answer about 12 ms. An automated benchmark checks the budget.

Two things keep it fast:

- **The bit rows.** "Is A better than B?" is a single bit, and combining two rows handles 32 items in one step.
- **Close pairs only.** Confidence looks at about 3 pairs per item, with at most 4 routes each.

## 12. Parameters

All of them are in [`engine/confidence.ts`](../engine/confidence.ts):

| Name | Value | Meaning |
|---|---|---|
| D (`ANSWER_WEIGHT`) | 0.8 | How sure one answer from a duel, Refine or an import makes the app |
| `INHERITED_WEIGHT` | 1 | Inherited answers are certain |
| `LOCAL_DISTANCE` | 3 | Pairs up to this many places apart are local: they make up the ranking strength, and Refine asks them |

Routes longer than `LOCAL_DISTANCE` answers aren't counted, for any pair. Changes to these values, or to how they're used, go into [§13](#13-changes) with the reason.

## 13. Changes

### D lowered from 0.9 to 0.8

*December 2026, before 1.0.0.*

The design started with D = 0.9. With it, a fresh ranking already sat at about 92 %, and Refine reached 95 % with about 0.5 duels per item, so it had hardly anything left to check. With 0.8, a fresh ranking starts at about 82 %, close to the 81 % the design aimed for, and Refine does a real check at about 1.3 duels per item.

### The best set of routes, not the strongest first

*December 2026, before 1.0.0.*

The design first said: take the strongest route, then the next strongest that shares no arrow with the ones taken, and so on. That can make confidence **drop** when an answer that fits is added.

Take four items a > b > c > d. The pairs a > b and c > d were answered twice (96 % each), b > c, a > c and b > d once (80 % each). For a > d, there are three routes:

- a > b > d and a > c > d: 96 % × 80 % = 76.8 % each. They share no arrow, so together 94.6 %.
- a > b > c > d: 96 % × 80 % × 96 % = 73.7 %, overlapping both.

Now b > c gets a second answer. The long route rises to 96 % × 96 % × 96 % = 88.5 % and becomes the strongest. Taken first, it blocks both short routes, so a > d would fall from 94.6 % to 88.5 %, although the new answer only agreed with what was known. Trying every set keeps it at 94.6 %. With at most 4 routes there are only 15 sets to try.

### Ranking strength counts the pairs you compared

*December 2026, before 1.0.0.*

The ranking strength used to be the average confidence of the local pairs, and Refine asked until it reached 95 %, shown as 100 %. That didn't read right. Confidence never reaches 100 %, so two items ranked by their only duel showed 84 %, although there was nothing left to ask. And to reach its target, Refine had to ask some pairs a second time.

Now it's the share of local pairs compared directly. A ranking with nothing left to check reads 100 %, and Refine asks only the missing pairs, about 0.8 duels per item instead of 1.3, never the same one twice. Confidence still decides which pair comes first. The item indicator, which averaged confidence too, was dropped. One that counts compared pairs is a future idea ([DESIGN §18](./DESIGN.md#18-out-of-scope-and-future-ideas)).

## 14. Where to find it in the code

The engine is plain TypeScript, without any browser or framework code, so every part can be tested on its own.

| Topic | File |
|---|---|
| Answers, skips and the log | [`engine/types.ts`](../engine/types.ts), [`engine/log.ts`](../engine/log.ts) |
| Answer graph and shortest route | [`engine/graph.ts`](../engine/graph.ts) |
| Bit rows | [`engine/bitset.ts`](../engine/bitset.ts) |
| Following the arrows, comparable pairs | [`engine/knowledge.ts`](../engine/knowledge.ts) |
| Chain, ranges, status and progress | [`engine/analysis.ts`](../engine/analysis.ts) |
| Duel counts | [`engine/estimate.ts`](../engine/estimate.ts) |
| The next duel | [`engine/scheduler.ts`](../engine/scheduler.ts) |
| Conflicts | [`engine/cycles.ts`](../engine/cycles.ts) |
| Confidence and Refine | [`engine/confidence.ts`](../engine/confidence.ts) |
| Undo, delete, flip, add, start over | [`engine/lifecycle.ts`](../engine/lifecycle.ts) |

The tests in [`tests/engine/`](../tests/engine/) check the examples above and play thousands of random lists against a simulated user. Among other things, they check that it always ends with the exact hidden order, never asks a pair whose order is known, and never needs more duels than the table in [§6](#6-how-many-duels). [`tests/benchmark/engine.test.ts`](../tests/benchmark/engine.test.ts) checks the speed.
