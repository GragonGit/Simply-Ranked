# Simply Ranked: Implementation Plan

This is the ordered, step-by-step plan to build Simply Ranked from an empty repository to **v1.0.0**.
Every step is **commit-sized** and builds on the ones before it. The *what* and *why* live in [DESIGN.md](./DESIGN.md); this file is the *in which order*.

## How we work

1. **One step at a time.** A step is finished completely before the next one starts.
2. Each step ends with:
   - `npm run lint`, `npm run typecheck` and `npm test` passing (once those exist)
   - `CHANGELOG.md` + `VERSION` updated **if the step changes the app** (see *Version* below)
   - the step's checkbox ticked in this file
   - a short summary and a **suggested commit message**
3. **Claude never commits.** The maintainer reviews, commits, and says "next".
4. If a step turns out bigger than expected, it is split here first. The plan may change, but only by editing this file.
5. **Phones first.** From step 13c on, every step that adds or changes UI checks it from 320 px wide up to desktop, in both themes, before it counts as done.

**Version column:**
- `—` means a repo-only change, no bump.
- `Y` means a new `0.Y.0` entry.
- `Z` means a new `0.Y.Z` entry.

The first runnable app is `0.1.0`; the last step is `1.0.0 - Release`. Exact numbers follow from the order in which steps land.

---

## Phase 0: Repository foundation

- [x] **1. Repository hygiene** · Version `—`
  - `LICENSE` with the official **CC BY-NC-SA 4.0** legal code.
  - `.gitignore`:
    - Node and Nuxt output (`node_modules`, `.nuxt`, `.output`, `.data`, `dist`, coverage, logs, `.env*`)
    - OS files and **all editor settings** (`.vscode/` entirely, `.idea/`)
    - **`art/`**, **`CLAUDE.md`** and **`.claude/`**
  - `.gitattributes` (LF line endings), `.editorconfig`, `.nvmrc` (`26`).
  - `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1; reports via GitHub's private reporting / maintainer profile).
  - `SECURITY.md` (GitHub private vulnerability reporting).
  - Local, gitignored **`CLAUDE.md`** with the project rules:
    - never commit
    - one step at a time
    - CHANGELOG / VERSION rules including the cookie line
    - no AI art in the repo
    - i18n for every string (EN + DE)
    - tokens only, no hard-coded colors
    - the engine stays pure TypeScript
  - *Done when:* the files exist, and `git status` shows neither `art/`, `CLAUDE.md` nor anything in `.vscode/`.

- [x] **2. GitHub templates & Dependabot** · Version `—`
  - `.github/ISSUE_TEMPLATE/` with a bug report form, a feature request form and `config.yml`.
  - `.github/pull_request_template.md`, with a checklist: lint, typecheck, tests, i18n EN + DE, CHANGELOG / VERSION if app-facing.
  - `.github/dependabot.yml` (npm + GitHub Actions, weekly, grouped).
  - *Done when:* the YAML is valid and the templates render sensibly in GitHub's preview after a push.

## Phase 1: Scaffold & tooling

- [x] **3. Nuxt scaffold** · Version **`0.1.0`**
  - Nuxt 4.7 app in `app/`. `package.json` is `"private": true` with **no version field**.
  - `nuxt.config.ts`:
    - `ssr: false`
    - `nitro.preset: 'github_pages'`
    - `app.baseURL` from `NUXT_APP_BASE_URL` (default `/`)
    - TypeScript strict + `noUncheckedIndexedAccess`
    - the `#engine` alias pointing to `engine/`
  - The `VERSION` file is read into `runtimeConfig.public.version`.
  - Placeholder `app.vue` ("Simply Ranked").
  - `VERSION` = `0.1.0`. `CHANGELOG.md` in the maintainer's format with `## 0.1.0 - Project Setup`, **ending with the cookie line**.
  - `scripts/check-version.mjs` (VERSION must equal the newest CHANGELOG heading) and the `check:version` script.
  - *Done when:*
    - `npm run dev` shows the placeholder
    - `npm run build` creates `.output/public` including `404.html` and `.nojekyll`
    - `npm run check:version` passes and fails on a mismatch

- [x] **4. Linting & type checking** · Version `—`
  - `@nuxt/eslint` with stylistic rules (`eslint.config.mjs`), no Prettier.
  - `vue-tsc` / `typescript` for `nuxi typecheck`.
  - Scripts `lint`, `lint:fix`, `typecheck`.
  - *Done when:* all three run clean on the scaffold.

- [x] **5. Test setup** · Version `—`
  - Vitest with two projects:
    - `engine`: node environment, `tests/engine/**`
    - `nuxt`: Nuxt environment via `@nuxt/test-utils`, `tests/nuxt/**` (Nuxt's convention, type-checked by its app tsconfig)
  - `@vitest/coverage-v8` with a **≥ 95 % threshold for `engine/`**, and `fast-check`.
  - Scripts `test`, `test:coverage`.
  - One trivial passing test per project.
  - *Done when:* `npm test` and `npm run test:coverage` pass locally.

- [x] **6. CI & deployment workflows** · Version `—`
  - `.github/workflows/ci.yml` (pull requests, manual, reusable): `npm ci` → lint → typecheck → test:coverage → check:version → `nuxt generate` with `NUXT_APP_BASE_URL=/Simply-Ranked/` → `actions/upload-pages-artifact` when called by the deploy.
  - `.github/workflows/deploy.yml` (push to `main`): runs `ci.yml`, then `actions/deploy-pages`, with the minimal permissions and concurrency group. Only commits that pass CI go live.
  - Until the 1.0.0 release, `deploy.yml` runs only manually and `ci.yml` also runs on pushes to `main`; Pages stays disabled (step 35 switches it on).
  - *Done when:* both workflows are valid.

## Phase 2: Design system (`layers/ui`)

- [x] **7. Sass foundation, tokens & theming** · Version `Y` (*Design Foundation*)
  - `sass-embedded`; the `layers/ui/` Nuxt layer with the `Ui` component prefix.
  - `_tokens.sass`, `_functions.sass`, `_mixins.sass`, `base.sass`, with CSS custom properties for **dark (default)** and light. `@use` injection into every component.
  - `@vueuse/nuxt` + `@vueuse/core` **pinned to v14**. Color mode via `useColorMode` (`data-theme`, key `simply-ranked:color-mode`).
  - `@nuxt/fonts` with Plus Jakarta Sans (self-hosted).
  - A dev-only `/dev/ui` page skeleton with a theme toggle, excluded from production.
  - *Done when:* the placeholder page uses tokens and the font, the theme switch works in `/dev/ui`, the production build has no `/dev/ui`, and there are no hard-coded colors outside `_tokens.sass`.

- [x] **8a. Icons & action components** · Version `—`
  - `@nuxt/icon` + `@iconify-json/lucide`, **client-bundled with no Iconify API calls** (verified in the network tab).
  - `UiIcon`, `UiSpinner`, `UiButton` (variants, sizes, loading, link mode), `UiIconButton`.
  - Shown in `/dev/ui` in both themes; tests for `UiButton` (variants, disabled, slots) and `UiIconButton` (accessible name).
  - *Done when:* the components look right in both themes and are keyboard and focus correct.

- [x] **8b. Display components** · Version `—`
  - `UiCard`, `UiBadge`, `UiKbd`, `UiProgress`, `UiEmptyState`.
  - Shown in `/dev/ui` in both themes; a test for `UiProgress` (ARIA values).
  - *Done when:* the components look right in both themes and screen readers get the right roles and values.

- [x] **9. Form components** · Version `—`
  - `UiField` (label, hint, error, wired up with `aria-describedby`), `UiInput`, `UiTextarea` (auto-grow), `UiSegmentedControl` (native radios), `UiFileDrop` (drag & drop + click, accept filter).
  - Shown in `/dev/ui`; tests for `UiField` accessibility wiring and `UiFileDrop` events.
  - *Done when:* everything is usable by keyboard only and screen-reader labels are correct.

- [x] **10a. Dialogs (Reka UI)** · Version `—`
  - `reka-ui`; `UiDialog` (title, description, body, footer, optional close button) and `UiConfirmDialog` with a promise-based `useConfirm()`.
  - Shown in `/dev/ui`; tests for the `UiDialog` wrapper (open/close, Esc, focus restore) and `UiConfirmDialog` (resolves true/false).
  - *Done when:* focus is trapped and restored, Esc closes, and `npm ls @vueuse/core` shows one copy.

- [x] **10b. Menu & tooltip (Reka UI)** · Version `—`
  - `UiMenu` (dropdown with items, separators, danger items) and `UiTooltip`; `UiIconButton` shows its label as a tooltip.
  - Shown in `/dev/ui`; tests for menu keyboard selection and the tooltip's accessible description.
  - *Done when:* both work by keyboard alone (arrow keys, Enter, Esc, typeahead in menus).

- [x] **10c. Toasts (Reka UI)** · Version `—`
  - `UiToast` + `UiToaster` and a `useToast()` composable (tones, optional action, auto-dismiss that pauses on hover and focus).
  - Shown in `/dev/ui`; tests for `useToast` (queue, action, dismiss).
  - *Done when:* toasts are announced by screen readers and reachable by keyboard (F8 hotkey).

## Phase 3: App shell

- [x] **11. Internationalization** · Version `Y` (*Languages*)
  - `@nuxtjs/i18n`, `no_prefix`, `en` + `de`, lazy JSON in `i18n/locales/`, `detectBrowserLanguage: false`.
  - A plugin picks the locale from the saved setting, then `navigator.languages`, then `en`, and saves changes. **No cookies set** (verified).
  - The placeholder page strings are translated.
  - *Done when:* a German browser gets DE, the choice survives reloads, and no cookie appears in DevTools.

- [x] **12. Layout, navigation & footer** · Version `Y` (*App Shell*)
  - `layouts/default.vue`:
    - header: Lucide `trophy` icon + wordmark, links to About and Settings
    - footer: `v{version}` linking to the CHANGELOG on GitHub, a GitHub link, and a discreet **Impressum & Datenschutz** / *Legal notice & privacy* link to <https://gragongit.github.io/Info/>
  - Favicon as an **SVG data URI generated at build time from the Lucide icon data**; no image file.
  - Placeholder pages for every route in DESIGN §3.1, a catch-all 404 page, and translated page titles via `useHead`.
  - Optional, by the maintainer: an AI logo draft in the gitignored `art/`, never used by the app.
  - *Done when:* every route renders inside the shell in both languages and themes, deep links work in `npm run preview` of the generated build, and the favicon shows in Chromium and Firefox.

- [x] **13a. Settings: language & theme** · Version `Y` (*Settings*)
  - `/settings`: language (`UiSegmentedControl` EN/DE) and theme (Dark / Light / System). A `settings` Pinia store persisted to `simply-ranked:settings`.
  - The theme moves from its own key `simply-ranked:color-mode` into that object as `colorMode`, including the early theme script. `useTheme` then gets its storage from the app instead of owning a key.
  - *Done when:* the settings persist and apply instantly.

- [x] **13b. About** · Version `Y` (*About*)
  - `/about`: what the app is, how duels work (short), "your data never leaves your browser", the backup advice (Safari / iOS), and links to the repo and `ALGORITHM.md`.
  - *Done when:* About reads well in EN and DE.

- [x] **13c. Responsive & touch foundation** · Version `Z`
  - Check every `Ui*` component, the shell and the existing pages from 320 px up, in both themes, and fix what breaks. Known: `UiSegmentedControl` wraps into a lopsided blob on narrow screens.
  - Hover styles only where a pointer can hover (`@media (hover: hover)`), so taps don't leave sticky hover states.
  - `viewport-fit=cover` and safe-area insets in the shell, so notched phones and the installed app (step 30d) keep content clear of system bars.
  - Done before the feature pages, so they build on components that already work on phones.
  - *Done when:* nothing scrolls sideways or overlaps at 320 px, and `/dev/ui` and every page look right on a phone-sized viewport.

## Phase 4: Ranking engine (`engine/`, pure TypeScript)

- [x] **14. Engine core: graph, closure, cycles** · Version `—`
  - Types (`ItemId`, `Answer`, `Skip`, `EngineInput`, …), ID↔index mapping, the answer graph, **bitset transitive closure**, comparability, the cycle check for a new edge, and the **shortest cycle** via breadth-first search.
  - Example tests + property tests (closure correctness against a naive reference; cycle detection always finds the cycle).
  - **Purity guard:** `engine/tsconfig.json` with only the ES library (no DOM, `types: []`), referenced from the root `tsconfig.json` so `nuxt typecheck` covers it. Nuxt's own tsconfigs can't do this: their declarations pull in Node types.
  - *Done when:* coverage ≥ 95 % for these modules, there are no imports outside `engine/`, and a Node or DOM global in `engine/` fails the typecheck.

- [x] **15a. Analysis & estimates** · Version `—`
  - `analyze()` and its `Analysis` type: chain derivation in insertion order; unplaced ranges; parked items; status (New / In progress / Ranked).
  - `estimateDuels`, remaining estimate, progress.
  - Example tests for each state, and property tests: the chain agrees with the closure, every range is exact, parking matches the skips, and a fresh list's estimate equals `estimateDuels`.
  - *Done when:* the analysis properties hold and the table in DESIGN §4.5 is reproduced by `estimateDuels`.

- [x] **15b. Scheduler** · Version `—`
  - `nextDuel`: binary-insertion pivot closest to the middle, alternative pivots on skips, parking, re-asking the oldest skip.
  - Property tests with a random hidden order and a simulated user (with and without random skips):
    - the exact order is reproduced
    - the number of duels is ≤ the worst-case bound
    - a comparable pair is never asked
    - it always terminates
  - A **500-item benchmark** (< 16 ms per answer with a CI margin), in its own Vitest project run by `npm run test:bench` (also in CI), since coverage distorts timing.
  - *Done when:* all properties hold over thousands of runs and the benchmark stays within budget.

- [x] **16. Engine mutations & item lifecycle** · Version `—`
  - Helpers for:
    - undo (the newest user log entry)
    - flip and delete answer (with cycle check)
    - adding items (batch shuffle with an injectable seeded RNG)
    - deleting an item: **ranked → inherited `P → Q` answer at weight 1.0**; **partly ranked → removed as if it never existed**
    - start over (snapshot if ranked)
  - Property test: deleting any item from a ranked list keeps it ranked.
  - *Done when:* every row of DESIGN §4.9 is covered by tests.

- [x] **17. Confidence & Refine** · Version `—`
  - Edge weights (`D = 0.9`, inherited `1.0`, repeated answers), local path enumeration (`d ≤ 3`), edge-disjoint noisy-OR, ranking strength, item indicator, `nextRefineDuel`, and the suggested drop for cycles (weakest, then oldest).
  - Parameters live in `engine/confidence.ts`.
  - Tests check the expected numbers from DESIGN §4.7: a fresh ranking at ≈ 81 % strength, and ≈ 2 refine duels per item to reach 95 %.
  - *Done when:* the numbers match (or the parameters are tuned and DESIGN updated with the reason).

- [x] **18. `docs/ALGORITHM.md`** · Version `—`
  - A readable deep dive covering graph, closure, binary insertion, skips and parking, estimates, conflicts, confidence and Refine. It includes worked examples, the duel-count table and the parameters, and is linked from DESIGN and README.
  - *Done when:* someone new can follow it without reading the code.

## Phase 5: Data layer

- [x] **19a. Persistence** · Version `—`
  - Schema v1 types (DESIGN §5.1) and the short-ID generator.
  - The localStorage adapter: prefixed per-list keys and `meta`, batched writes with a flush when the page is hidden, and `QuotaExceededError` reported instead of failing silently.
  - The migrations framework and the rejection of newer schemas.
  - Tests: round-trip, migrations, newer data, unreadable keys, quota error path.
  - *Done when:* saved lists load back identically, and every error path is tested.

- [x] **19b. Lists store** · Version `—`
  - The `lists` Pinia store with actions that delegate to the engine, and memoized analysis per list revision.
  - Cross-tab sync via the `storage` event.
  - Tests: actions, reloads, cross-tab reload.
  - *Done when:* a list created in one tab appears in another, and reloads keep everything.

- [x] **20. Image storage & processing** · Version `—`
  - Own small IndexedDB wrapper (`simply-ranked` / `images`).
  - Processing: `createImageBitmap` → resize to ≤ 512 px → WebP 0.82 with **JPEG / PNG fallback when WebP encoding is unsupported**. Input ≤ 20 MB.
  - Orphan garbage collection (wired to app idle in step 31), and image copies for duplicating a list (used in step 21).
  - Tests with `fake-indexeddb` (dev-only) and processing units with mocks.
  - *Done when:* uploads round-trip, orphans are removed, and the Safari fallback path is tested.

## Phase 6: Features

- [x] **21. Home page** · Version `Y` (*Lists*)
  - The grid of `ListCard`s:
    - title, item count and status badge
    - a progress bar while in progress
    - a monogram thumbnail (the image comes in step 24)
  - Sorted by last activity; the card menu: open, continue, duplicate (*with progress* / *fresh*, copying its images), delete (confirm).
  - The empty state with the three **example lists** (EN / DE).
  - *Done when:* examples can be created, duplicated and deleted, and the cards update live.

- [x] **22. Create list** · Version `Y` (*Create Lists*)
  - `/lists/new`: title and description, the bulk textarea with `Name | Description`, `.txt` / `.csv` drop.
  - Live count, **duel estimate**, **warning above 50**, the 500 limit, duplicate highlighting with a "Remove duplicates" fix, and the field limits from DESIGN §15.
  - `navigator.storage.persist()` is requested when the first list is created.
  - *Done when:* invalid input can't be saved, and the parser and CSV handling have unit tests.

- [x] **23a. List page & adding items** · Version `Y` (*List Page*)
  - `/lists/[id]`: the header (edit title and description), status, state-dependent primary and secondary actions (DESIGN §3.4), and "List not found".
  - The plain item view (for every status until the ranking view in step 26).
  - Add items: the bulk input from the create page as a shared component, with a duel estimate for the new items.
  - *Done when:* every action on the page works, and adding items to a ranked list makes it *In progress*.

- [x] **23b. Editing & deleting items** · Version `Y` (*Manage Items*)
  - Edit an item (name and description) in a dialog, with the field limits and unique names.
  - Delete an item after a confirmation that explains the engine semantics (ranked vs partly ranked, DESIGN §4.9).
  - *Done when:* both work in every status, and the status changes correctly when items are deleted.

- [x] **24. Images** · Version `Y` (*Images*)
  - `ImagePicker`: file, drag & drop, paste, URL.
  - The full `ItemAvatar`: image cropped to fill the frame, monogram fallback, broken-URL fallback, `referrerpolicy="no-referrer"`.
  - Integrated in the item dialog, the list cards (top-ranked / first image) and the item list.
  - *Done when:* uploads, URLs, removal and replacement work, and the storage usage stays small.

- [x] **25. Duel screen** · Version `Y` (*Duels*)
  - `/lists/[id]/duel` with `DuelCard`s of equal size, randomized sides, and stacked on phones.
  - Pick, **skip**, multi-step **undo** and leave, with shortcuts `←` `→` `Space` `Ctrl/⌘+Z` `Esc` (inactive in dialogs and inputs) and a key legend.
  - Progress and remaining estimate, instant autosave and resume, the "last missing comparison" hint, and a live region.
  - *Done when:* the Seasons example can be fully ranked with the keyboard alone and survives a reload mid-way.

- [x] **26a. Ranking view** · Version `Y` (*Rankings*)
  - **Ranked**: a numbered list with the top-3 podium and expandable direct duels.
  - **In progress**: the provisional chain plus the "Not yet placed" group with ranges.
  - **New**: the items in the order they were entered.
  - *Done when:* all three states render correctly in both themes and languages.

- [x] **26b. Celebration** · Version `Y` (*Celebration*)
  - A `CelebrationOverlay` with home-made confetti when a ranking is finished (a calm fade with reduced motion), then the ranking.
  - *Done when:* finishing a ranking celebrates once on the list page, with the burst or, with reduced motion, the fade.

- [x] **27a. History** · Version `Y` (*History*)
  - `/lists/[id]/history`: answers newest first ("#42 · Pizza beat Sushi · 2 days ago") with source badges.
  - **Delete** with a confirmation that says whether the ranking changes, then recomputation.
  - *Done when:* deleting an answer the ranking depends on puts the list back in progress, and deleting one that other answers back up keeps it ranked.

- [x] **27b. Flip & conflicts** · Version `Y` (*Conflicts*)
  - **Flip** with confirmation.
  - `ConflictDialog` when a flip would close a cycle: drop an answer (weakest pre-selected) or cancel.
  - *Done when:* a flip that would close a cycle can be resolved by dropping any answer of the cycle, or cancelled, and no cycle is ever saved.

- [x] **27c. Ask me again** · Version `Y` (*Ask me again*)
  - The conflict dialog's **ask me again**: a mini-session over the cycle's pairs. If the fresh answers form a cycle again, the dialog comes back without this option.
  - *Done when:* flipping an answer that creates a cycle walks through every dialog path correctly, and no cycle can be saved.

- [x] **28a. Ranking strength** · Version `Y` (*Ranking strength*)
  - The ranking strength in a ranked list's header, as a meter.
  - *Done when:* a ranked list shows the strength the engine computes, and a list that isn't ranked doesn't.

- [x] **28b. Confidence rework** · Version `Y` (*Confidence*)
  - The ranking strength counts the nearby pairs (up to 3 places apart) compared directly, instead of averaging confidence, so a settled ranking reads 100 %. Two items read 100 % right after their duel.
  - Refine asks only the nearby pairs not compared yet, least supported first, and never the same question twice. Confidence stays for that order and the conflict suggestion.
  - The per-item indicator stays out for now. It is in DESIGN §18, counting compared nearby pairs.
  - DESIGN §4.7 and §4.8 and ALGORITHM.md §8, §9 and §13 explain the change with the new numbers.
  - *Done when:* small and fresh rankings read as agreed, and the engine's tests and ALGORITHM.md's numbers match.

- [x] **28c. Refine** · Version `Y` (*Refine*)
  - The duel screen in `?mode=refine`: strength progress towards 100 %, a persisted session (no repeats), auto-finish, and conflicts.
  - *Done when:* a ranked example reaches 100 % via Refine, leaving and coming back continues the session, and a contradicting answer opens the conflict dialog.

- [x] **28d. Start over** · Version `Y` (*Start over*)
  - **Start over**: confirmation, a snapshot of the previous ranking, **movement badges** (↑ ↓ = new), and *Clear comparison*.
  - *Done when:* Start over → re-rank shows correct movement, and *Clear comparison* removes it.

- [x] **28e. Quieter item rows** · Version `Z`
  - An item's edit button shows only once its row is opened, since editing is rare.
  - Decided with the maintainer: every row opens, also on a new list and for items not placed yet, and a labeled *Edit* button sits in the opened part, below the duels.
  - *Done when:* the ranking shows no edit buttons until a row is opened, and every item can still be edited in every list state, by mouse and keyboard.

- [x] **28f. Image links in the item input** · Version `Y`
  - The item input on the create page and in *Add items* takes an optional image link: `Name | Description | https://…`. A CSV's third column works the same.
  - Links are checked as in the item dialog, and a line with an invalid one is pointed out before saving.
  - Decided with the maintainer: the second part is always the description, so a link alone goes after an empty one (`Name | | https://…`). A third part that isn't a web address is pointed out, never kept as part of the description.
  - *Done when:* items created from text or a CSV with image links show their images, and invalid links are caught before saving.

- [x] **29a. JSON export** · Version `Y` (*Export*)
  - JSON export of a single list (card menu and list page) and a **full backup** (Settings), with images embedded as base64, or **without images** for a smaller file (uploads left out, image links kept), and the file-name scheme.
  - Decided with the maintainer: two menu entries, *Export* and *Export without uploaded images*, the second only when there are uploads. Settings does the same with two buttons.
  - Records the backup time in `meta`.
  - *Done when:* exported files are valid, with and without images.

- [x] **29b. Ranking export** · Version `Y` (*Ranking export*)
  - Ranking export as text, Markdown and CSV, plus copy to clipboard; marked provisional while in progress.
  - Decided with the maintainer: an *Export* menu left of the list page's "…" menu holds the ranking exports and the list's JSON export, which moved there from "…". The items not yet placed are listed after the ranking, and `—` separates name and description.
  - *Done when:* each format is right for ranked and in-progress lists, and the CSV quoting is tested.

- [x] **30a. Import** · Version `Y` (*Import*)
  - *Import* on Home, in the empty state too: a list file or a backup. Validated with **lazy-loaded Zod** (the shape, the limits, and every ID pointing at an item), then migrated. Corrupt files and files from a newer version are refused with readable errors.
  - Uploaded images go back into IndexedDB.
  - A list ID that already exists asks **Replace** or **Import as copy** (the copy gets new list and image IDs).
  - Until 30b, a list with a cycle is refused with a readable error.
  - Decided with the maintainer: a list that's already here is asked about one at a time, and Cancel imports nothing. A single imported list opens, several stay on Home with a toast. One broken list refuses the whole file. A copy gets "(copy)" after its title.
  - *Done when:* exporting, deleting and importing round-trips losslessly (images included), and corrupt and newer-schema files are refused with readable errors.

- [x] **30b. Cycles in imports** · Version `Y` (*Import conflicts*)
  - Cycles in an imported list are resolved one at a time through the conflict dialog before anything is saved ([§4.6](DESIGN.md#46-conflicts-no-cycles-ever)). Cancel aborts the import.
  - Each list is asked about in turn: whether to replace it if it's here, then its cycles. The answer that closed a cycle is a choice too, since it's stored in the file.
  - *Done when:* a file with cycles imports only once each is resolved, and cancelling saves nothing.

- [x] **30c. Restore from backup** · Version `Y` (*Restore*)
  - Settings: **restore from backup**, with **Merge** (the import rules, per list) or **Replace everything** (double confirmation).
  - Decided with the maintainer: the file is picked first, then a dialog says what it holds and offers Merge or Replace everything. Only backups are taken, and a restore ends on Home with a toast.
  - *Done when:* Replace everything leaves exactly the backed-up lists and images, and Merge keeps the lists that aren't in the backup.

- [x] **30d. Installable app (PWA)** · Version `Y` (*Install*)
  - First, decide with the maintainer: the service worker tooling (e.g. `@vite-pwa/nuxt`) and how the icons are rasterized at build time.
  - Decided with the maintainer: our own build module, `modules/pwa.ts`, writes the manifest now and the service worker in 30e, with no new runtime dependency. `@resvg/resvg-js` (devDependency) rasterizes the icons. The icon is the white trophy on the accent purple, and the name under it is "Simply Ranked".
  - Web app manifest: name, `display: standalone`, start URL and scope under the base path, theme colors from the tokens. The browser's bars follow the theme shown.
  - Icons generated at build time from the Lucide trophy (PNG sizes for Android and iOS, plus a maskable one), so the repo stays free of image files.
  - About and README: on iPhone and iPad, an installed app keeps its data (no 7-day wipe) but doesn't share it with Safari, so lists move over via export and import.
  - Comes after export and import (needed to move lists into the installed app) and before Data safety (which builds on the install state).
  - *Done when:* Chrome reports no installability errors, and the icons and theme colors are right.

- [x] **30e. Offline (service worker)** · Version `Y` (*Offline*)
  - Decided along the way: the worker's source is TypeScript in `modules/service-worker/`, compiled by the module with TypeScript, so there's still no new dependency. The cache name comes from `VERSION` and the built files but not the HTML, so deploys that change nothing offer no update. Nuxt's own build check is off, because it reloads the app at the next page change. In development, `sw.js` removes a worker left from a production build on the same address.
  - A service worker, written by `modules/pwa.ts`, precaches the app, so it starts offline, deep links included.
  - When a new version is deployed, a toast offers to reload. The app never reloads on its own.
  - *Done when:* the installed app starts offline on Android and iOS, and a new build shows the update toast.

- [x] **31a. Backup reminder** · Version `Y` (*Backup Reminder*)
  - Decided with the maintainer: the banner sits at the top of Home, a backup without the uploaded images counts too, and Settings shows when the last backup was.
  - The **backup reminder** banner on Home (changes since the last backup and ≥ 7 days old; one-click full backup; snoozes for 7 days).
  - Every saved change marks the data as changed since the last backup, and a downloaded backup clears that. Other tabs pick up both.
  - *Done when:* the banner shows exactly when DESIGN §5.6 says, a backup from it hides it, and dismissing it hides it for 7 days.

- [x] **31b. Storage in Settings** · Version `Y` (*Storage*)
  - Decided with the maintainer: Settings shows two numbers, one for the lists and one for the uploaded images, measured by the app instead of `navigator.storage.estimate()`. The first of the two dialogs offers a backup.
  - Storage usage in Settings and **delete all data** (double confirmation, also clears IndexedDB).
  - *Done when:* Settings shows how much the lists and images take, and deleting all data leaves no `simply-ranked:` key and no image behind.

- [x] **31c. Storage problems** · Version `Z`
  - Decided with the maintainer: while nothing can be saved, a notice shows on every page. The toast for a full storage stays until it's dismissed or saving works again, and links to Settings. Lists that can't be opened get a notice on Home: a damaged one can be brought back from a file with one button, which takes only that list, or be deleted. Damaged data isn't repaired automatically, since that could lose answers unnoticed.
  - Clear toasts on quota errors, verified end-to-end.
  - The readable messages DESIGN §5.4 promises, which no page shows yet: storage blocked by the browser, data saved by a newer version, lists that can't be read.
  - Image garbage collection wired to app idle (skipped while a list can't be read).
  - *Done when:* every DESIGN §5.6 mitigation is visible and works, and every §5.4 case shows a readable message.

- [x] **31d. Home button** · Version `Z`
  - Requested by the maintainer: a Home button in the header, next to About. The logo still links to Home too.
  - *Done when:* Home is one tap away on every page, and the header still fits on one line at 320 px in both languages.

## Phase 7: Polish & release

- [x] **32a. Keyboard and screen readers** · Version `Z`
  - From an audit against WCAG 2.2 AA of every page and dialog: axe, keyboard paths, focus order and rings, labels, contrast in both themes, reduced motion, announcements.
  - Decided with the maintainer: a page change moves the focus to the new page's heading, and a "Skip to content" link comes first on every page.
  - Buttons that disappear or turn off when pressed pass the focus on: *Remove duplicates*, *Use* and *Remove image*, *Undo* after the last one, the example lists, and *Delete* in a list's menu. Loading buttons keep it.
  - Preparing a picked image is announced, and dialogs without a description don't point to one.
  - *Done when:* there are no known AA issues with a keyboard or a screen reader.

- [x] **32b. Small screens and zoom** · Version `Z`
  - From the same audit, with layouts from 320 px up to wide desktop, 400 % zoom (320 × 256 px), larger text spacing and forced colors.
  - Decided with the maintainer: high contrast mode is supported too, though it goes beyond AA. It shows which option is selected and how far a progress bar is.
  - On short screens, the whole dialog scrolls, so its fields and buttons stay reachable. Menus stay on the screen and scroll too.
  - The edit button next to a long list title keeps its size.
  - *Done when:* there are no known AA issues, and every page and dialog works at 320 px and at 400 % zoom.

- [x] **33. Performance pass** · Version `Z`
  - Bundle analysis (initial JS < 200 KB gzipped), lazy-loading checks (Zod, import/export, history), the engine benchmark, and a Lighthouse run on the generated build.
  - Decided with the maintainer: `npm test` leaves the benchmark out, since the other tests slow it down. `npm run test:bench` runs it, also in CI.
  - *Done when:* the budgets from DESIGN §11 are met.

- [x] **34. README, CONTRIBUTING & docs polish** · Version `—`
  - The full **README** in the Simply Kanban vibe:
    - **badges at the top and bottom**, screenshot placeholders, and "Your data stays with you!"
    - sections: How it works, Features, Import & Export, Back up your lists, Languages, Development, Contributing, License (source-available, CC BY-NC-SA 4.0)
    - the call to action
  - The final **CONTRIBUTING** (setup, scripts, conventions, CHANGELOG / VERSION rules, adding a language, inbound = outbound licensing).
  - DESIGN and ALGORITHM brought up to date with reality.
  - *Done when:* a newcomer can clone, run, test and contribute using only the docs.

- [x] **35. Release 1.0.0** · Version **`1.0.0`**
  - A final verification of every DESIGN section, the version going `VERSION` → `1.0.0`, and `## 1.0.0 - Release` in the CHANGELOG (cookie line intact 🍪).
  - Decided with the maintainer: the example lists get images, by their web address. They come from Wikimedia Commons and are CC0 or public domain.
  - Switch the deploy on: `deploy.yml` triggers on `push: branches: [main]` again, and `ci.yml` drops its own push trigger (deploy runs CI itself).
  - **Maintainer:** set *Settings → Pages → Source: GitHub Actions* before that push. Upload screenshots to the README via GitHub attachments, commit, push, and check the live site.
  - *Done when:* v1.0.0 is live at <https://gragongit.github.io/Simply-Ranked/>.
