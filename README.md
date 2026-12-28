# Simply Ranked
[![Simply Ranked](https://img.shields.io/badge/Visit_Now-Simply_Ranked-7c3aed?style=for-the-badge)](https://gragongit.github.io/Simply-Ranked/)

<!-- Screenshot: a duel -->

Rank everything you like. Shows, songs, animals, noodles. Whatever.

Simply Ranked shows you two things at a time and asks which one you prefer. After a few of these duels, your list has a clear order, without ties.

**Your data stays with you!** Everything is saved in your browser. There's no account, no server and no tracking.

## How it works

1. **Make a list.** Type or paste one item per line.
2. **Pick your favorites.** Each duel shows two items. Can't decide? Skip it, and the app finds another way.
3. **Get your ranking.** The app only asks what it can't work out on its own, so 10 items take at most 25 duels instead of 45.

Curious how it picks the duels? Read [how Simply Ranked works](docs/ALGORITHM.md).

<!-- Screenshot: a finished ranking -->

## Features

- **Undo and history.** Take back your last picks, or flip and delete any earlier answer.
- **No contradictions.** If an answer doesn't fit the others, the app asks you which one should go.
- **Refine.** Check a finished ranking by comparing close items directly.
- **Start over.** Rank a list again later and see which items moved up or down.
- **Descriptions and images.** Upload an image, paste one or link to it, and choose which part of it shows.
- **Keyboard shortcuts.** ← and → pick, Space skips, Ctrl+Z (⌘Z on a Mac) takes back, and ↑ shows the whole images.
- **Dark and light theme**, on phones and desktops.

## Import & Export

- **New lists** can start from a text or CSV file, or from pasted text. A line can hold more than a name: `Name | Description | Image link`.
- **Rankings** can be copied as text or Markdown, or downloaded as text, Markdown or CSV.
- **Whole lists** can be exported as a file, with their answers and images. *Import* on the home page reads it again, in any browser.

## Back up your lists

Your lists are only stored in your browser. Clearing its data deletes them. Safari and every browser on iPhone and iPad also delete the data of sites you haven't opened for 7 days.

So download a backup from time to time (*Settings → Download backup*). *Settings → Restore from backup* brings everything back. The app reminds you when your last backup is a week old and your lists have changed.

## Use it as an app

You can install Simply Ranked from your browser, on phones and desktops. It works offline too. On iPhone and iPad, tap *Share*, then *Add to Home Screen*.

On iPhone and iPad, the installed app keeps your lists even if you don't open it for a while. It doesn't share them with Safari, though. To move them over, download a backup in Safari and restore it in the app.

## Languages

Simply Ranked speaks **English** and **German**. It starts in your browser's language if it can, and you can switch in the settings. Yours is missing? [Adding a language](CONTRIBUTING.md#adding-a-language) takes one translated file.

## Development

You need [Node.js](https://nodejs.org/) 26.

```sh
git clone https://github.com/GragonGit/Simply-Ranked.git
cd Simply-Ranked
npm ci
npm run dev
```

Then open <http://localhost:3000>. The app is built with [Nuxt](https://nuxt.com/), and [CONTRIBUTING](CONTRIBUTING.md) explains the rest. [DESIGN](docs/DESIGN.md) describes what the app does and why.

## Contributing

Bug reports, ideas, translations and pull requests are welcome.

- [Report a bug or suggest something](https://github.com/GragonGit/Simply-Ranked/issues/new/choose)
- [How to contribute](CONTRIBUTING.md)
- [Report a security problem](SECURITY.md), please not in a public issue

## License

Simply Ranked is source-available and non-commercial. You can use, change and share it under the terms of [CC BY-NC-SA 4.0](LICENSE): name the source, don't make money with it, and share your changes under the same license.

---

Settle it once and for all. Start your first ranking now.

[![Simply Ranked](https://img.shields.io/badge/Visit_Now-Simply_Ranked-7c3aed?style=for-the-badge)](https://gragongit.github.io/Simply-Ranked/)
