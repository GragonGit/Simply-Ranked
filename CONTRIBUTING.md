# Contributing to Simply Ranked

Thanks for helping out! Bug reports, ideas, translations and code are all welcome. Please be kind to each other, as the [Code of Conduct](CODE_OF_CONDUCT.md) asks.

- **Found a bug or have an idea?** [Open an issue](https://github.com/GragonGit/Simply-Ranked/issues/new/choose).
- **Found a security problem?** Please report it [privately](SECURITY.md).
- **Want to change something bigger?** Open an issue first, so we can agree on it before you put work into it.

## Setup

You need [Node.js](https://nodejs.org/) 26, as in [`.nvmrc`](.nvmrc), and Git.

```sh
git clone https://github.com/GragonGit/Simply-Ranked.git
cd Simply-Ranked
npm ci
npm run dev
```

The app runs at <http://localhost:3000>. The first start downloads the font, so it needs an internet connection. <http://localhost:3000/dev/ui> shows every component of the design system, only in development.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and reloads it when you change something |
| `npm run lint` | Checks the code style. `npm run lint:fix` fixes what it can |
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the tests |
| `npm run test:coverage` | Runs the tests and measures how much of the engine they cover |
| `npm run test:bench` | Checks the engine's speed. Run it with nothing else running |
| `npm run check:version` | Checks that `VERSION` and `CHANGELOG.md` match |
| `npm run build` | Builds the site into `.output/public` |
| `npm run preview` | Serves the built site, with the service worker and offline use |

On Windows, if every test file fails to load, check the folder your terminal is in: the drive letter has to be uppercase (`C:\…`, not `c:\…`).

## Finding your way around

| Folder | What's in it |
|---|---|
| `app/` | The app: pages, components, stores, saving and loading |
| `engine/` | The ranking engine, plain TypeScript |
| `layers/ui/` | The design system: design tokens and the `Ui…` components |
| `i18n/locales/` | All texts, one file per language |
| `modules/` | Build steps for the favicon, the app icons and the service worker |
| `tests/` | `engine/`, `unit/`, `nuxt/` (components and pages) and `benchmark/` |

- [DESIGN](docs/DESIGN.md) says what the app does and why. If it disagrees with the code, one of them is wrong.
- [ALGORITHM](docs/ALGORITHM.md) explains the ranking step by step. Read it before you change `engine/`.
- [ROADMAP](docs/ROADMAP.md) lists what's planned next and ideas for later.

## Conventions

- **Code:** names and structure should explain it. Write a comment only for a reason the code can't show.
- **Engine:** it imports nothing from outside `engine/` and uses no browser or framework code.
- **Styles:** colors, spacing and sizes come from the design tokens in `layers/ui/app/assets/sass/`. Hover styles use the `hover` mixin.
- **Texts:** every visible text goes into `en.json` and `de.json`. Keep it short and natural, without dashes or semicolons. German uses *du*. If you don't speak one of the languages, say so in the pull request.
- **Interface:** start with phones. Check your change from 320 px wide, in both themes and with the keyboard alone.
- **Dependencies:** the app has few on purpose. Give a reason for a new one in the pull request.
- **Files:** the repository holds code and text only, no images.

## Pull requests

1. Fork the repository and create a branch.
2. Make your change, small enough to review in one go. Add or update tests.
3. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:version`. If you changed `engine/`, run `npm run test:bench` too.
4. Update [DESIGN](docs/DESIGN.md) if the app now behaves differently.
5. Open the pull request. Add screenshots if something looks different.

### Version and changelog

If your change affects the app, raise the number in [`VERSION`](VERSION) and add an entry with the same number at the top of [`CHANGELOG.md`](CHANGELOG.md). It's the only place the version is stored. Not sure which number fits? Make a draft PR and the maintainer will tell you.

The number is `X.Y.Z`:

- `X` for huge new features, like a tier list
- `Y` for new features and bigger changes to existing ones
- `Z` for bug fixes, small improvements and changes behind the scenes

```md
## 1.2.3 - Short title

- What's different, in words for people who use the app
```

Changes to the docs, tests or workflows don't need a new version. The cookie stays at the end of the changelog. 🍪

## Adding a language

French is the example here.

1. Copy `i18n/locales/en.json` to `fr.json` and translate the texts. Keep the keys and everything in `{curly braces}`. A `|` separates singular and plural, as in `1 item | {count} items`.
2. Add the language to `locales` in [`nuxt.config.ts`](nuxt.config.ts):

   ```ts
   { code: 'fr', language: 'fr', name: 'Français', file: 'fr.json' },
   ```

3. Run `npm test`. It tells you if a text is missing or a placeholder got lost.
4. Start the app, pick the language in the settings and look through the pages, also at 320 px wide.
5. Add the language to the [README](README.md#languages).

Some languages need a bit more, so please open an issue first:

- **Other scripts**, such as Cyrillic or Greek, need another part of the font. It's set under `fonts` in [`layers/ui/nuxt.config.ts`](layers/ui/nuxt.config.ts).
- **More than one plural form**, as in Polish, needs its own plural rule.
- **Right-to-left languages** aren't supported yet.

## License

Simply Ranked is licensed under [CC BY-NC-SA 4.0](LICENSE). By contributing, you agree that your contribution is licensed under the same terms, and you confirm that you have the right to share it.
