# Simply Ranked: Design Document

| | |
|---|---|
| **Status** | Released as v1.0.0 |
| **Last updated** | 2026-12-28 |
| **Roadmap** | [ROADMAP.md](./ROADMAP.md) |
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

### Non-goals

Accounts, cloud sync, collaboration or group voting, ties and analytics. Ideas for later are in the [ROADMAP](./ROADMAP.md).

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
| **Confidence** | 0–100 % for a relation, based on how much independent evidence supports it. It never changes the order. It decides what Refine asks first and which answer a conflict suggests dropping. |
| **Ranking strength** | The share of *local* pairs of a ranked list (items up to 3 places apart) that were compared directly. 100 % means nothing is left to check. |
| **Refine** | Rerank mode that asks the local pairs not compared directly yet. |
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
| `/lists/[id]/history` | History | Flip and delete answers |
| `/lists/[id]/images` | Adjust images | The position of every image in the list |
| `/settings` | Settings | Language, theme, backup and restore, storage, delete all |
| `/about` | About | How it works, "your data stays in your browser", repo link |
| `/dev/ui` | Component playground | **Development builds only** |
| `/[...slug]` | Not found | Friendly 404. An unknown list ID shows "List not found" |

Global layout:
- **Header**: logo (Lucide `trophy` icon plus the "Simply Ranked" wordmark), with links to Home, About and Settings. The logo links to Home too. On phones the links show as icons, on one line with the logo from 320 px up.
- **Skip to content**: the first link on every page, shown once it has the focus. It jumps past the header.
- **Page changes** move the focus to the new page's heading, so screen readers read it out and Tab goes on from there. The first page opened leaves the focus alone.
- **Footer**: `v0.x.y` (links to the changelog), a GitHub link, and a discreet **Impressum & Datenschutz** link (EN label: *Legal notice & privacy*) to <https://gragongit.github.io/Info/>. That page also covers privacy, so the app has no separate privacy page.

### 3.2 Home

- A grid of **list cards**, sorted by last activity (newest first). Each card shows:
  - the title and item count
  - a **status badge**: *New* · *In progress* · *Ranked*
  - a **progress bar** while in progress
  - a thumbnail: the top-ranked item's image, or the first item with an image, or a generated monogram
- Primary button **New list**, secondary button **Import** ([§7.1](#71-json-lists-and-backups)).
- Card menu: **Open**, **Continue** (goes to the duel screen), **Duplicate** (*with* or *without progress*), **Export** (and *Export without uploaded images* if the list has uploads, [§7.1](#71-json-lists-and-backups)), **Delete** (with confirmation).
- **Empty state**: a short explainer, *New list* and *Import*, and "Try an example" buttons for the [example lists](#311-example-lists).
- No search or filter in v1.
- A **backup reminder** banner appears at the top, above the heading, when needed (see [§5.6](#56-data-safety)). Above it, a notice says when lists can't be opened ([§5.4](#54-schema-versioning-and-migrations)).

### 3.3 Create list

One page:
- **Title** (required) and **description** (optional).
- A large **"one item per line"** textarea:
  - an optional `Name | Description | Image link` syntax per line. The second part is always the description, so a link alone goes after an empty one: `Name | | https://…`. Everything after the second `|` is the link.
  - a dropped `.txt` or `.csv` file fills it (CSV: the first column is the name, the optional second and third columns are the description and the image link)
  - empty lines are ignored and whitespace is trimmed
- Live feedback:
  - item count
  - **expected duel count** ("~25 duels")
  - a **warning above 50 items** ("Large list: about 237 duels")
  - a hard limit of 500
  - **duplicate names highlighted** (case-insensitive). Saving is blocked until duplicates are resolved, with a "Remove duplicates" quick action.
  - an image link that isn't a web address (`https://` or `http://`, as in the item dialog) is pointed out by its line, and saving waits until it is fixed
- Images and descriptions can be added or edited afterwards, per item, on the list page.

### 3.4 List page

- **Header**: title, description (editable in a dialog), status badge, and the progress while in progress or the ranking strength once ranked ("Ranking strength 88 %", a meter). The strength ([§4.7](#47-confidence)) is rounded down, so it reads 100 % exactly when every nearby pair is compared and Refine has nothing left to ask.
- **Primary action** depends on the state:

  | State | Primary action | Secondary actions |
  |---|---|---|
  | New (< 2 items) | *Add items* ("Add at least 2 items") | Edit |
  | New | **Start ranking** | Add items, Edit, Export, Duplicate, Delete |
  | In progress | **Continue** ("~12 duels left") | Add items, History, Start over, Export, … |
  | Ranked | **Refine** (gone once the strength reads 100 %) | Start over, Add items, History, Export, … |

  Next to the "…" menu, an **Export** menu holds everything that leaves the app: the ranking as text, Markdown or CSV once there is one ([§7.3](#73-ranking-export)), then the list as a file ([§7.1](#71-json-lists-and-backups)).
- **Ranking view** ([§3.6](#36-ranking-view)).
- **Items section**:
  - add items (same bulk input as on the create page, with a duel estimate for the new items)
  - edit an item in a dialog (name, description, image and [its position](#6-images)). Editing is rare, so its *Edit* button only shows once the item's row is opened ([§3.6](#36-ranking-view)). *Delete item* is at the bottom left of the dialog, in red but without a filled background, so *Save* is the only strong button. On phones it's just a trash can and there's no *Cancel*, since the X does the same and the buttons then fit on one line in every language.
  - delete an item (with confirmation; the consequences are described in [§4.9](#49-item-lifecycle))

### 3.5 Duel screen

- **Two large cards** of equal size: side by side on wide screens, stacked on phones. Each card shows the image (or a monogram), the name and the description. The image is 4:3 above the text on wide screens, and a square next to it on phones: 128 px, or down to 80 px on short screens, so both cards and the buttons fit. If any item of the list has a description, wide cards keep a line free for it, so the buttons below don't jump between duels. Names or descriptions over several lines still make the cards taller.
- **Left/right placement is randomized** for every duel to avoid position bias.
- Controls and shortcuts:

  | Action | Mouse / touch | Keyboard |
  |---|---|---|
  | Pick left / top | Click or tap the card | `←` |
  | Pick right / bottom | Click or tap the card | `→` |
  | Skip | "Skip" button | `Space` |
  | Undo (multi-step) | "Undo" button | `Ctrl+Z` / `⌘Z` |
  | Full images on or off | "Full images" button | `↑` |
  | Leave | "Done for now" | `Esc` |

  Shortcuts are inactive while a dialog is open or a text field has focus, and a held-down key counts once. A small legend shows them using `UiKbd` (hidden on touch screens), and each card shows its arrow key. Space on a focused button presses that button. A click doesn't leave focus on a card, so Space keeps skipping after a click.
- **Full images** shows both images whole instead of cropped, with the frame's plain background around them. The cards keep their size, and monograms stay as they are.
  - The button stays pressed until it's switched off or the page is left. It isn't saved.
  - It's there in every duel of a list with at least one image, so the buttons don't jump between duels. Lists without images don't have it, and `↑` scrolls there as usual.
  - The shortcut is no letter, because WCAG 2.1.4 wants single letter shortcuts to be optional.
- On phones, *Undo* and *Full images* show only their icons, so the three buttons fit on one line.
- **Progress**: "Duel 12 · ~13 duels left" plus a progress bar (done ÷ (done + estimated remaining)). In Refine mode it shows the ranking strength and the duels left instead ("Ranking strength 78 % · 5 duels left"), and the page title starts with "Refine".
- **Every answer is saved instantly.** Leaving and coming back continues exactly where you left off.
- When a skipped pair comes back and is the only way forward, a hint says so ("You skipped this one before. The ranking needs it to go on."). Skip still works.
- **Completion**: a toast says the list is ranked, and the list page opens with a short celebration over the ranking: a home-made canvas confetti burst, replaced by a calm glow that fades in and out with `prefers-reduced-motion`. It happens once, for the answer that finished the list. A reload or a list finished in another tab doesn't celebrate.
- **End of Refine**: once Refine has nothing left to ask, the list page opens with a toast. It says the list is fully checked, or, if pairs were skipped, that they come back next time. There is no celebration.
- Screen readers: a polite live region announces progress and the result of each answer.

### 3.6 Ranking view

- **Ranked**:
  - a numbered list with the **top 3 highlighted podium-style** (gold, silver and bronze places)
  - each item **expands** to show its direct duels ("Beat: X, Y · Lost to: Z") and an *Edit* button. Answers inherited from deleted items ([§4.9](#49-item-lifecycle)) were no duels and are left out.
  - the ranking strength sits in the header ([§3.4](#34-list-page))
  - if a previous ranking exists (after *Start over*), each item shows its **movement** by place number: ↑3, ↓1, =0, or *new* for an item the old ranking didn't have. So an item below a deleted one moves up. A line above the ranking says what it compares with ("Compared with your ranking from Dec 15, 2026").
  - *Clear comparison* on that line removes the saved previous ranking, after a confirmation
- **In progress**:
  - placed items are numbered, expand the same way, and are marked **provisional**
  - a **"Not yet placed"** group shows each unplaced item's known range ("between #3 and #7", "below #5", "anywhere"), the best known places first and "anywhere" last. These items expand the same way, with their duels so far.
- **New**: the plain item list in the order it was entered. An item expands to just its *Edit* button.
- **Export**: the list page's Export menu ([§3.4](#34-list-page)) copies the ranking as text or Markdown, or downloads it as text, Markdown or CSV ([§7.3](#73-ranking-export)).

### 3.7 Conflict dialog

Shown whenever an answer would create a cycle ([§4.6](#46-conflicts-no-cycles-ever)):

> You said **A > B** and **B > C**, but now **C > A**. One of these has to go.

- **Drop an answer**: radio list of the stored answers in the shortest cycle, with their number, time and source. The **weakest** one (lowest confidence) is pre-selected, marked *Suggested*, and has the focus. Agreeing answers on the same pair are one choice and go together, since one of them alone would keep the cycle.
  - If another cycle is still in the way, the dialog asks again for that one. Nothing is saved until the change fits, so cancelling a later round leaves everything as it was.
- **Ask me again**: asks the cycle's pairs again, one after another, right in the dialog: each pair once, the new answer's pair included. Each one shows the list's question, the two items with random sides and "Duel 1 of 3". *Skip* leaves a pair without an answer and logs a skip, as in duels.
  - After the last pair, the fresh answers take the place of the new answer and of every answer in the cycle. They count as duel answers, so the duel screen's undo can take them back.
  - If the fresh answers form a cycle again, the dialog comes back without this option. Answers just given are marked as such there.
  - Cancel at any point leaves everything as it was.
- **Cancel**: discards the new answer (for a flip: keeps the original; for an import: aborts the import).
- **For an import**, the title names the list, and the text says what the file holds: "In the file, you said **A > B** and **B > C**, but later **C > A**." Every answer of the cycle is stored there, so the one that closed it is a choice too. The suggestion is still the weakest of the others. Cancel reads *Cancel import*.

Cycles are never saved.

### 3.8 History

- All answers, newest first: "#42 · *Pizza* beat *Sushi* · 2 days ago", with the source (duel, refine, inherited, import) shown as a badge. Skips are not listed. Numbers count from the oldest answer, and the exact time shows on hover.
- Above them: a way back to the list, the list's title, the number of answers and its status.
- Actions per answer:
  - **Flip**: the confirmation says what the answer becomes ("It becomes “Sushi beat Pizza”"). A flip that contradicts other answers opens the conflict dialog instead, which has its own Cancel. The flipped answer keeps its number, time and source, unless *Ask me again* replaces it. Focus then goes to the newest answer.
  - **Delete** (may unplace items, which moves the list back to *In progress*). The confirmation says whether that happens or other answers back the ranking up.
- Both actions ask for confirmation and are **not** part of the duel undo stack.

### 3.9 Reranking

- **Refine** (main action on ranked lists):
  - asks the nearby pairs not compared directly yet, the least supported first ([§4.8](#48-refine))
  - never asks a pair twice: a compared pair is done, and a pair skipped in this session waits for the next one
  - stops once every nearby pair is compared, so the strength reads 100 %, or whenever the user leaves. Then the list page no longer offers it.
  - contradictions open the conflict dialog
  - undo takes back Refine answers and skips too, and their pair is asked again
  - Refine on the list page starts a new session. Reloading the page continues the running one.
- **Start over**:
  - in the list page's menu, once there is an answer or skip to clear
  - confirmation dialog
  - clears all answers, skips and Refine state, but keeps items and images, so the list is *New* again
  - if the list was ranked, its order is saved as the **previous ranking**, replacing an older one, and movement is shown once the list is ranked again ([§3.6](#36-ranking-view)). Starting over a list that isn't ranked keeps the saved one.

### 3.10 Settings and About

- **Settings**:
  - language (EN / DE)
  - theme (**Dark**, which is the default, Light, or System)
  - **download full backup** and **restore from backup**, with when the last backup was ("Last backup: 3 days ago" or "No backup yet")
  - storage usage: what the lists take in localStorage and the uploaded images in IndexedDB. Both are measured directly, because `navigator.storage.estimate()` covers every site on the origin plus the offline cache, and in Chrome leaves out localStorage.
  - **delete all data** (double confirmation): the first dialog says what goes and offers a backup, the second asks for good. It removes every `simply-ranked:` key and every uploaded image, lists that can't be opened included. The language and theme are back to their defaults right away, and you're on Home with a toast. The offline cache stays, since it holds the app and no data.
- **About**:
  - what Simply Ranked is and how the duels work, in brief
  - "Your data stays with you": it never leaves the browser, except that linked images load from their website
  - a note to back up regularly, especially on Safari and iOS
  - how to install it as an app, and what that means on iPhone and iPad
  - a link to the repository and `ALGORITHM.md`

### 3.11 Example lists

Created in the current UI language as a normal list (they are not re-translated later):

| Example | Items | Max duels |
|---|---|---|
| Seasons / Jahreszeiten | 4 | 5 |
| Pizza toppings / Pizzabeläge | 10 | 25 |
| Fruits / Obst | 15 | 45 |

Every item has an image by its web address, from **Wikimedia Commons**. The images are CC0 or public domain, so they need no credit, and they load at 500 px. The addresses are in `app/utils/examples.ts`, in the order of the items in the locale files. Nothing loads before someone picks an example, and About says where the images come from. Offline, or if an image is ever gone, the monogram shows.

---

## 4. Ranking engine

### 4.1 Principles

- **Pure TypeScript** in `engine/`, with **no Vue, Nuxt or browser APIs**. It is deterministic given its inputs, fully unit- and property-tested, and explained step by step in [ALGORITHM.md](./ALGORITHM.md).
  - Enforced by `engine/tsconfig.json` (only the ES library, so a browser or Node global fails the typecheck) and `tests/unit/engine-imports.test.ts` (imports only from `engine/`).
- **Event-sourced.** The order is *derived* from the answer log and never stored as truth. Undo, flip, delete and import are therefore just log edits followed by recomputation.
- **No ties.** Every pair must end up strictly ordered.
- **No cycles, ever.** Every write is checked first.
- **Confidence never changes the order.** It only decides what Refine asks first and which answer a conflict suggests dropping.

### 4.2 Inputs and knowledge

```ts
interface EngineInput {
  order: ItemId[]     // insertion order (shuffled once, see §4.4)
  answers: Answer[]   // { id, winner, loser, source }, chronological
  skips: Skip[]       // { id, a, b }, chronological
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
- **Weakest answer** = the cycle edge whose relation has the lowest confidence ([§4.7](#47-confidence)). On a tie, the **oldest** answer is pre-selected.
- **Imports**: the import flow detects cycles before saving and resolves them one at a time through the dialog. The list is only saved once it has no cycles.
  - The log is replayed in order, and the first answer that closes a cycle comes first. Each edge holds every answer in the file on its pair in its direction, that answer's edge too, so any of them can go, and agreeing ones go together.

### 4.7 Confidence

Confidence is a quality layer on top of the order. It decides what Refine asks first ([§4.8](#48-refine)) and which answer a conflict suggests dropping ([§4.6](#46-conflicts-no-cycles-ever)). It is calculated like this:

- **Edge weight** of a direct relation with `k` agreeing answers: `w = 1 − (1 − D)^k`, with `D = 0.8` for duel, refine and import answers.
- **Inherited** edges (from deleting an item on a ranked list, [§4.9](#49-item-lifecycle)) have `w = 1.0`.
- **Path confidence** = the product of its edge weights, so it decays with each step: `0.8 → 0.64 → 0.512`.
- **Relation confidence** = noisy-OR over the best set of **edge-disjoint** supporting paths: `1 − Π(1 − c_path)`. Every fitting answer either strengthens an edge or adds a new path, so confidence only ever increases.
  - Every set is tried. Taking the strongest path first could block two weaker ones that are worth more together, and then an extra answer could lower the result.
  - Paths have at most 3 answers. A pair up to 3 places apart in a ranked list has at most 4 paths, so trying every set is cheap. Elsewhere (the conflict suggestion, [§4.6](#46-conflicts-no-cycles-ever)) only the 4 strongest paths are combined.
- **Local relations only.** In a ranked list, every path from item `i` to item `j` runs through items ranked between them. Restricting the calculation to pairs up to **3 places apart** (`d ≤ 3`) means at most 2 intermediates, so path enumeration is exact and cheap (about `3n` pairs).

The **ranking strength** doesn't use confidence:

- **Ranking strength** = the share of pairs with `1 ≤ d ≤ 3` that were **compared directly**, in a duel, in Refine or by an import. Inherited answers don't count, since nobody compared those items. It is shown on ranked lists only.
- Neighbors always rest on a direct answer, because no item ranks between them to infer their order from. Pairs 2 and 3 apart mostly follow from the answers between them, and comparing them directly cross-checks those answers. So the strength says how much of the ranking was checked.
- A ranking with nothing left to check reads 100 %, e.g. two items right after their duel. Mean confidence never reached 100 %, which is why it was replaced ([ALGORITHM.md §13](./ALGORITHM.md#13-changes)).

Expected numbers, measured with a simulated user:

- A **fresh ranking** of 3 items sits at about **89 %**, of 10 or more at about **72 %**, because binary insertion compares some close items directly anyway.
- Refine asks the rest, about **0.8 duels per item**.

> The parameters (`D`, distance window) are constants in `engine/confidence.ts` and may be tuned. Changes are recorded in [ALGORITHM.md §13](./ALGORITHM.md#13-changes).

### 4.8 Refine

- Only available for **ranked** lists.
- **Candidates**: all pairs with `d ≤ 3` that were not compared directly and have not been asked in the current Refine session. So a compared pair is never asked again, and a skipped one waits for the next session.
- **Pick**: lowest confidence first. Ties go to the larger distance first (more informative), then the higher-ranked pair.
- In practice, distance-3 pairs tend to come first. A neighbor pair only comes up when its answer is inherited, and then last.
- The session ends when no candidates are left (every local pair compared, so 100 %, unless some were skipped) or when the user leaves. Session state (the pairs asked so far) is persisted, so leaving and returning continues the same session. Starting Refine again from the list page starts a new session.
- Refine answers (source `refine`) and skips go into the log like duel answers, so undo takes them back, and the pair can be asked again.
- The list page's Refine starts a new session. Opening the Refine screen any other way, e.g. with a reload, continues the running one. Without one, the first pair asked starts it.
- If a Refine answer causes a conflict and an answer is dropped, an item may lose its position. The list then goes back to *In progress* and normal scheduling takes over. Once the list is ranked again, Refine goes on.

### 4.9 Item lifecycle

| Change | Effect |
|---|---|
| **Add items** | Appended to `order` (the batch shuffled). A ranked list becomes *In progress*; only the new items need duels (~⌈log₂(m+1)⌉ each). |
| **Rename / edit / change image** | No effect on the ranking. |
| **Delete item from a *ranked* list** | Before removal, for the item's chain neighbors `P > X > Q`: if `P > Q` is not implied without `X`, add an **inherited** answer `P → Q` (weight 1.0). Then remove `X` and its answers and skips. The list **stays ranked**. |
| **Delete item from a *partly ranked* list** | Remove `X` with all its answers and skips, **as if it never existed**. Affected items may become unplaced and get re-duelled. |
| **Delete answer (history)** | Recompute. Items may become unplaced, and the status may drop to *In progress*. |
| **Flip answer (history)** | Swap winner and loser, check for cycles (the old edge is ignored for the check), and open the conflict dialog if needed. |
| **Undo (duel screen)** | Removes the newest log entry (answer or skip) from the user. Inherited and imported answers are never undone this way. |
| **Start over** | Snapshot the ranking if ranked; clear answers, skips and Refine state. |

### 4.10 Performance

- Engine work per answer (closure, placement, next duel, estimate) takes **< 16 ms for 500 items** on a mid-range phone. `tests/benchmark/engine.test.ts` checks this with a generous margin (about 2 ms on a desktop, about 4–5 ms for a Refine answer, which also recomputes confidence). At a quarter of the desktop's speed, as Lighthouse simulates a phone, that is about 4 ms and 12 ms. The benchmark runs on its own via `npm run test:bench`, because coverage and other tests running next to it slow code down.
- Analysis is memoized per list revision. The UI never recomputes on render.

### 4.11 Public API

```ts
// engine/index.ts
export function buildKnowledge(input: EngineInput): Knowledge   // graph + closure; throws CycleError
export function isBetter(knowledge: Knowledge, a: ItemId, b: ItemId): boolean
export function comparable(knowledge: Knowledge, a: ItemId, b: ItemId): boolean
export function checkAnswer(knowledge: Knowledge, winner: ItemId, loser: ItemId): AnswerCheck
//   → { ok: true } | { ok: false, cycle: CycleEdge[], weakest: number }
//   cycle: the new answer first, then the stored ones. weakest: index of the answer to suggest dropping (§4.6)
export function firstCycle(list: ListLog): Conflict | null
//   for imports: the first answer in the log that closes a cycle, shaped like checkAnswer's conflict
export function analyze(input: EngineInput, knowledge?: Knowledge): Analysis
//   → { status, chain: ItemId[] (best first), unplaced: { id, range: [lo, hi], parked }[],
//       remainingEstimate, progress }   (range: the chain slots lo..hi it may still go into)
export function nextDuel(input: EngineInput, analysis?: Analysis): Duel | null
//   → { a, b, kind: 'insert' | 'reask' } | null when ranked (Refine duels have kind 'refine')
export function estimateDuels(itemCount: number, chainSize = 0): number   // worst case, the §4.5 table

// Confidence (§4.7) and Refine (§4.8). The parameters are constants in engine/confidence.ts.
export function confidence(knowledge: Knowledge, a: ItemId, b: ItemId): number   // 0 without a route of ≤ 3 answers
export function rankingStrength(input: EngineInput, knowledge?, analysis?): RankingStrength | null
//   → { strength, pairs: { better, worse, distance, compared, confidence }[] }, null unless ranked
export function nextRefineDuel(input: EngineInput, asked: Pair[], ranking?: RankingStrength | null): Duel | null
export function refineDuelsLeft(input: EngineInput, asked: Pair[], ranking?: RankingStrength | null): number   // the next one included

// Item lifecycle (§4.9) on the stored list { order, log }: answers and skips share one chronological log.
// Generic in the entry type, so the stored fields (e.g. `at`) survive. Each returns new arrays.
export function engineInput(list: ListLog): EngineInput   // splits the log into answers and skips
export function undo(log: E[]): { log: E[], undone: E } | null
export function deleteAnswer(log: E[], answerId: string): E[]
export function flipAnswer(list: ListLog<E>, answerId: string): { ok: true, log: E[] } | Conflict   // as checkAnswer
export function replaceAnswers(list: ListLog<E>, removing: string[], fresh: E[]): { ok: true, log: E[] } | Conflict
//   "Ask me again": removes answers and appends fresh ones, each checked against the log before it
export function addItems(order: ItemId[], ids: ItemId[], random: () => number): ItemId[]   // batch shuffled
export function deleteItem(list: ListLog<E>, item: ItemId, stamp: (answer) => E): { order: ItemId[], log: E[] }
//   on a ranked list, `stamp` gives the inherited P → Q answer its ID and time
export function startOver(list: ListLog<E>): { log: [], previousRanking: ItemId[] | null }   // null unless ranked
```

Shortened, see `engine/index.ts` for everything it exports. All of it is pure functions, IDs in and out.

---

## 5. Data and persistence

### 5.1 Model (schema v2)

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
  image?: ({ kind: 'url', url: string } | { kind: 'stored', key: string })
    & { position: { x: number, y: number } }   // percent, 50/50 is the center
  createdAt: Timestamp
}

type LogEntry =
  | { kind: 'answer', id: string, winner: ItemId, loser: ItemId, at: Timestamp,
      source: 'duel' | 'refine' | 'inherited' | 'import' }
  | { kind: 'skip', id: string, a: ItemId, b: ItemId, at: Timestamp }
```

Short IDs and numeric timestamps keep lists small: about 115 bytes per answer, so a ranked 50-item list (about 217 answers) is roughly 30 KB.

### 5.2 Storage layout

GitHub Pages serves **all** `gragongit.github.io/*` projects from **one origin**. They share localStorage and its ~5 MB quota, so **every key is prefixed**.

| Where | Key | Content |
|---|---|---|
| localStorage | `simply-ranked:meta` | `{ schemaVersion, lastBackupAt?, changedSinceBackupAt?, reminderSnoozedUntil? }` |
| localStorage | `simply-ranked:list:<id>` | One `RankingList` per key, plus its `schemaVersion` (small, independent writes) |
| localStorage | `simply-ranked:settings` | `{ locale?, colorMode }` |
| IndexedDB | DB `simply-ranked`, store `images` | `{ key, blob, type, width, height, bytes, createdAt }` |

### 5.3 State management

- A **Pinia** store `lists` holds all lists in memory and exposes actions (`createList`, `answer`, `skip`, `undo`, …). A `settings` store holds locale and theme.
- A thin **persistence layer** (no plugin):
  - load on startup, running migrations. The lists are found by their key prefix, so no index of list IDs can get out of step with them.
  - changes are collected and written per changed list at most ~150 ms after the first one, and right away when the page is hidden (`pagehide`, `visibilitychange`)
  - catch `QuotaExceededError` and show a clear toast instead of failing silently. A failed write is tried again with the next one.
    - One toast, not one per change. It stays until it's dismissed or everything is saved, and links to Settings.
    - Removed lists are written first, so deleting one makes room for the changes that are waiting.
    - Saving an image and duplicating a list say so too when there's no space left.
- Engine results are computed through memoized getters keyed by list revision.
- New log entries are only ever **appended**, so undo restores the exact previous state. Skipping a pair again adds another skip, and an answer leaves the pair's older skips in place. The engine ignores skips on known pairs.

### 5.4 Schema versioning and migrations

- `schemaVersion` lives in `meta`, in every stored list and in every export.
- `migrations: Record<number, (list) => list>` upgrades one list step by step, on load and on import. Each stored list carries its own version, so a write that fails halfway through an upgrade never leaves a list marked with the wrong one. Upgraded lists are saved right back. That doesn't count as a change, so it neither moves a list up on Home nor brings up the backup reminder.
  - **v1 → v2** (1.1.1): every image gets the center as its `position`.
- Data from a **newer** schema than the app knows is rejected with a readable message: a newer `meta` stops loading altogether, a newer list is skipped. Lists that can't be read are skipped too, and the app never writes over them on its own. Importing the same list replaces them.
- **What people see:**
  - While nothing can be saved, because the browser blocks storage or `meta` is newer, a notice above every page says so.
  - Skipped lists get a notice on Home, with their titles if they can still be read.
  - A damaged list isn't repaired automatically, since that could lose answers unnoticed. *Bring back from file* takes a backup or an exported list, imports only the damaged lists from it and leaves the others alone. *Delete* removes them, after a question.
  - For newer data there's *Reload*. It looks for the new version, switches to it and then reloads, because a plain reload gets the old one from the offline cache.

### 5.5 Cross-tab sync

The `storage` event reloads the changed list key into the store, and the **last write wins**. An open duel screen recomputes its next pair after a reload.
- If this tab still has a change to that list waiting, it keeps its own: that change is written after the other tab's, so it is the last write, and the other tab picks it up next.
- A list that another tab saved in a newer schema is set aside, like on load ([§5.4](#54-schema-versioning-and-migrations)).

### 5.6 Data safety

- **Safari and every iOS browser delete site storage after 7 days without a visit.** Other browsers may evict under storage pressure. Mitigations:
  - `navigator.storage.persist()` is requested **when the first list is created**, in context. It is not requested on load, because Firefox shows a permission prompt.
  - **Backup reminder**: if there are changes since the last backup and the last backup (or the first unsaved change) is ≥ 7 days old, a dismissible banner offers a one-click full backup. Dismissing it snoozes the banner for 7 days.
    - Every saved change to a list counts, deleting, importing and restoring included. `changedSinceBackupAt` keeps the first one.
    - A backup of all lists clears it, also one without the uploaded images: whoever picks that does so on purpose.
    - It shows on Home, and only while there are lists. Its buttons are *Later* and *Download backup*. Once it's gone, the focus moves to the page heading.
    - Other tabs pick up a backup, a *Later* or deleted data through the `storage` event. A change to `meta` this tab hasn't written yet wins, like for lists ([§5.5](#55-cross-tab-sync)).
  - Settings shows storage usage.
  - **Installing the app** ([§8.4](#84-installable-app-pwa)) lifts the 7-day rule on iPhone and iPad.
- **Orphaned images** (no longer referenced by any item) are garbage-collected when the browser is idle after startup.
  - Only once they are a day old, because another tab may have stored an image without having saved its item yet.
  - Never while a list can't be read ([§5.4](#54-schema-versioning-and-migrations)), since its images can't be told apart from orphans.

---

## 6. Images

- **Sources**: file picker, drag & drop, **paste from clipboard**, or an **image URL**.
  - One row in the edit dialog holds the address field and *Choose file*. Without an image there's nothing below it, else the position editor.
  - A pasted address is taken at once, a typed one on Enter, when the field is left, or by *Save*. There's no button to confirm it, which would compete with *Choose file*. It isn't tried while typing, because half an address would only show errors.
  - When the field is left by a click, the address waits until the click is done. The dialog grows with the image, so *Save* would move away under the pointer.
  - Emptying the field removes a linked image.
  - A file can be dropped anywhere on the dialog, and an image can be pasted from anywhere in it.
- **Uploads**:
  - PNG, JPEG, WebP, GIF, AVIF or BMP, input ≤ 20 MB. The file input lists these types one by one, because with `image/*` Chromium browsers on Windows open the file dialog seconds late.
  - decoded with `createImageBitmap` (turned as its EXIF data says) and resized on an `OffscreenCanvas` to at most **512 px** on the longest side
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
  - the image **fills the frame** (`object-fit: cover`), cropped around its `position` (`object-position`). New images start centered. The position is part of the image, so an item without an image has none, and replacing an image resets it. The stored image stays whole.
  - The edit dialog sets the position (`ImagePositioner`, around the `ImageSpotPicker`). If the image can't be loaded, a note takes its place.
    - It shows the whole image, and a tap, a click or a drag picks the **spot** that should be in the middle. Tapping is the alternative to dragging that WCAG 2.5.7 asks for.
    - The arrow keys move the spot too. Behind them is a hidden slider for each direction that gets cropped, so screen readers can set it as well.
    - The spot is turned into the position for the frame that cuts off the most: the 4:3 of duel cards from top to bottom, the square of lists from side to side. Near an edge, the image gets as close as it can.
    - Previews for lists and duels follow live, *Center* resets the position, and nothing is saved before *Save*.
    - *Undo* and `Ctrl+Z` take back every move since the dialog opened or the image changed. A tap, a drag, *Center* and a run of key presses are one step each, and a run ends after a second without a press. It covers only the position, not *Remove image* or the text fields.
    - On phones a wide image fills the dialog, so a swipe on it moves the spot instead of scrolling. That's on purpose: there's room to scroll above and below it, and *Undo* takes back an accidental move. *Undo* and *Center* show only their icons there.
  - *Adjust images* in the "…" menu of a list sets the positions of all its images on one page, since opening and saving the dialog for every item is tedious in a big list. The menu has it once an item has an image.
    - Every image shows whole, with the same circle and previews as in the dialog, in the order the items were entered. Items without an image are left out.
    - Changes are saved right away. *Undo* and `Ctrl+Z` take back every move since the page opened, across all images, and move the focus to the image that changed. The button stays at the bottom of the screen and is only there while there's something to take back.
    - With a finger, only a tap moves the spot. A swipe scrolls the page, which is full of images.
    - Faces aren't found automatically. That would take a model of several megabytes, and browsers don't let the app read the pixels of most linked images.
  - only duels can show an image whole (`object-fit: contain`, [§3.5](#35-duel-screen)), always in the middle of its frame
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
  "schemaVersion": 2,
  "appVersion": "0.13.0",
  "exportedAt": 1764075600000,
  "lists": [ /* RankingList */ ],
  "images": { "<key>": "data:image/webp;base64,…" }   // embedded uploads
}
```

- **Export**: one list from its card menu or the list page's Export menu; a **full backup** from Settings. The file name is `simply-ranked-<slug>-<yyyy-mm-dd>.json`: the slug is the list's title in lowercase ASCII words (`list` if none are left) or `backup`, and the date is local.
  - *Export* and *Download backup* embed the uploaded images. If there are any, a second entry, *Export without uploaded images* (on the list page: *Export list without uploaded images*, in Settings: *Download without uploaded images*), makes a much smaller file: uploads are left out and their items get no image. Image links are kept, since they cost almost nothing.
  - An upload that can't be read is left out the same way, and a toast says how many.
  - A full backup, with or without uploads, records its time as `lastBackupAt` in `meta` ([§5.6](#56-data-safety)).
- **Import** from Home, of a list file or a backup:
  - validated with **Zod**, which is **lazy-loaded** with the import code: the shape, the limits ([§15](#15-limits)), and every ID pointing at an item. `refine` and `previousRanking` may name deleted items, as the app leaves them there. Keys it doesn't know are dropped.
  - migrated to the current schema
  - cycles resolved via the conflict dialog **before** saving ([§3.7](#37-conflict-dialog), [§4.6](#46-conflicts-no-cycles-ever)), one list at a time, right after the question below
  - a list ID that already exists asks, one list at a time: **Replace**, **Import as copy** or **Cancel import**. The dialog says when each version was last changed. The copy gets new list and image IDs and "(copy)" after its title, as a duplicate does. Cancel imports nothing.
  - uploads go back into IndexedDB under their keys, unless an image here already has one. Replacing a list deletes the images only the old one used.
  - one list that isn't right refuses the whole file, with a readable reason: not a Simply Ranked file, from a newer version, no lists, a damaged list (named if it has a title), an image that can't be read, or no storage space left
  - nothing is saved until every question is answered. A single imported list opens, several leave you on Home with a toast.
- **Restore from backup** (Settings) takes a backup, not a single list's file, which it refuses with a pointer to *Import* on Home.
  - Once the file is checked, a dialog says when the backup was made, how many lists it holds and how many are here, and offers **Merge** (the import rules above, per list) or **Replace everything**, which asks once more. With no lists here, it restores straight away.
  - Replace everything leaves exactly the backup's lists and the images they use. Lists that can't be opened go too. The backup's cycles are still settled first, and Cancel keeps everything as it was.
  - Afterwards you're on Home, with a toast saying how many lists were restored.

### 7.2 Plain-text import

On the create page (and in *Add items*): paste text or drop a `.txt` / `.csv` file with one item per line and the optional `Name | Description | Image link` syntax ([§3.3](#33-create-list)).

### 7.3 Ranking export

From the list page's *Export* menu ([§3.4](#34-list-page)), once the first duel is answered: **copy** as text or Markdown, or **download** as:
- **Text**: the title, then `1. Name — Description`, one item per line
- **Markdown**: the title as a heading, then a numbered list. Markdown's special characters are escaped, so names show as written.
- **CSV**: `rank,name,description` with RFC 4180 quoting, CRLF line ends and a byte order mark, so Excel reads it as UTF-8. It has no title.

An in-progress list exports its ranking so far, marked *provisional*:
- the title says "(provisional)"
- the items not yet placed follow the ranking, in the order the ranking view shows them: under "Not yet placed" in text and Markdown, without a rank in the CSV
- the file name gets a tag: `simply-ranked-<slug>-provisional-<yyyy-mm-dd>.md`. File names otherwise follow [§7.1](#71-json-lists-and-backups).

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
| Lint / format | **@nuxt/eslint** | With stylistic rules (no Prettier) |
| Tests | **Vitest**, **@nuxt/test-utils**, **fast-check**, `@vitest/coverage-v8` | See [§12](#12-testing) |
| Type check | `nuxt typecheck` | `vue-tsc` |

**Dependency policy:** keep runtime dependencies few. Prefer the platform: `crypto.getRandomValues`, `createImageBitmap`, native radio buttons and file inputs, and a small own IndexedDB wrapper instead of `idb`. Each new runtime dependency needs a reason in the PR.

### 8.2 Project structure

```
.
├── app/                        # Nuxt 4 app (srcDir)
│   ├── app.vue
│   ├── layouts/default.vue     # header + footer
│   ├── pages/                  # routes from §3.1
│   ├── components/             # feature components (List*, Duel*, Ranking*, Item*, …)
│   ├── composables/            # useImport, useShortcuts, useBackupReminder, …
│   ├── plugins/                # settings.client.ts (applies the saved language and theme at startup), …
│   ├── stores/                 # lists.ts, settings.ts
│   ├── persistence/            # localStorage + IndexedDB adapters, migrations, the early theme script
│   └── utils/                  # parsing, export formats, image processing, locale picking
├── engine/                     # pure TS ranking engine (alias #engine), own tsconfig.json with only the ES library
├── modules/                    # local build modules: favicon.ts, pwa.ts, and shared/ for what they draw from
│   └── service-worker/         # the service workers pwa.ts compiles into sw.js, own tsconfig.json (WebWorker library)
├── layers/
│   └── ui/                     # own component library (auto-registered Nuxt layer, alias #layers/ui)
│       ├── nuxt.config.ts      # component prefix "Ui", Sass injection, font, /dev/ui in development
│       └── app/
│           ├── components/     # Button.vue → <UiButton>, Dialog.vue → <UiDialog>, …
│           ├── composables/    # useTheme (applies the theme; the app saves the choice)
│           ├── dev/            # UiShowcase.vue (the /dev/ui page, never in production builds)
│           └── assets/sass/    # tokens, mixins, functions, base/reset
├── i18n/locales/               # en.json, de.json
├── tests/                      # engine/, unit/, nuxt/, benchmark/ (Vitest projects)
├── scripts/                    # check-version.mjs
├── docs/                       # DESIGN.md, ALGORITHM.md, ROADMAP.md
└── .github/                    # workflows, issue/PR templates, dependabot.yml
```

### 8.3 Static hosting specifics

- `nitro.preset: 'github_pages'` creates `404.html` (the SPA fallback that makes deep links like `/lists/abc123` work) and `.nojekyll`.
- The build uses `NUXT_APP_BASE_URL=/Simply-Ranked/`. Local development uses `/`.
- No server routes, no server API, no runtime secrets.
- The **version** is read from `VERSION` at build time into `runtimeConfig.public.version` and shown in the footer.

### 8.4 Installable app (PWA)

- A **web app manifest** (`display: standalone`, start URL and scope under the base path, theme colors from the tokens) makes the app installable on phones and desktops. The name under the icon is "Simply Ranked".
- **Icons** are generated at build time from the Lucide trophy, like the favicon: the white trophy (`on-accent`) on the `accent` purple, as PNGs for Android and desktops (192 and 512 px, rounded corners), a maskable 512 px one, and a 180 px Apple touch icon. The repository holds no image files.
- The browser's bars, and the installed app's, take the `bg` color of the theme shown. Before the app starts they take the dark one, the default.
- A **service worker** (`sw.js`) keeps the built app in a cache and serves it from there, so the app starts offline, deep links included: every page gets `index.html`, and the app reads the route from the address. All data is local anyway, so everything works offline.
  - The cache is named after the build: a hash of `VERSION` and every kept file but the HTML, into which Nuxt writes a new build id each time. A deploy that changes nothing therefore offers no update. Files not named after their content are downloaded with that hash as a query, so no cache along the way hands over an older copy.
  - Cache names start with `simply-ranked-`, because other sites on `gragongit.github.io` share the origin's caches.
- **Updates:** the app looks for a new worker when it starts, every hour, and when it comes back to the foreground. A new version installs in the background, then a toast offers to reload. The app never reloads on its own, so no duel is interrupted.
  - Nuxt's own check for new builds (`experimental.appManifest`) is off, because it reloads the app at the next page change.
- In development there's no service worker. Its `sw.js` instead removes a worker that a production build served on the same address left behind (e.g. `npm run preview`), together with its caches.
- On iPhone and iPad, an installed app is exempt from Safari's 7-day storage wipe but **doesn't share storage with Safari**. Lists move over via export and import, and About and the README say so.
- `modules/pwa.ts`, our own build module, writes the manifest, the icons and the service worker. The built app is fewer than 70 files and about 1 MB, so it needs no Workbox. `@resvg/resvg-js`, a devDependency, rasterizes the icons; nothing of it ships to the browser.
  - The workers are TypeScript in `modules/service-worker/`, with their own `tsconfig.json` (ES and WebWorker libraries), referenced from the root one like `engine/`. TypeScript (a devDependency) compiles them to plain scripts once the pages are prerendered, and the module puts the build's file list in front.

---

## 9. Design system

Everything visual flows from **tokens**, so a redesign means mostly editing tokens, not components.

### 9.1 Direction

- Clean with a playful touch: generous spacing, rounded cards, subtle motion, one celebratory moment.
- **Dark mode by default**; Light and System are available. Accent: **violet** (e.g. `#7c3aed` as the brand base).
- Mobile-first: duel cards are stacked on narrow screens and side by side from the `sm` breakpoint (640 px).
- Font: **Plus Jakarta Sans** (variable).

### 9.2 Sass architecture (`layers/ui/app/assets/sass/`)

| File | Purpose |
|---|---|
| `_tokens.sass` | Sass maps: palette, semantic colors per theme, spacing scale, type scale, radii, shadows, motion, z-index, breakpoints |
| `_functions.sass` | `token()`, `space()`, … helpers returning `var(--sr-…)` |
| `_mixins.sass` | `bp-up()`, `bp-down()`, `hover`, `safe-padding()`, `focus-ring`, `visually-hidden`, `reduced-motion`, `short-screen`, `forced-colors`, `surface()`, … |
| `base.sass` | Reset, emitting the CSS custom properties (`:root` / `[data-theme='light']`), body and typography defaults |

- Tokens are emitted as **CSS custom properties** (`--sr-color-bg`, `--sr-space-4`, …) because the theme switches at runtime.
- `_functions` and `_mixins` are injected into every component via `@use` (`additionalData`, as absolute `file:` URLs, because Sass reads the `#` of `#layers/ui` as a URL fragment).
- Contrast is part of the tokens: every text color reaches 4.5:1 on every surface, and `focus` and `border-strong` reach 3:1, in both themes. `tests/unit/contrast.test.ts` enforces this, so a redesign of the tokens can't silently break readability.
- All Sass, partials included, uses the indented syntax. Components use `<style lang="sass" scoped>` with **BEM-ish** class names.
  - Exception: components built on Reka's positioned or teleported parts (menu, tooltip, toasts, …) use **unscoped** styles. Reka wraps positioned parts in a positioning element and teleports toasts into their viewport, so Vue's scope attribute doesn't reach the styled element. `tests/unit/popper-styles.test.ts` enforces this.
- **No hard-coded colors** outside `_tokens.sass`, except system colors such as `Highlight` in high contrast mode.
- **Hover styles** go through the `hover` mixin, which limits them to devices that can hover, so a tap doesn't leave them stuck. `tests/unit/hover-styles.test.ts` enforces this.
- Color mode: VueUse `useColorMode` with the attribute `data-theme`, default `dark`. The choice is saved as `colorMode` in `simply-ranked:settings` (§5.2), and the early script that prevents a dark flash reads it from there.
  - The layer keeps the choice in shared state (`useThemePreference`) and doesn't save it. The app's `settings` store sets the saved value before `useTheme()` first applies it, and saves changes.

### 9.3 Components (`layers/ui`, prefix `Ui`)

| Group | Components |
|---|---|
| Basics | `UiButton` (primary, secondary, ghost, danger, danger-ghost; sm/md/lg), `UiIconButton`, `UiIcon`, `UiCard`, `UiBadge`, `UiKbd`, `UiSpinner`, `UiProgress`, `UiEmptyState`, `UiNotice` |
| Forms | `UiField` (label, hint, error), `UiInput`, `UiTextarea`, `UiSegmentedControl` (native radios, always one row, full width without icons on phones), `UiFileDrop` |
| Overlays (Reka UI) | `UiDialog`, `UiConfirmDialog`, `UiMenu`, `UiTooltip`, `UiToast` + `UiToaster` |

App-level components (in `app/components/`) build on these: `ListCard`, `ItemAvatar`, `ImagePicker`, `ImagePositioner`, `ImageSpotPicker`, `DuelCard`, `RankingView`, `ConflictDialog`, `CelebrationOverlay`, …

A **development-only `/dev/ui` page** shows every `Ui*` component in all variants and both themes. It is excluded from production builds.

### 9.4 Branding

- No artwork files in the repository. The logo is the Lucide **`trophy`** icon plus the wordmark set in the UI font.
- The **favicon** is generated at build time from the Lucide icon data as an SVG data URI, so there is no image file in the repo. Browsers without SVG favicon support show their default icon.
  - `modules/favicon.ts` colors it with the `accent-text` token of the light theme, or of the dark theme when the system is dark.
- AI-drafted logo concepts may live in the **gitignored `art/`** folder for reference only. The app never uses them.
- No OG image for now.

---

## 10. Internationalization

- **@nuxtjs/i18n**, strategy **`no_prefix`** (URLs never change), locales **`en`** (default) and **`de`**, lazy-loaded JSON in `i18n/locales/`.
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
  - everything is reachable and usable by keyboard, with a visible focus ring
  - labeled controls
  - contrast checked in both themes
  - `prefers-reduced-motion` respected (no confetti, no slide animations)
  - live-region announcements on the duel screen
  - dialogs trap and restore focus (handled by Reka)
  - a control that disappears or turns off when pressed passes the focus on. Loading buttons keep it.
  - beyond AA, the high contrast mode of the system (`forced-colors`) is supported: it shows the selected option and how far a progress bar is
- **Browsers**: the last 2 versions of Chrome, Edge, Firefox and Safari (including iOS). Only "Baseline widely available" platform features, or features with a fallback.
- **Phones first**: every page and component works from 320 px wide up to wide desktop, without sideways scrolling. Touch targets are at least 24 px, nothing depends on hover, and the shell respects safe-area insets.
- **Short screens**, down to 320 × 256 px (400 % zoom): below 600 px of height, a dialog scrolls as a whole, so its fields and buttons stay reachable. On taller screens only its content scrolls, between the title and the buttons. Menus fit the space next to their button and scroll.
- **Performance**:
  - engine < 16 ms per answer at 500 items
  - initial JS < 200 KB gzipped on every page (Zod with the import code, and the history page are lazy-loaded). This counts what a page needs to show, not what it fetches ahead afterwards.
  - no layout shift on the duel screen (CLS 0)

---

## 12. Testing

| Layer | Tooling | Focus |
|---|---|---|
| Engine | Vitest (node), **fast-check** | Property tests: with a random hidden true order, the engine (1) reproduces it exactly, (2) never exceeds the worst-case duel bound, (3) never asks a comparable pair, (4) terminates under random skips, (5) always detects cycles, (6) keeps the list ranked after deleting an item from a ranked list. Plus example-based tests and a 500-item benchmark. **Coverage ≥ 95 %.** |
| Stores and persistence | Vitest + @nuxt/test-utils | Load and save, migrations, quota handling, cross-tab reload, import validation, conflict-on-import |
| Utils | Vitest | Bulk-text and CSV parsing, export formats, monogram colors |
| Design tokens | Vitest (node), Sass | WCAG AA contrast of every text, border and fill pair in both themes |
| Pages and components | Vitest + @nuxt/test-utils | Every page with its dialogs, and the `Ui*` components that have behavior, such as focus, menus and toasts |
| End-to-end | None in v1 | Playwright may follow later |

---

## 13. Build, CI and deployment

- **npm scripts**: `dev`, `build` (= `nuxt generate`), `preview`, `lint`, `lint:fix`, `typecheck`, `test` and `test:coverage` (both without the benchmark), `test:bench`, `check:version`.
- **`ci.yml`** (pull requests, manual runs, and called by `deploy.yml` on every push to `main`): `npm ci` → lint → typecheck → test (with coverage thresholds) → benchmark → `check:version` (VERSION equals the newest CHANGELOG heading) → `nuxt generate` with `NUXT_APP_BASE_URL=/Simply-Ranked/`. When called by `deploy.yml`, it also uploads `.output/public` with `actions/upload-pages-artifact`.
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
  - `X`: huge new features, like a tier list
  - `Y`: new features and bigger changes to existing ones
  - `Z`: bug fixes, small improvements and changes behind the scenes
- Repo-only changes (templates, workflows, docs) **don't bump** the version.
- Development ran from **`0.1.0`** (first runnable app) to **`1.0.0 - Release`**.
- **CHANGELOG.md** keeps the project's established format:
  - the intro paragraph with the scheme
  - entries `## X.Y.Z - Title` with bullets written for users, newest first
  - it **always ends** with:

    ```
    ---

    **You reached the bottom of the changelog. Go get yourself a cookie! 🍪**
    ```
- CI checks that `VERSION` matches the newest CHANGELOG heading.

### 14.4 README

Follows the vibe of [Simply Kanban](https://github.com/GragonGit/Simply-Kanban), written out like a full public repository:
- an img.shields.io **"Visit Now" badge at the top and bottom** (violet `7c3aed`)
- screenshots uploaded as GitHub attachments (placeholders until then)
- **"Your data stays with you!"**
- sections: How it works (linking to `ALGORITHM.md`), Features, Import & Export, Back up your lists, Use it as an app, Languages, Development (short, linking to CONTRIBUTING), Contributing, License
- a friendly call to action before the bottom badge

### 14.5 Workflow rules

- **Claude never commits or pushes.** The maintainer commits.
- [ROADMAP](./ROADMAP.md) holds only unfinished features. A bigger one is split into steps there, and work proceeds **one step at a time**, each ending in a commit-sized, verified state and ticked in the same commit.
- Once all its steps are done, a feature is deleted from the roadmap. What stays true about it is in this document, and what changed is in the changelog.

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
| D5 | Confidence is a separate quality layer (local, noisy-OR) | Keeps the order exact while ordering Refine's questions and suggesting culprits. |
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
| D17 | Ranking strength counts nearby pairs compared directly, not mean confidence | A settled ranking reads 100 %, two items right after their duel too, and Refine never asks the same question twice. Mean confidence never reached 100 %. |
| D18 | An image's position is an `object-position` in percent, picked as a spot on the whole image | One value fits every frame and image size, and the stored image stays whole for *Full images*. There's no zoom, since uploads are stored at 512 px. |

---

## 17. Risks and open points

| Risk / point | Mitigation |
|---|---|
| Browsers wiping storage (Safari 7-day rule) | `storage.persist()`, backup reminders, one-click backup, installing the app (PWA), a README section. |
| localStorage quota shared across the origin | Prefixed keys, compact IDs and timestamps, images in IndexedDB, clear quota errors. |
| Safari can't encode WebP via canvas | Detect from the output `blob.type` and fall back to JPEG or PNG. |
| The confidence parameters may feel off in practice | Constants in one file, tuned with a simulated user, and documented in `ALGORITHM.md`. |
| The VueUse pin may conflict with future Reka versions | Dependabot PRs and a check in each dependency update. |
| SVG favicon not shown in some browsers | Acceptable. Revisit if real artwork is added later. |
| Impressum page privacy text is generic (no mention of GitHub Pages hosting or local storage) | The maintainer will update <https://gragongit.github.io/Info/> separately. |
| The design may be reworked later | Token-driven Sass and a component layer, so a redesign is mostly token edits. |
