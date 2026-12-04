# Contributing to Simply Ranked

Thanks for wanting to help! Issues and pull requests are welcome. This is a small hobby project, so an answer can take a few days.

- **Bugs and ideas:** open an issue with one of the templates.
- **Bigger changes:** open an issue first, so we can agree on the approach before you put in the work.
- **Security problems:** report them privately as described in [SECURITY.md](SECURITY.md).

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Setup

You need [Node.js](https://nodejs.org/) 26 (see [`.nvmrc`](.nvmrc)) and npm.

```bash
git clone https://github.com/GragonGit/Simply-Ranked.git
cd Simply-Ranked
npm ci
npm run dev
```

The app runs at <http://localhost:3000>. In development, <http://localhost:3000/dev/ui> shows every `Ui*` component, with a switch for the theme.

The live site lives under `/Simply-Ranked/`. To build it the same way, set the base path:

```bash
NUXT_APP_BASE_URL=/Simply-Ranked/ npm run build
```

Git Bash on Windows turns `/Simply-Ranked/` into a Windows path. Put `MSYS_NO_PATHCONV=1` in front of the command there.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Starts the development server with hot reload |
| `npm run build` | Builds the static site into `.output/public` |
| `npm run preview` | Serves the built site |
| `npm run lint` | Checks code and formatting with ESLint. `npm run lint:fix` fixes what it can |
| `npm run typecheck` | Checks the types with `vue-tsc` |
| `npm test` | Runs every test |
| `npm run test:coverage` | Runs every test except the benchmark, with the engine's coverage bar (95 %) |
| `npm run test:bench` | Checks that the engine handles an answer at 500 items in under 16 ms |
| `npm run check:version` | Checks that `VERSION` matches the newest heading in `CHANGELOG.md` |

CI runs lint, typecheck, `test:coverage`, `test:bench`, `check:version` and the build on every pull request.

## Where things are

| Folder | What's inside |
|---|---|
| `app/` | The Nuxt app: pages, components, stores, persistence, composables |
| `engine/` | The ranking engine, explained in [ALGORITHM.md](docs/ALGORITHM.md) |
| `layers/ui/` | The component library (`Ui*`) and the design tokens |
| `i18n/locales/` | All texts, one file per language |
| `modules/` | Build-time modules for the favicon and the installable app |
| `tests/` | `engine/`, `benchmark/`, `unit/` (plain Node) and `nuxt/` (inside the app) |
| `docs/` | [DESIGN.md](docs/DESIGN.md) (how the app works and why), [ALGORITHM.md](docs/ALGORITHM.md) |

## Conventions

- **Engine:** `engine/` is pure TypeScript and imports only from `engine/`. A test checks this.
- **Texts:** every text in the UI goes through i18n, and `en.json` and `de.json` change together. Keep texts short and natural, without dashes (–) or semicolons. German uses "du".
- **Styles:** Sass, no Tailwind. Colors, spacing, radii, shadows and motion come from the tokens in [`_tokens.sass`](layers/ui/app/assets/sass/_tokens.sass). A test checks the contrast of every color pair in both themes.
- **Components:** reuse the `Ui*` components from `layers/ui`. Vue files go `<template>`, `<script>`, `<style>`.
- **Storage:** localStorage keys start with `simply-ranked:`, because other sites share the `gragongit.github.io` origin.
- **Dependencies:** prefer what the browser already offers. A new runtime dependency needs a reason in the pull request. VueUse stays on v14 to match Reka UI.
- **Accessibility:** everything works with the keyboard and a screen reader, and respects reduced motion. See [DESIGN.md §11](docs/DESIGN.md#11-quality-bar).
- **Comments** explain why, not what.
- **Tests** come with every change in behavior.
- **No image files:** the repository holds code and text only. The icons are rendered from the Lucide trophy at build time.

## CHANGELOG and VERSION

- `VERSION` holds only the version number and always equals the newest heading in `CHANGELOG.md`. `package.json` has no version.
- Versions are `X.Y.Z`:
  - `X`: new major features
  - `Y`: changes to existing features and small new features
  - `Z`: bug fixes and minor changes
- Changes that only touch the repository (docs, templates, workflows) keep the version.
- A new entry goes on top: `## X.Y.Z - Title`, then short bullets about what changed for users. The maintainer adds the paragraph below them.
- The file always ends with the cookie line. Keep it there.

Not sure which version fits? Leave both files alone and the maintainer will take care of it.

## Adding a language

1. Copy `i18n/locales/en.json` to a file named after the language code, e.g. `fr.json`, and translate every message. Keep the `{placeholders}` and the plural forms split by `|`. The example lists are in there too.
2. Add the language to `locales` in [`nuxt.config.ts`](nuxt.config.ts). The name is shown in the language picker, in its own language:

   ```ts
   { code: 'fr', language: 'fr', name: 'Français', file: 'fr.json' },
   ```

3. Run `npm test`. It checks that the new file has every message and placeholder of `en.json`.
4. Switch to the language in the settings and look through the app, especially on a narrow screen, where long words can break the layout.

The app picks the new language for everyone whose browser asks for it.

## Pull requests

- Keep a pull request to one topic.
- Before you push, run `npm run lint`, `npm run typecheck` and `npm test`.
- Add screenshots for visible changes, in both themes if colors change.
- The pull request template has a short checklist.

## License

Simply Ranked is licensed under [CC BY-NC-SA 4.0](LICENSE). By contributing, you agree that your contribution is licensed under the same terms.
