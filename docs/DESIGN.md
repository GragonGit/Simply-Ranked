# Simply Ranked: Design Document

| | |
|---|---|
| **Status** | Implemented in v1.0.0 |
| **Last updated** | 2026-12-04 |
| **Implementation plan** | [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) |
| **Algorithm deep dive** | [ALGORITHM.md](./ALGORITHM.md) |

This document describes **what** Simply Ranked is, **how** it behaves and **why** it is built the way it is.
It is the reference for every implementation step. If the code and this document disagree, one of them has a bug, so fix whichever one is wrong.

---

## Table of contents

1. [Overview](#1-overview)
2. [Glossary](#2-glossary)
3. [User experience](#3-user-experience)
4. [Ranking engine](#4-ranking-engine)
5. [Data and persistence](#5-data-and-persistence)
6. [Images](#6-images)
7. [Import and export](#7-import-and-export)
8. [Architecture and tech stack](#8-architecture-and-tech-stack)
9. [Design system](#9-design-system)
10. [Internationalization](#10-internationalization)
11. [Quality bar](#11-quality-bar)
12. [Testing](#12-testing)
13. [Build, CI and deployment](#13-build-ci-and-deployment)
14. [Repository and conventions](#14-repository-and-conventions)
15. [Limits](#15-limits)
16. [Decision log](#16-decision-log)
17. [Risks and open points](#17-risks-and-open-points)
18. [Out of scope and future ideas](#18-out-of-scope-and-future-ideas)

---

## 1. Overview

**Simply Ranked** turns any list of things (shows, songs, animals, noodles, whatever) into a definite ranking by asking simple **1-on-1 duels**: *"Which one do you prefer?"*

- The app picks the duels **smartly**. Anything that can be inferred is never asked, so a list of 10 things takes at most 25 duels instead of 45.
- Users may **skip** duels they can't decide. The app finds another route to the answer.
- The final ranking has **no ties** and **never contains contradictions**. Resolving indecision is the point of the app.
- **Everything stays in the browser.** There is no account, no server and no tracking. Lists can be exported and imported as files.

### Goals

- A definite, strict ranking with as few duels as possible.
- Skips and contradictions are handled gracefully, without ever leaving the list in a broken state.
- Instant and private: works on GitHub Pages as a static site, with data stored locally.
- Pleasant on phones and desktops, fully keyboard-accessible, in English and German.
- Installable as an app on phones and desktops, and usable offline (PWA, see [§8.4](#84-installable-app-pwa)).
- A clean public repository that is easy to contribute to.

### Non-goals (v1)

Accounts, cloud sync, collaboration or group voting, ties, tier lists, share links, image export, manual drag-and-drop reordering, analytics. See [§18](#18-out-of-scope-and-future-ideas).

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **List** | A named collection of items that gets ranked. |
| **Item** | One thing in a list: a name, an optional description and an optional image. |
| **Duel** | A question showing two items: *which one is better?* |
| **Answer** | A recorded duel result `winner > loser`. Answers are the only source of truth for the order. |
| **Skip** | "Can't decide right now" for a pair. Not an answer: the engine looks for another route. |
| **Relation** | Known order between two items, either **direct** (answered) or **implied** (through a chain of answers). |
| **Chain** | The totally ordered set of **placed** items, i.e. the current (provisional) ranking. |
| **Unplaced item** | An item whose order is not yet known against every chain item. It has a **range**, e.g. "between #3 and #7". |
| **Parked item** | An unplaced item whose range contains only skipped candidates. It waits until something changes. |
| **Conflict** | An answer that would create a cycle (A > B > C > A). Never stored. |
| **Confidence** | 0–100 % for a relation, based on how much independent evidence supports it. It never changes the order. |
| **Ranking strength** | The average confidence of the *local* relations of a ranked list (items up to 3 places apart). |
| **Refine** | Rerank mode that asks the duels that raise ranking strength the most. |
| **Start over** | Rerank mode that clears all answers but keeps the items. The previous ranking is saved for comparison. |

---

## 3. User experience

### 3.1 Pages and routes

| Route | Page | Notes |
|---|---|---|
| `/` | Home | List cards, New list, Import |
| `/lists/new` | Create list | Bulk entry |
| `/lists/[id]` | List | Ranking view, items, actions |
| `/lists/[id]/duel` | Duel screen | `?mode=refine` for Refine |
| `/lists/[id]/history` | History | Undo, flip, delete answers |
| `/settings` | Settings | Language, theme, backup and restore, storage, delete all |
| `/about` | About | How it works, "your data stays in your browser", repo link |
| `/dev/ui` | Component playground | **Development builds only** |
| `/[...slug]` | Not found | Friendly 404. An unknown list ID shows "List not found" |

Global layout:
- **Header**: logo (Lucide `trophy` icon plus the "Simply Ranked" wordmark), with links to About and Settings.
- **Footer**: `vX.Y.Z` (links to the changelog), a GitHub link, and a discreet **Impressum & Datenschutz** link (EN label: *Legal notice & privacy*) to <https://gragongit.github.io/Info/>. That page also covers privacy, so the app has no separate privacy page.

### 3.2 Home

- A grid of **list cards**, sorted by last activity (newest first). Each card shows:
  - the title and item count
  - a **status badge**: *New* · *In progress* · *Ranked*
  - a **progress bar** while in progress
  - a thumbnail: the top-ranked item's image, or the first item with an image, or a generated monogram
- Primary button **New list**, secondary button **Import**.
- Card menu: **Open**, **Continue** (goes to the duel screen), **Duplicate** (*with progress* or *fresh*), **Export**, **Delete** (with confirmation).
- **Empty state**: a short explainer and "Try an example" buttons for the [example lists](#311-example-lists).
- No search or filter in v1.
- A **backup reminder** banner appears here when needed (see [§5.6](#56-data-safety)).

### 3.3 Create list

One page:
- **Title** (required) and **description** (optional).
- A large **"one item per line"** textarea:
  - an optional `Name | Description` syntax per line
  - a dropped `.txt` or `.csv` file fills it (CSV: the first column is the name, the optional second column is the description)
  - empty lines are ignored and whitespace is trimmed
- Live feedback:
  - item count
  - **expected duel count** ("~25 duels")
  - a **warning above 50 items** ("Large list: about 237 duels")
  - a hard limit of 500
  - **duplicate names highlighted** (case-insensitive). Saving is blocked until duplicates are resolved, with a "Remove duplicates" quick action.
- Images and descriptions can be added or edited afterwards, per item, on the list page.

### 3.4 List page

- **Header**: title, description (editable in a dialog), status badge, progress or strength.
- **Primary action** depends on the state:

  | State | Primary action | Secondary actions |
  |---|---|---|
  | New (< 2 items) | *Add items* ("Add at least 2 items") | Edit |
  | New | **Start ranking** | Add items, Edit, Export, Duplicate, Delete |
  | In progress | **Continue** ("~12 duels left") | Add items, History, Start over, Export, … |
  | Ranked | **Refine** | Start over, Add items, History, Export, … |

- **Ranking view** ([§3.6](#36-ranking-view)).
- **Items section**:
  - add items (same bulk input as on the create page, with a duel estimate for the new items)
  - edit an item in a dialog (name, description, image)
  - delete an item (with confirmation; the consequences are described in [§4.9](#49-item-lifecycle))

### 3.5 Duel screen

- **Two large cards** of equal size, side by side on every screen. On phones that keeps both items visible without scrolling and matches `←` and `→`. Each card shows the image (or a monogram), the name and the description.
- **Left/right placement is randomized** for every duel to avoid position bias.
- Controls and shortcuts:

  | Action | Mouse / touch | Keyboard |
  |---|---|---|
  | Pick left | Click or tap the card | `←` |
  | Pick right | Click or tap the card | `→` |
  | Skip | "Skip" button | `Space` |
  | Undo (multi-step) | "Undo" button | `Ctrl+Z` / `⌘Z` |
  | Leave | "Done for now" | `Esc` |

  Shortcuts are inactive while a dialog is open or a text field has focus. A small legend shows them using `UiKbd`, only on devices that can hover (where a keyboard is likely).
- **Progress**: "Duel 12 · ~13 left" plus a progress bar (done ÷ (done + estimated remaining)). In Refine mode it shows ranking strength against the target.
- **Every answer is saved instantly.** Leaving and coming back continues exactly where you left off.
- When a skipped pair comes back and is the only way forward, a hint says so ("This is the last missing comparison"). Skip still works.
- **Completion**: a short celebration (a home-made canvas confetti burst, replaced by a calm fade with `prefers-reduced-motion`), then the ranking.
- Screen readers: a polite live region announces progress and the result of each answer.

### 3.6 Ranking view

- **Ranked**:
  - a numbered list with the **top 3 highlighted podium-style**
  - each item **expands** (tap the row) to show its direct duels ("Beat X, Y" and "Lost to Z") and the item's Edit and Delete actions
  - shows **ranking strength** ("Ranking strength 84 %"), with a subtle per-item confidence indicator (three dots: low, medium, high)
  - if a previous ranking exists (after *Start over*), each item shows its **movement**: ↑3, ↓1, =, or *new*
  - *Clear comparison* removes the saved previous ranking
- **In progress**:
  - placed items are numbered and marked **provisional**
  - an **"Not yet placed"** group shows each unplaced item's known range ("between #3 and #7", "below #5", "above #2", "could go anywhere"), in the order they get their duels
  - rows expand like in a ranked list
- **New**: the plain item list in the order it was entered, with Edit and Delete on every row.
- **Copy and export** buttons for the ranking: text, Markdown, CSV and clipboard ([§7](#7-import-and-export)).

### 3.7 Conflict dialog

Shown whenever an answer would create a cycle ([§4.6](#46-conflicts-no-cycles-ever)):

> You said **A > B** and **B > C**, but now **C > A**. One of these has to go.

- **Drop an answer**: radio list of the answers in the shortest cycle. The **weakest** one (lowest confidence) is pre-selected. Dropping a stored step can leave another cycle, so the check runs again until none is left.
  - For a flip, dropping the flipped answer itself deletes the answer.
- **Ask me again**: asks every pair of the cycle again, one after another, inside the dialog (sides shuffled). Only then are the cycle's answers replaced by the fresh ones, so cancelling halfway changes nothing. If the fresh answers form a cycle again, the dialog comes back without this option.
- **Cancel**: discards the new answer (for a flip: keeps the original; for an import: aborts the import).
- One app-wide dialog serves every source of conflicts (`useConflictDialog`, `useConflictResolution`).

Cycles are never saved.

### 3.8 History

- All answers, newest first: "#42 · *Pizza* beat *Sushi* · 2 days ago", with the source (duel, refine, inherited, import) shown as a badge. Skips are not listed.
- Reached from the list page's menu.
- Actions per answer:
  - **Flip** (may open the conflict dialog)
  - **Delete** (may unplace items, which moves the list back to *In progress*)
- Both actions ask for confirmation and are **not** part of the duel undo stack.

### 3.9 Reranking

- **Refine** (main action on ranked lists):
  - asks the duels that raise ranking strength the most (lowest-confidence local relation first, see [§4.8](#48-refine))
  - never repeats a pair within one Refine session
  - stops automatically at **95 % strength**, or whenever the user leaves
  - contradictions open the conflict dialog
  - the duel screen shows the strength against the goal instead of the duel counter
  - shown on the list page only while something is left to ask. A running session shows *Continue refining*.
- **Start over** (list page menu, once a list has answers):
  - confirmation dialog
  - clears all answers, skips and Refine state, but keeps items and images, so the list is *New* again
  - if the list was ranked, its order is saved as the **previous ranking** and movement is shown once the list is ranked again ([§3.6](#36-ranking-view))

### 3.10 Settings and About

- **Settings**:
  - language (EN / DE)
  - theme (**Dark**, which is the default, Light, or System)
  - **download full backup** and **restore from backup**
  - storage usage: the lists against the ~5 MB localStorage quota, and everything with images and the offline app (`navigator.storage.estimate()`)
  - **delete all data** (double confirmation): every `simply-ranked:` key, settings included, and the image database. It also works on data from a newer version, as a way out.
- **About**:
  - what Simply Ranked is and how the duels work, in brief
  - "Your data never leaves your browser"
  - a note to back up regularly, especially on Safari and iOS
  - a link to the repository and `ALGORITHM.md`

### 3.11 Example lists

Text only, created in the current UI language as a normal list (they are not re-translated later):

| Example | Items | Max duels |
|---|---|---|
| Seasons / Jahreszeiten | 4 | 5 |
| Pizza toppings / Pizzabeläge | 10 | 25 |
| Fruits / Obst | 15 | 45 |

---

## 4. Ranking engine

### 4.1 Principles

- **Pure TypeScript** in `engine/`, with **no Vue, Nuxt or browser APIs**. It is deterministic given its inputs, fully unit- and property-tested, and documented in [ALGORITHM.md](./ALGORITHM.md).
  - Enforced by `engine/tsconfig.json` (only the ES library, so a browser or Node global fails the typecheck) and `tests/unit/engine-imports.test.ts` (imports only from `engine/`).
- **Event-sourced.** The order is *derived* from the answer log and never stored as truth. Undo, flip, delete and import are therefore just log edits followed by recomputation.
- **No ties.** Every pair must end up strictly ordered.
- **No cycles, ever.** Every write is checked first.
- **Confidence never changes the order.** It only drives indicators, Refine and conflict suggestions.

### 4.2 Inputs and knowledge

```ts
interface EngineInput {
  order: ItemId[]     // insertion order (shuffled once, see §4.4)
  answers: Answer[]   // { winner, loser, source, weight? } — chronological
  skips: Skip[]       // active skips { a, b, at } — chronological
}
```

1. Map item IDs to dense indices `0..n-1`.
2. Build the **answer graph**: an edge `winner → loser` for each answer. Several agreeing answers on the same pair add up as evidence, see [§4.7](#47-confidence).
3. Compute the **transitive closure** with **bitsets** (`Uint32Array` rows). Process nodes in reverse topological order and set `reach[v] = OR(reach[c] | bit(c))` over the children `c`. For n = 500 that is about 31 KB of memory and well under a millisecond.
4. `a` and `b` are **comparable** if `reach[a] ∋ b` or `reach[b] ∋ a`.

### 4.3 Placement: chain and ranges

The chain is derived from knowledge alone, so it stays correct after any log edit:

1. Walk the items in **insertion order**. An item joins the chain if it is comparable to **every** current chain member. Its position follows from the closure.
2. Otherwise it stays **unplaced**. Because the chain is totally ordered and the closure is transitive, the chain items known to be *better* form a prefix and those known to be *worse* form a suffix. Its **range** is the slots in between.
3. One pass is enough. The chain only grows and the closure is fixed during an analysis, so an item that missed the chain never fits it later. Implied knowledge ("A ? B, but A > C > B") is already in the closure.
4. **Status**:
   - *New*: no answers (this includes lists with fewer than 2 items)
   - *Ranked*: every item is placed (the closure is a total order)
   - *In progress*: anything else

### 4.4 Scheduler: binary insertion with skips

- **Insertion order** is shuffled once when the list is created and stored in `order`. Items added later are shuffled as a batch and appended. Left/right placement is randomized separately by the UI.
- **Next duel**:
  1. Take the first unplaced item `x` (in insertion order) whose range contains a **non-skipped** candidate.
  2. Pivot = the candidate chain item **closest to the middle** of `x`'s range that is not skipped against `x` (this is a binary search). On a tie, the better-ranked one.
  3. If every candidate in `x`'s range is skipped, `x` is **parked**, and the scheduler moves on to the next unplaced item.
  4. If **all** unplaced items are parked, re-ask the **oldest skipped pair** among them. A pair's age counts from its latest skip, so skipping it again moves it to the back of the queue. The list stays *In progress* until it is answered; the user is never forced to answer.
- **Never asks a known pair.** Comparable pairs are excluded by construction.
- **Invariant**: when an item is placed, its immediate chain neighbors were compared with it directly (they were the last pivots of the binary search). In a fresh ranking, every adjacent pair therefore rests on a real answer.
- A skip is "active" until an answer for that pair exists. Skips are persisted, so they survive reloads.

### 4.5 Duel estimates and progress

Inserting into a chain of `m` items costs at most `⌈log₂(m + 1)⌉` duels. Worst case for `n` fresh items: `Σ_{m=1}^{n−1} ⌈log₂(m + 1)⌉`. That is close to the information-theoretic minimum `log₂(n!)`.

| Items | 4 | 10 | 15 | 25 | 50 | 100 | 500 |
|---|---|---|---|---|---|---|---|
| Max duels | 5 | 25 | 45 | 94 | 237 | 573 | 3,989 |

- **Remaining estimate** walks the unplaced queue. Items with a narrowed range use `⌈log₂(range slots)⌉`. Fresh items use the chain size at their turn (the chain grows by one per item before them).
- **Progress** = `done ÷ (done + remaining)`, with `done` = the number of answers. New lists are at 0, ranked lists at 1.
- The UI shows the estimate on create, when adding items, and on the duel screen, with the >50 warning ([§3.3](#33-create-list)).

### 4.6 Conflicts: no cycles, ever

Normal ranking **cannot** create a cycle because known pairs are never asked. Cycles can only come from:
- (i) **Refine** answers
- (ii) **flipping** an answer in the history view
- (iii) **imported** data

Check for every new edge `w → l`: a cycle exists if `reach[l] ∋ w`. The **shortest cycle** is a breadth-first search from `l` to `w` in the answer graph, plus the new edge.

Resolution is described in [§3.7](#37-conflict-dialog):
- **Weakest answer** = the cycle edge whose relation has the lowest confidence ([§4.7](#47-confidence)). On a tie, the **oldest** answer is pre-selected. The new answer counts as one fresh answer and as the newest.
  - Dropping a step drops all of its answers: agreeing answers on the same pair would keep the cycle alive.
- **Imports**: the import flow detects cycles before saving and resolves them one at a time through the dialog. The list is only saved once it has no cycles.

### 4.7 Confidence

Confidence is a quality layer on top of the order. It is calculated like this:

- **Edge weight** of a direct relation with `k` agreeing answers: `w = 1 − (1 − D)^k`, with `D = 0.9` for duel, refine and import answers.
- **Inherited** edges (from deleting an item on a ranked list, [§4.9](#49-item-lifecycle)) have `w = 1.0`.
- **Path confidence** = the product of its edge weights, so it decays with each step: `0.9 → 0.81 → 0.729`.
- **Relation confidence** = noisy-OR over the strongest combination of **edge-disjoint** supporting paths of at most 3 answers: `1 − Π(1 − c_path)`. Every combination is tried, which is cheap: a local pair on a ranked list has at most 4 paths. Because it is a maximum, a fitting answer can only raise it.
  - A greedy pick (strongest path first) was the original idea. It can drop, though: one strong new path may share an answer with two weaker ones and push both out. Only graphs denser than 8 paths per pair still use it, which only the conflict suggestion on imported data can meet.
- **Local relations only.** In a ranked list, every path from item `i` to item `j` runs through items ranked between them. Restricting the calculation to pairs up to **3 places apart** (`d ≤ 3`) means at most 2 intermediates, so path enumeration is exact and cheap (about `3n` pairs).
- **Ranking strength** = mean confidence over all pairs with `1 ≤ d ≤ 3`. It is shown on ranked lists only.
- **Item indicator** = mean confidence of the item's local pairs. Thresholds: high ≥ 0.95, medium ≥ 0.85, low below that (tunable).

Numbers with these parameters:
- With **only neighbor answers**, a ranking would sit at about **81 %** strength (0.9 / 0.81 / 0.729 for distances 1 / 2 / 3). Answering every distance-2 and distance-3 pair directly raises that to about **96 %**.
- **Measured** on real binary-insertion rankings (list sizes 5 to 100): a **fresh ranking** sits at about **91 %** (88–95 %), because the binary search leaves extra direct answers between nearby items. **Refine** then reaches 95 % after about **0.5 duels per item**. The first estimate of 2 Refine duels per item assumed neighbor-only answers. `tests/engine/confidence.test.ts` pins these numbers on fixed lists.

> The parameters (`D`, distance window, thresholds, target) are constants in `engine/confidence.ts` and may be tuned. Changes are recorded in [ALGORITHM.md §11](./ALGORITHM.md#11-parameters).

### 4.8 Refine

- Only available for **ranked** lists.
- **Candidates**: all pairs with `d ≤ 3` that have not been asked in the current Refine session.
- **Pick**: lowest confidence first. Ties go to the larger distance first (more informative), then the higher-ranked pair.
- In practice, distance-3 and distance-2 pairs come first, and re-checks of direct neighbors come last.
- A session pauses when the user leaves. It ends at **strength ≥ 95 %** or when no candidates are left, and only then. Session state (the pairs asked so far) is persisted, so leaving and returning continues the same session (*Continue refining*). After a session ended, Refine starts a new one.
- If a Refine answer causes a conflict and an answer is dropped, an item may lose its position. The list then goes back to *In progress* and normal scheduling takes over.

### 4.9 Item lifecycle

| Change | Effect |
|---|---|
| **Add items** | Appended to `order` (the batch shuffled). A ranked list becomes *In progress*; only the new items need duels (~⌈log₂(m+1)⌉ each). |
| **Rename / edit / change image** | No effect on the ranking. |
| **Delete item from a *ranked* list** | Before removal, for the item's chain neighbors `P > X > Q`: if `P > Q` is not implied without `X`, add an **inherited** answer `P → Q` (weight 1.0). Then remove `X` and its answers and skips. The list **stays ranked**. |
| **Delete item from a *partly ranked* list** | Remove `X` with all its answers and skips, **as if it never existed**. Affected items may become unplaced and get re-duelled. |
| **Delete answer (history)** | Recompute. Items may become unplaced, and the status may drop to *In progress*. |
| **Flip answer (history)** | Swap winner and loser, check for cycles (the old edge is ignored for the check), and open the conflict dialog if needed. |
| **Undo (duel screen)** | Removes the newest log entry (answer or skip) from the user. Inherited and imported answers are never undone this way. Undoing a Refine answer lets its pair be asked again in the session. |
| **Start over** | Snapshot the ranking if ranked; clear answers, skips and Refine state. |

### 4.10 Performance

- Engine work per answer (closure, placement, next duel, estimate) takes **< 16 ms for 500 items** on a mid-range phone. `tests/benchmark/engine.test.ts` checks this with a generous margin (about 2 ms on a desktop, about 5 ms for a Refine answer, which also rates every local pair). It runs on its own via `npm run test:bench`, because coverage slows code down about tenfold.
- Analysis is memoized per list revision. The UI never recomputes on render.

### 4.11 Public API

```ts
// engine/index.ts
export function buildKnowledge(input: EngineInput): Knowledge   // graph + closure; throws CycleError
export function isBetter(knowledge: Knowledge, a: ItemId, b: ItemId): boolean
export function comparable(knowledge: Knowledge, a: ItemId, b: ItemId): boolean
export function checkAnswer(knowledge: Knowledge, winner: ItemId, loser: ItemId): AnswerCheck
//   → { ok: true } | { ok: false, cycle: CycleEdge[] }   (the new answer first, then the stored ones)
//   with confidence (§4.7), a failed check also suggests the answer to drop (§4.6)
export function analyze(input: EngineInput, knowledge?: Knowledge): Analysis
//   → { status, chain: ItemId[] (best first), unplaced: { id, range: [lo, hi], parked }[],
//       remainingEstimate, progress }   (range: the chain slots lo..hi it may still go into)
export function nextDuel(input: EngineInput, analysis?: Analysis): Duel | null
//   → { a, b, kind: 'insert' | 'reask' } | null when ranked
export function estimateDuels(itemCount: number, chainSize = 0): number   // worst case, the §4.5 table
export function confidence(knowledge: Knowledge, a: ItemId, b: ItemId): number
export function assessRanking(knowledge: Knowledge, analysis: Analysis): RankingAssessment | null
//   → { strength, pairs: { better, worse, distance, confidence }[], items: Map<ItemId, { confidence, level }> }
//     (null unless ranked)
export function nextRefineDuel(knowledge: Knowledge, analysis: Analysis, asked: [ItemId, ItemId][]): Duel | null
//   → { a, b, kind: 'refine' }, the weakest local pair not asked yet (§4.8). Null at REFINE_TARGET or when every local pair was asked

// Changes (§4.9) work on the ranking side of a list, { order, log, refine, previousRanking }, and return a new one.
export function toEngineInput(state: RankingState): EngineInput   // every answer, plus the skips still active
export function newRankingState(items: ItemId[], random: () => number): RankingState
export function addItems(state: RankingState, items: ItemId[], random: () => number): RankingState
export function undo(state: RankingState): { state: RankingState, undone: LogEntry | null }
export function canUndo(state: RankingState): boolean
export function deleteAnswer(state: RankingState, answerId: string): RankingState
export function flipAnswer(state: RankingState, answerId: string): { ok: true, state } | { ok: false, cycle, suggestedDrop }
export function deleteItem(state: RankingState, item: ItemId, make: { now, newId }): RankingState
export function startOver(state: RankingState): RankingState
```

This is a summary. `engine/index.ts` and the doc comments behind it are the reference. The ideas: pure functions, IDs in and out. The tuning constants (`ANSWER_WEIGHT`, `REFINE_TARGET`, …, see [ALGORITHM.md §11](ALGORITHM.md#11-parameters)) are exported too.

---

## 5. Data and persistence

### 5.1 Model (schema v1)

```ts
type ListId = string                // 10-char random base36 (crypto.getRandomValues)
type ItemId = string                // same, unique within its list
type Timestamp = number             // epoch ms

interface RankingList {
  id: ListId
  title: string
  description?: string
  createdAt: Timestamp
  updatedAt: Timestamp
  items: Item[]                     // display order = as entered
  order: ItemId[]                   // insertion order for the engine
  log: LogEntry[]                   // chronological
  refine: { startedAt: Timestamp, asked: [ItemId, ItemId][] } | null
  previousRanking: { rankedAt: Timestamp, order: ItemId[] } | null
}

interface Item {
  id: ItemId
  name: string                      // unique per list, case-insensitive
  description?: string
  image?: { kind: 'url', url: string } | { kind: 'stored', key: string }
  createdAt: Timestamp
}

type LogEntry =
  | { kind: 'answer', id: string, winner: ItemId, loser: ItemId, at: Timestamp,
      source: 'duel' | 'refine' | 'inherited' | 'import' }
  | { kind: 'skip', id: string, a: ItemId, b: ItemId, at: Timestamp }
```

Short IDs and numeric timestamps keep lists small: about 70 bytes per answer, so a 50-item list is roughly 20 KB.

### 5.2 Storage layout

GitHub Pages serves **all** `gragongit.github.io/*` projects from **one origin**. They share localStorage and its ~5 MB quota, so **every key is prefixed**.

| Where | Key | Content |
|---|---|---|
| localStorage | `simply-ranked:meta` | `{ schemaVersion, listIds, lastBackupAt?, changedSinceBackupAt?, reminderSnoozedUntil? }` |
| localStorage | `simply-ranked:list:<id>` | One `RankingList` per key (small, independent writes) |
| localStorage | `simply-ranked:settings` | `{ locale?, colorMode }` |
| IndexedDB | DB `simply-ranked`, store `images` | `{ key, blob, type, width, height, bytes, createdAt }` |

### 5.3 State management

- A **Pinia** store `lists` holds all lists in memory and exposes actions (`createList`, `answer`, `skip`, `undo`, …). A `settings` store holds locale and theme.
- A thin **persistence layer** (no plugin):
  - load on startup, running migrations
  - debounced write per changed list (~150 ms, flushed on `pagehide`)
  - catch `QuotaExceededError` and show a clear toast instead of failing silently. The app keeps working from memory, and the toast (with a *Download backup* button) stays until a write works again. Blocked storage gets its own toast.
- Engine results are computed through memoized getters keyed by list revision. Every change replaces the list object, so the cache is a `WeakMap` keyed by it. Lists sit as plain objects in a shallow ref, so the engine never works through Vue's reactive proxies.
- Lists that can't be read are skipped and reported, and a lost `meta` is rebuilt from the list keys.

### 5.4 Schema versioning and migrations

- `schemaVersion` lives in `meta` and in every export.
- `migrations: Record<number, (data) => data>` upgrades step by step on load and on import.
- Data from a **newer** schema than the app knows is rejected with a readable message. The app then writes nothing, so that data stays intact.

### 5.5 Cross-tab sync

The `storage` event reloads the changed list key into the store, and the **last write wins**. An open duel screen recomputes its next pair after a reload. A new list's `meta` arrives before its list key (the list is saved after the short write delay), so both events can add it.

### 5.6 Data safety

- **Safari and every iOS browser delete site storage after 7 days without a visit.** Other browsers may evict under storage pressure. Mitigations:
  - `navigator.storage.persist()` is requested **when the first list is created**, in context. It is not requested on load, because Firefox shows a permission prompt.
  - **Backup reminder**: if there are changes since the last backup and the last backup (or the first unsaved change) is ≥ 7 days old, a dismissible banner offers a one-click full backup. Dismissing it snoozes the banner for 7 days.
  - Settings shows storage usage ([§3.10](#310-settings-and-about)).
  - **Installing the app** ([§8.4](#84-installable-app-pwa)) lifts the 7-day rule on iPhone and iPad.
- **Orphaned images** (no longer referenced by any item) are garbage-collected when the browser is idle after startup.
  - Images younger than an hour are kept, because another tab may have stored one whose list it hasn't saved yet.
  - Nothing is deleted while some list can't be read (or comes from a newer app version), since it may refer to images too.

---

## 6. Images

- **Sources**: file picker, drag & drop, **paste from clipboard**, or an **image URL**.
- **Uploads**:
  - any format the browser can decode, input ≤ 20 MB
  - decoded with `createImageBitmap` and resized to at most **512 px** on the longest side
  - encoded as **WebP, quality ≈ 0.82**. If the browser can't encode WebP (check `blob.type`; Safari), the fallback is **JPEG 0.82**, or **PNG** if the image has transparency.
  - stored in IndexedDB, and the item stores `{ kind: 'stored', key }`
  - GIFs keep their first frame
- **URL images**:
  - only `http(s)` URLs
  - rendered with `loading="lazy"` and `referrerpolicy="no-referrer"`
  - stored and exported as the URL (they usually can't be embedded because of CORS)
  - a broken URL falls back to the monogram
  - note: the third-party host sees the visitor's request, which is mentioned on the About page
- **Display (`ItemAvatar`)**:
  - the **whole image, uncropped**, centered over a blurred, enlarged copy of itself
  - without an image: a **monogram** (initials) on a background color derived from a hash of the name, with contrast checked
  - duel cards always have the same size, whether or not an item has an image
- **Duplicating a list** copies its stored images to new keys, so lists never share image records.

---

## 7. Import and export

### 7.1 JSON (lists and backups)

```jsonc
{
  "app": "simply-ranked",
  "kind": "list",               // or "backup"
  "schemaVersion": 1,
  "appVersion": "0.13.0",
  "exportedAt": 1764075600000,
  "lists": [ /* RankingList */ ],
  "images": { "<key>": "data:image/webp;base64,…" }   // embedded uploads
}
```

- **Export**: one list from its card menu or list page menu (*Download list file*); a **full backup** from Settings, which also records `lastBackupAt` and clears `changedSinceBackupAt`. The file name is `simply-ranked-<slug>-<yyyy-mm-dd>.json`, with `backup` as the slug for backups. An image that can't be read is left out, and its item shows the monogram.
- **Import** (Home, next to *New list* and in the empty state):
  - validated with **Zod**, which is **lazy-loaded** with the import code (its own chunk, about 100 KB)
  - migrated to the current schema, then checked beyond the schema: the order holds every item once, item names are unique, answers name known items, list IDs are unique within the file
  - cycles resolved via the conflict dialog **before** saving ([§4.6](#46-conflicts-no-cycles-ever)). *Ask me again* replaces the cycle's answers with fresh duel answers
  - a list ID that already exists asks **Replace** or **Import as copy** (the copy gets a new list ID, new image keys and the title "… (copy)")
  - every question is asked before anything is saved, so cancelling any of them leaves everything unchanged
  - a corrupt file is rejected with a readable error: not a Simply Ranked file, from a newer version, or damaged
  - images that are missing, not base64 images or not decodable are left off their items (monogram instead)
- **Restore from backup** (Settings) offers **Merge** (the import rules above, per list) or **Replace everything** (double confirmation). Replacing deletes the lists that aren't in the backup; their images go with the next orphan cleanup.

### 7.2 Plain-text import

On the create page (and in *Add items*): paste text or drop a `.txt` / `.csv` file with one item per line and the optional `Name | Description` syntax ([§3.3](#33-create-list)).

### 7.3 Ranking export

From the ranking view (*Export ranking*, a dialog with a preview): **Copy** to the clipboard or **download** as:
- **Text**: `1. Name: Description` (a colon instead of a dash, following the text style in [§10](#10-internationalization))
- **Markdown**: a numbered list with a title heading, formatting characters escaped
- **CSV**: `rank,name,description`, RFC 4180 quoting, CRLF line ends

Ranking exports are available for in-progress lists too, marked *provisional*: in the title line (text, Markdown) and in the file name. Unplaced items follow under *Not yet placed* (text, Markdown) or with an empty rank (CSV).

---

## 8. Architecture and tech stack

### 8.1 Stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | **Nuxt 4.7** | `ssr: false` (SPA), static output via `nuxt generate` |
| Language | **TypeScript strict** | plus `noUncheckedIndexedAccess` |
| Package manager | **npm** | Node 26 LTS (`.nvmrc`) |
| State | **Pinia** (`@pinia/nuxt`) | Custom persistence layer, no plugin |
| Utilities | **VueUse** (`@vueuse/nuxt`) | **Pinned to v14** to match Reka UI's dependency (avoids two copies) |
| Headless UI | **Reka UI** | Only for Dialog, DropdownMenu, Toast and Tooltip, wrapped by our own `Ui*` components |
| Styling | **Sass** (`sass-embedded`) | No Tailwind. See [§9](#9-design-system) |
| Icons | **@nuxt/icon** + `@iconify-json/lucide` | **Bundled at build time**; the public Iconify API is never contacted |
| Fonts | **@nuxt/fonts** | Plus Jakarta Sans, **self-hosted**, downloaded at build time |
| i18n | **@nuxtjs/i18n** | EN + DE, `no_prefix`, no cookie. See [§10](#10-internationalization) |
| Validation | **Zod v4** | Import only, lazy-loaded |
| PWA | **@vite-pwa/nuxt** (Workbox) | Manifest, precaching service worker, update prompt. See [§8.4](#84-installable-app-pwa) |
| App icons | **@resvg/resvg-js** | Dev dependency: renders the trophy to PNG at build time |
| Lint / format | **@nuxt/eslint** | With stylistic rules (no Prettier) |
| Tests | **Vitest**, **@nuxt/test-utils**, **fast-check**, `@vitest/coverage-v8` | See [§12](#12-testing) |
| Type check | `nuxi typecheck` | `vue-tsc` |

**Dependency policy:** keep runtime dependencies few. Prefer the platform: `crypto.getRandomValues`, `createImageBitmap`, `Intl`, `navigator.storage`, and a small own IndexedDB wrapper instead of `idb`. Each new runtime dependency needs a reason in the PR.

### 8.2 Project structure

```
.
├── app/                        # Nuxt 4 app (srcDir)
│   ├── app.vue
│   ├── layouts/default.vue     # header + footer
│   ├── pages/                  # routes from §3.1
│   ├── components/             # feature components (List*, Duel*, Ranking*, Item*, …)
│   ├── composables/            # useImport, useExport, useConflictDialog, useBackupReminder, …
│   ├── plugins/                # settings.client.ts (saved language and theme), images.client.ts (image clean-up when idle), pwa-update.client.ts (update toast)
│   ├── stores/                 # lists.ts, settings.ts
│   ├── persistence/            # schema, IDs, localStorage + IndexedDB adapters, migrations, the early theme script
│   ├── utils/                  # parsing, export formats, image processing, locale picking
│   └── assets/sass/            # app-level styles (uses the ui layer tokens)
├── engine/                     # pure TS ranking engine (alias #engine), own tsconfig.json with only the ES library
├── modules/                    # local build modules: favicon.ts, pwa.ts, shared helpers in utils/
├── layers/
│   └── ui/                     # own component library (auto-registered Nuxt layer, alias #layers/ui)
│       ├── nuxt.config.ts      # component prefix "Ui", Sass injection, font, /dev/ui in development
│       └── app/
│           ├── components/     # Button.vue → <UiButton>, Dialog.vue → <UiDialog>, …
│           ├── composables/    # useTheme (applies the theme; the app saves the choice)
│           ├── dev/            # UiShowcase.vue (the /dev/ui page, never in production builds)
│           └── assets/sass/    # tokens, mixins, functions, base/reset
├── i18n/locales/               # en.json, de.json
├── tests/                      # engine/, benchmark/, unit/, nuxt/ (Vitest projects)
├── scripts/                    # check-version.mjs, …
├── docs/                       # DESIGN.md, IMPLEMENTATION_PLAN.md, ALGORITHM.md
└── .github/                    # workflows, issue/PR templates, dependabot.yml
```

### 8.3 Static hosting specifics

- `nitro.preset: 'github_pages'` creates `404.html` (the SPA fallback that makes deep links like `/lists/abc123` work) and `.nojekyll`.
- The build uses `NUXT_APP_BASE_URL=/Simply-Ranked/`. Local development uses `/`.
- No server routes, no server API, no runtime secrets.
- The **version** is read from `VERSION` at build time into `runtimeConfig.public.version` and shown in the footer.

### 8.4 Installable app (PWA)

- `modules/pwa.ts` sets everything up at build time and installs **@vite-pwa/nuxt** with the computed options.
- A **web app manifest** (`display: standalone`, ID, start URL and scope under the base path) makes the app installable on phones and desktops. Its link sits in the static HTML.
- **Colors** come from the tokens: the dark `bg` for the icons, the manifest and the splash screen, `accent-text` for the trophy. The `theme-color` meta follows the theme picked in Settings.
- **Icons** are rendered at build time from the Lucide trophy with **@resvg/resvg-js**: 192 and 512 px with rounded corners, a full-bleed maskable 512 px (trophy inside the safe zone) and a 180 px `apple-touch-icon`. They go to `node_modules/.cache/` and Nitro copies them into the site, so the repository holds no image files.
- A **Workbox service worker** precaches the built app (JS, CSS, HTML, fonts, icons). Every other navigation gets the app shell, so it starts offline, deep links included. All data is local anyway, so everything works offline.
- Development and tests run without a service worker.
- **Updates:** the new service worker waits. A toast offers to reload, and only then does it take over. The app never reloads on its own, so no duel is interrupted.
- On iPhone and iPad, an installed app is exempt from Safari's 7-day storage wipe but **doesn't share storage with Safari**. Lists move over via export and import, and About and the README say so.

---

## 9. Design system

The look is expected to be **revisited** once the real layouts exist. Everything visual therefore flows from **tokens**, so a redesign means mostly editing tokens, not components.

### 9.1 Direction

- Clean with a playful touch: generous spacing, rounded cards, subtle motion, one celebratory moment.
- **Dark mode by default**; Light and System are available. Accent: **violet** (e.g. `#7c3aed` as the brand base).
- Mobile-first: duel cards stay side by side on phones, with tighter padding and text below the `md` breakpoint.
- Font: **Plus Jakarta Sans** (variable).

### 9.2 Sass architecture (`layers/ui/app/assets/sass/`)

| File | Purpose |
|---|---|
| `_tokens.sass` | Sass maps: palette, semantic colors per theme, spacing scale, type scale, radii, shadows, motion, z-index, breakpoints |
| `_functions.sass` | `token()`, `space()`, … helpers returning `var(--sr-…)` |
| `_mixins.sass` | `bp-up()`, `bp-down()`, `hover`, `safe-padding()`, `focus-ring`, `visually-hidden`, `reduced-motion`, `surface()`, … |
| `base.sass` | Reset, emitting the CSS custom properties (`:root` / `[data-theme='light']`), body and typography defaults |

- Tokens are emitted as **CSS custom properties** (`--sr-color-bg`, `--sr-space-4`, …) because the theme switches at runtime.
- `_functions` and `_mixins` are injected into every component via `@use` (`additionalData`, as absolute `file:` URLs, because Sass reads the `#` of `#layers/ui` as a URL fragment).
- Contrast is part of the tokens: every text color reaches 4.5:1 on every surface, and `focus` and `border-strong` reach 3:1, in both themes. `tests/unit/contrast.test.ts` enforces this, so a redesign of the tokens can't silently break readability.
- All Sass, partials included, uses the indented syntax. Components use `<style lang="sass" scoped>` with **BEM-ish** class names.
  - Exception: components built on Reka's positioned or teleported parts (menu, tooltip, toasts, …) use **unscoped** styles. Reka wraps positioned parts in a positioning element and teleports toasts into their viewport, so Vue's scope attribute doesn't reach the styled element. `tests/unit/popper-styles.test.ts` enforces this.
- **No hard-coded colors** outside `_tokens.sass`.
- **Hover styles** go through the `hover` mixin, which limits them to devices that can hover, so a tap doesn't leave them stuck. `tests/unit/hover-styles.test.ts` enforces this.
- Color mode: VueUse `useColorMode` with the attribute `data-theme`, default `dark`. The choice is saved as `colorMode` in `simply-ranked:settings` (§5.2), and the early script that prevents a dark flash reads it from there.
  - The layer keeps the choice in shared state (`useThemePreference`) and doesn't save it. The app's `settings` store sets the saved value before `useTheme()` first applies it, and saves changes.

### 9.3 Components (`layers/ui`, prefix `Ui`)

| Group | Components |
|---|---|
| Basics | `UiButton` (primary, secondary, ghost, danger; sm/md/lg), `UiIconButton`, `UiIcon`, `UiCard`, `UiBadge`, `UiKbd`, `UiSpinner`, `UiProgress`, `UiEmptyState` |
| Forms | `UiField` (label, hint, error), `UiInput`, `UiTextarea`, `UiSegmentedControl` (native radios, always one row, full width without icons on phones), `UiFileDrop` |
| Overlays (Reka UI) | `UiDialog`, `UiConfirmDialog`, `UiMenu`, `UiTooltip`, `UiToast` + `UiToaster` |

App-level components (in `app/components/`) build on these: `ListCard`, `ItemAvatar`, `ImagePicker`, `DuelCard`, `RankingList`, `ConflictDialog`, `ConfettiBurst`, …

A **development-only `/dev/ui` page** shows every `Ui*` component in all variants and both themes. It is excluded from production builds.

### 9.4 Branding

- No artwork files in the repository. The logo is the Lucide **`trophy`** icon plus the wordmark set in the UI font.
- The **favicon** is generated at build time from the Lucide icon data as an SVG data URI, so there is no image file in the repo. Browsers without SVG favicon support show their default icon.
  - `modules/favicon.ts` colors it with the `accent-text` token of the light theme, or of the dark theme when the system is dark.
- AI-drafted logo concepts may live in the **gitignored `art/`** folder for reference only. The app never uses them.
- No OG image for now.

---

## 10. Internationalization

- **@nuxtjs/i18n**, strategy **`no_prefix`** (URLs never change), locales **`en`** (default) and **`de`**, lazy-loaded JSON in `i18n/locales/`. The messages are compiled at build time, so the browser gets no message compiler.
- **No cookies.** `detectBrowserLanguage` is **disabled**. A small plugin picks the locale in this order:
  1. the saved choice (`simply-ranked:settings`)
  2. `navigator.languages`
  3. `en`

  A language change is saved in localStorage.
- **Every UI string goes through i18n**, with EN and DE updated together. Pluralization and number formatting go through i18n as well.
- Visible text is short, natural and clear, without dashes (–) or semicolons. German uses the informal *du*.
- Example lists are translated. User content is never translated.
- Adding a language means adding a JSON file plus one config entry. This is documented in CONTRIBUTING.

---

## 11. Quality bar

- **Accessibility, WCAG 2.2 AA**:
  - everything is reachable and usable by keyboard, with a visible focus ring. A *Skip to content* link comes first.
  - labeled controls, named after their item where several look alike (e.g. *More actions for Pizza*)
  - contrast checked in both themes
  - `prefers-reduced-motion` respected (no confetti, no slide animations)
  - live-region announcements on the duel screen, toasts for results elsewhere (deleted, created, flipped), and `<NuxtRouteAnnouncer>` reads the new page title after each navigation
  - dialogs trap and restore focus (Reka). A dialog opened from a menu item returns focus to the menu's button. If the dialog removed what opened it (e.g. a deleted item), focus goes to the page heading.
  - menus aren't modal (WAI-ARIA menu button), so the page isn't hidden from screen readers while one is open
  - audited with axe-core (WCAG 2.2 A/AA) on every page and dialog in both themes. The one remaining note is the best-practice rule `region` for the open menu, which Reka renders outside the landmarks.
- **Browsers**: the last 2 versions of Chrome, Edge, Firefox and Safari (including iOS). Only "Baseline widely available" platform features, or features with a fallback.
- **Phones first**: every page and component works from 320 px wide up to wide desktop, without sideways scrolling. Touch targets are at least 24 px, nothing depends on hover, and the shell respects safe-area insets.
- **Performance**:
  - engine < 16 ms per answer at 500 items
  - initial JS < 200 KB gzipped: what a page loads before it first renders. Pages that links prefetch while the browser is idle don't count. Zod, import/export and the history page are lazy-loaded.
  - no layout shift on the duel screen
  - checked with Lighthouse (mobile) on the built site before a release

---

## 12. Testing

| Layer | Tooling | Focus |
|---|---|---|
| Engine | Vitest (node), **fast-check** | Property tests: with a random hidden true order, the engine (1) reproduces it exactly, (2) never exceeds the worst-case duel bound, (3) never asks a comparable pair, (4) terminates under random skips, (5) always detects cycles, (6) keeps the list ranked after deleting an item from a ranked list. Plus example-based tests and a 500-item benchmark. **Coverage ≥ 95 %.** |
| Stores and persistence | Vitest + @nuxt/test-utils | Load and save, migrations, quota handling, cross-tab reload, import validation, conflict-on-import |
| Utils | Vitest | Bulk-text and CSV parsing, export formats, monogram colors |
| Design tokens | Vitest (node), Sass | WCAG AA contrast of every text, border and fill pair in both themes |
| Components | Vitest + @nuxt/test-utils | A few key ones: DuelCard, ConflictDialog, UiDialog wrapper |
| End-to-end | None in v1 | Playwright may follow later |

---

## 13. Build, CI and deployment

- **npm scripts**: `dev`, `build` (= `nuxt generate`), `preview`, `lint`, `lint:fix`, `typecheck`, `test`, `test:coverage` (without the benchmark), `test:bench`, `check:version`.
- **`ci.yml`** (pull requests, manual runs, and called by `deploy.yml`): `npm ci` → lint → typecheck → test (with coverage thresholds) → benchmark → `check:version` (VERSION equals the newest CHANGELOG heading) → `nuxt generate` with `NUXT_APP_BASE_URL=/Simply-Ranked/`. When called by `deploy.yml`, it also uploads `.output/public` with `actions/upload-pages-artifact`.
- **`deploy.yml`** (push to `main`, manual runs): runs `ci.yml`, then publishes the site that CI built with `actions/deploy-pages`. A commit that fails CI is never deployed.
  - **One-time manual step:** in the repository settings → Pages → Source: **GitHub Actions**.
- **Dependabot**: weekly, for npm and GitHub Actions, grouped.
- URL: **<https://gragongit.github.io/Simply-Ranked/>**

---

## 14. Repository and conventions

### 14.1 Files

`README.md`, `LICENSE` (**CC BY-NC-SA 4.0**), `CHANGELOG.md`, `VERSION`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant), `SECURITY.md`, `docs/`, `.github/` (issue templates for bugs and features, a PR template, workflows, `dependabot.yml`), `.gitignore`, `.gitattributes` (LF line endings), `.editorconfig`, `.nvmrc`.

**Gitignored, local only:** `CLAUDE.md` (project rules for AI sessions), `.claude/` (Claude Code settings), `art/` (AI-drafted artwork), `.vscode/` and other editor settings (including `extensions.json`), plus the usual Nuxt and Node output.

### 14.2 License

**CC BY-NC-SA 4.0** for the whole repository. The README calls the project **"source-available, non-commercial"**, not "open source". CONTRIBUTING states that contributions are licensed under the same terms.

### 14.3 Versioning, VERSION and CHANGELOG

- **`VERSION`** contains only the version number and is the **only place** the version is stored. `package.json` is `"private": true` with **no** `version` field.
- Scheme `X.Y.Z`:
  - `X`: new major features
  - `Y`: changes to existing features and new small features
  - `Z`: bug fixes and minor changes
- Repo-only changes (templates, workflows, docs) **don't bump** the version.
- Development runs from **`0.1.0`** (first runnable app) to **`1.0.0 - Release`**.
- **CHANGELOG.md** keeps the project's established format:
  - the intro paragraph with the scheme
  - entries `## X.Y.Z - Title` with bullets and a short prose paragraph, newest first
  - it **always ends** with:

    ```
    ---

    **You reached the bottom of the changelog. Go get yourself a cookie! 🍪**
    ```
- CI checks that `VERSION` matches the newest CHANGELOG heading.

### 14.4 README

Follows the vibe of Simply Kanban, written out like a full public repository:
- an img.shields.io **"Visit Now" badge at the top and bottom** (violet `7c3aed`)
- screenshots uploaded as GitHub attachments (placeholders until then)
- **"Your data stays with you!"**
- sections: How it works (linking to `ALGORITHM.md`), Features, Use it as an app, Import & Export, Back up your lists, Languages, Development (short, linking to CONTRIBUTING), Contributing, License
- a friendly call to action before the bottom badge

### 14.5 Workflow rules

- **Claude never commits or pushes.** The maintainer commits.
- Work proceeds **one implementation-plan step at a time**, each ending in a commit-sized, verified state (see the plan).

---

## 15. Limits

| Field | Limit |
|---|---|
| List title | 1–80 characters |
| List description | ≤ 500 characters |
| Item name | 1–100 characters, unique per list (case-insensitive) |
| Item description | ≤ 200 characters |
| Items per list | 2 to start ranking; warning above 50; maximum 500 |
| Image upload input | ≤ 20 MB, stored at ≤ 512 px |
| Number of lists | Unlimited (storage-bound) |

---

## 16. Decision log

| # | Decision | Why |
|---|---|---|
| D1 | Preference graph + transitive inference + binary insertion | Definite order with close to the minimum number of duels; supports skips, adding items and conflict detection. Rating systems (Elo etc.) never become definite. |
| D2 | No ties | Resolving indecision is the purpose. Skips plus alternative routes handle "can't decide". |
| D3 | Event-sourced engine (order derived from the answer log) | Undo, flip, delete and import become trivial and always consistent. |
| D4 | Lists never contain cycles | Every write is checked, and conflicts are resolved by the user (or canceled). |
| D5 | Confidence is a separate quality layer (local, noisy-OR) | Keeps the order exact while enabling Refine, strength indicators and culprit suggestions. |
| D6 | Deleting from a ranked list inherits relations at 100 % | A ranked list stays ranked. On partly ranked lists the item is removed as if it never existed. |
| D7 | localStorage for lists, IndexedDB for images | The ~5 MB localStorage quota is shared across all `gragongit.github.io` projects. Images need far more space. |
| D8 | `ssr: false` + `nuxt generate` + 404.html fallback | GitHub Pages is static. Readable routes still work for deep links. |
| D9 | Own component library on Sass + Reka UI (4 primitives) | No Tailwind; accessible overlays without reinventing focus management. shadcn-vue was rejected because it requires Tailwind. |
| D10 | VueUse pinned to v14 | Matches Reka UI's dependency, so only one copy is installed. Revisit when Reka moves on. |
| D11 | i18n from day one (EN + DE), `no_prefix`, no cookies | Adding i18n later touches every string. No cookies keeps the "no cookies" promise true. |
| D12 | npm, not pnpm | Single small app; nothing to gain. |
| D13 | CC BY-NC-SA 4.0 | Maintainer's preference: non-commercial and share-alike. Known caveat: CC does not recommend its licenses for software, so the project is "source-available". |
| D14 | No AI-generated art in the repo | Maintainer's rule: only code. Branding is built from a Lucide icon and typography. |
| D15 | VERSION file as the only version source | Matches the maintainer's convention. Checked against the CHANGELOG in CI. |
| D16 | Installable and offline (PWA) in v1 | The maintainer wants to use it on the phone. An installed app on iOS also escapes Safari's 7-day storage wipe. |

---

## 17. Risks and open points

| Risk / point | Mitigation |
|---|---|
| Browsers wiping storage (Safari 7-day rule) | `storage.persist()`, backup reminders, one-click backup, installing the app (PWA), a README section. |
| localStorage quota shared across the origin | Prefixed keys, compact IDs and timestamps, images in IndexedDB, clear quota errors. |
| Safari can't encode WebP via canvas | Detect from the output `blob.type` and fall back to JPEG or PNG. |
| The confidence parameters may feel off in practice | Constants in one file, tuned during the engine steps, and documented in [ALGORITHM.md](./ALGORITHM.md). |
| The VueUse pin may conflict with future Reka versions | Dependabot PRs and a check in each dependency update. |
| SVG favicon not shown in some browsers | The PNG app icons and the `apple-touch-icon` cover most of them. Revisit if real artwork is added later. |
| Impressum page privacy text is generic (no mention of GitHub Pages hosting or local storage) | The maintainer will update <https://gragongit.github.io/Info/> separately. |
| The design may be reworked once the layouts exist | Token-driven Sass and a component layer, so a redesign is mostly token edits. |

---

## 18. Out of scope and future ideas

| Idea | Status |
|---|---|
| Manual drag-and-drop override of the final ranking | Later |
| Share via link (list compressed into the URL, no images) | Later |
| Export ranking as an image (PNG card) | Later |
| Tier-list view (S/A/B…) | Later |
| End-to-end tests (Playwright) | Later |
| OG image | Later (from a real screenshot) |
| More languages | Any time: JSON file plus config entry |
| Accounts, cloud sync, analytics, ties | Not planned |
