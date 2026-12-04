# Simply Ranked
[![Simply Ranked](https://img.shields.io/badge/Visit_Now-Simply_Ranked-7c3aed?style=for-the-badge)](https://gragongit.github.io/Simply-Ranked/)

<!-- Screenshot: Home with a few lists. Upload it in a GitHub editor and put the <img> tag here. -->

Rank everything you like. Shows, Songs, Animals, Noodles. Whatever

Simply Ranked shows you two things at a time and asks which one you prefer. From your answers it works out the rest, until your list is in a clear order from first to last.

**Your data stays with you!** No account, no server, no tracking. Your lists live in your browser.

## How it works

- **One duel at a time.** You pick the one you like more. The app works out everything that follows from your answers and never asks what it already knows. A list of 10 takes at most 25 duels instead of 45.
- **Can't decide? Skip.** The app finds another way to place the item. A skipped pair only comes back when nothing else is left.
- **No ties, no contradictions.** If an answer goes against earlier ones, the app shows you the loop and you choose which answer to drop.
- **Rank again whenever you like.** *Refine* asks a few more duels to make a ranked list more certain. *Start over* asks everything again and shows how your items moved.

Curious about the details? [ALGORITHM.md](docs/ALGORITHM.md) explains how the duels are picked, how skips and contradictions work and how the app measures how sure a ranking is.

<!-- Screenshot: the duel screen. Upload it in a GitHub editor and put the <img> tag here. -->

## Features

- Lists of up to 500 items, each with an optional description and image (upload, paste, drag and drop or an image URL)
- Add items at any time, even to a ranked list
- Progress and an estimate of the duels left
- Undo, and a history where you can flip or delete any answer
- Ranking strength and how sure each place is
- Example lists to try it out
- Keyboard shortcuts on the duel screen: `←` `→` to pick, `Space` to skip, `Ctrl+Z` to undo, `Esc` to leave
- Dark and light theme
- Made for phones and desktops, works offline and can be installed as an app
- Usable with keyboard and screen readers, and calm with reduced motion

<!-- Screenshot: a ranked list. Upload it in a GitHub editor and put the <img> tag here. -->

## Use it as an app

Install Simply Ranked from your browser's menu. It then opens in its own window and works offline.

On iPhone and iPad, tap Share, then Add to Home Screen. Safari deletes the data of sites you don't open for 7 days, but the installed app keeps your lists. It doesn't share them with Safari though, so move your lists over with export and import.

## Import & Export

- **List files:** *Download list file* in a list's menu saves the list with its images and answers. *Import* on the home page brings it back, on any device.
- **Rankings:** *Export ranking* copies or downloads a ranking as text, Markdown or CSV. Unfinished lists work too and are marked as provisional.
- **Plain text:** When you create a list, paste one item per line (`Name | Description`) or drop a `.txt` or `.csv` file.

## Back up your lists

Your lists are only stored in your browser. Clearing its data deletes them, and Safari deletes the data of sites you don't open for 7 days.

- *Download full backup* in the settings saves all your lists and images in one file.
- *Restore from backup* adds them back. You can merge them with your lists or replace everything.
- The home page reminds you when your lists changed and your last backup is a week old.
- Installing the app keeps your lists safe from Safari's 7-day rule.

## Languages

Simply Ranked speaks English and German. It starts in your browser's language, and you can switch in the settings. Want to add your language? [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language) shows how.

## Development

You need [Node.js](https://nodejs.org/) 26 (see [`.nvmrc`](.nvmrc)).

```bash
git clone https://github.com/GragonGit/Simply-Ranked.git
cd Simply-Ranked
npm ci
npm run dev
```

Then open <http://localhost:3000>. [CONTRIBUTING.md](CONTRIBUTING.md) has the scripts, tests and conventions. [DESIGN.md](docs/DESIGN.md) describes how the app is built.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Found a security problem? Please report it privately as described in [SECURITY.md](SECURITY.md).

## License

Simply Ranked is source-available and non-commercial, under [CC BY-NC-SA 4.0](LICENSE). You may use, share and change it for non-commercial purposes, as long as you give credit and share your changes under the same license.

---

Can't decide what you like best? Let's find out.

[![Simply Ranked](https://img.shields.io/badge/Visit_Now-Simply_Ranked-7c3aed?style=for-the-badge)](https://gragongit.github.io/Simply-Ranked/)
