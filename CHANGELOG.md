# Changelog
Welcome to the Changelog. The versioning works as follows:
- `X` is for new major features
- `Y` is for changes to existing features and new small features
- `Z` is for bug fixes and minor changes

Changes in the repository not influencing the actual application e.g. Issue Templates or Workflows do not require a version change.

## 1.0.0 - Release
- Simply Ranked is live at <https://gragongit.github.io/Simply-Ranked/>.

## 0.18.2 - Performance
- The app downloads less code at the start, so it opens a bit faster.

## 0.18.1 - Accessibility
- On phones, ranking rows show the movement and confidence below the name, so long names fit.
- A "Skip to content" link comes first when you use the keyboard.
- Screen readers announce the new page after every navigation.
- After deleting something, focus goes on from the page heading instead of jumping to the top.
- A short message confirms when you delete a list, item or answer, or duplicate a list.
- Menu buttons on Home name their list, and menus no longer hide the page from screen readers.

## 0.18.0 - Data Safety
- Home reminds you to download a backup once your lists changed and the last backup is a week old. You can snooze it for a week.
- Settings shows how much space your lists and images take up.
- Delete all data in Settings, after asking twice.
- If the storage is full or blocked, a message says so and offers to download a backup.

## 0.17.0 - Install & Offline
- Install Simply Ranked as an app on phones and desktops, with its own trophy icon.
- The app starts and works offline, links to lists included.
- When a new version is out, a message offers to reload. The app never reloads on its own.
- The browser bar matches the theme you picked.
- About explains how to install the app and how to move your lists into it on iPhone and iPad.

## 0.16.0 - Import
- Import list files and backups from Home. If a list is already here, replace it or import a copy.
- Contradicting answers in a file are sorted out before anything is saved.
- Restore a backup in Settings, merged with your lists or replacing all of them.
- Files that are damaged or come from a newer version are refused with a clear message.

## 0.15.0 - Export
- Download a list as a file from its menu, or all lists at once as a backup in Settings. Images are included.
- Settings shows when you last made a backup.
- Export a ranking as text, Markdown or CSV, or copy it to the clipboard. Unfinished rankings are marked as provisional.

## 0.14.0 - Rerank
- Refine a ranked list with a few extra duels until the ranking is at least 95% strong.
- See the ranking strength and how sure each place is.
- Start over a list from its menu. Once it's ranked again, arrows show how each item moved.

## 0.13.0 - Conflicts & History
- See every answer of a list on the new history page, reachable from the list's menu.
- Flip or delete an answer there.
- When answers contradict each other, pick which one goes or answer the pairs again.

## 0.12.0 - Rankings
- Ranked lists show a numbered ranking with the top 3 on a podium.
- Tap an item to see who it beat and lost to, and to edit or delete it.
- Lists in progress show the ranking so far and where the remaining items could still go.
- Finishing a ranking ends with a burst of confetti, or a calm fade if you prefer less motion.

## 0.11.0 - Duels
- Rank a list on the new duel screen by picking the item you prefer, one pair at a time.
- Skip a pair you can't decide on, undo your last picks or stop and continue later.
- Use ← and → to pick, Space to skip, Ctrl+Z to undo and Esc to leave.
- See how many duels are about left while you rank.

## 0.10.0 - Images
- Items can have an image: uploaded, dropped, pasted or linked
- Uploads are made small (at most 512 pixels) and stay in this browser
- Images show uncropped over a blurred copy of themselves, and initials stand in when there is none
- Each list card shows the image of its top item

## 0.9.0 - Manage Items
- Each list has its own page with its status, progress and the next step
- Items can be added, renamed, described and deleted. Deleting an item keeps a ranked list ranked
- Lists can be edited, duplicated and deleted from their page

## 0.8.0 - Create Lists
- New lists can be created with a title, a description and one item per line, each with an optional description after a bar
- A dropped .txt or .csv file fills in the items
- The page counts the items, estimates the duels, warns about large lists and finds duplicate names
- The browser is asked to keep your data when you create your first list

## 0.7.0 - Lists
- The start page now shows your lists, most recently changed first, with their status and progress
- Lists can be duplicated, with or without their progress, and deleted
- Three example lists to try when you have none yet

## 0.6.1 - Phone Layout
- The header fits on one line on phones, with large icons for About and Settings
- Choices like language and theme stay on one row and fill the width on phones
- Content keeps clear of notches and rounded screen corners
- Hover effects no longer stick after a tap on touch screens
- Tapping no longer shows the browser's blue highlight box

## 0.6.0 - About
- Added an About page that explains how Simply Ranked works and how to keep your lists safe

## 0.5.0 - Settings
- Added a settings page where you can pick the language and the theme
- The theme can be dark, light or follow your system
- Your choices are saved in this browser

## 0.4.0 - App Shell
- Added a header with links to About and Settings
- Added a footer with the version, the GitHub repository and the legal notice
- Added placeholder pages for upcoming features and a page for unknown addresses
- Added a favicon

## 0.3.0 - Languages
- Added German
- The app uses your browser's language if it's available, otherwise English

## 0.2.0 - Design Foundation
- Added a dark theme (default) and a light theme
- Switched to the Plus Jakarta Sans font, served by this site itself
- Restyled the start page with the new look

This is sort of a placeholder design. Something functional and good looking until everything is set up. A proper redesign is planned once features have been established.

## 0.1.0 - Project Setup
- Set up Nuxt 4 as a client-side app that builds into a static site for GitHub Pages
- Added a placeholder start page showing the current version

The very first brick. There is nothing to rank yet, but the foundation is laid.

---

**You reached the bottom of the changelog. Go get yourself a cookie! 🍪**
