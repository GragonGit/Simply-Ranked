# Changelog
Welcome to the Changelog. The versioning works as follows:
- `X` is for huge new features, like a tier list
- `Y` is for new features and bigger changes to existing ones
- `Z` is for bug fixes, small improvements and changes behind the scenes

Changes in the repository not influencing the actual application e.g. Issue Templates or Workflows do not require a version change.

## 1.3.0 - Adjust all images

- See all images of a list on one page and tap the spot that should be in the middle of each, for example a face. It's *Adjust images* in the "…" menu of a list
- Every change is saved right away, and *Undo* takes it back

## 1.2.2 - Undo for the image position

- Take back every move of an image's position with the new *Undo* button or Ctrl+Z (⌘Z on a Mac)

## 1.2.1 - Cleaner item dialog

- Editing an item is tidier: the image address and *Choose file* sit in one row, and the position can be adjusted right away
- A pasted image address is used at once, without a button to confirm it
- Drop an image anywhere on the dialog
- *Delete item* shows its text again on larger screens

## 1.2.0 - Image position

- Choose which part of an image shows, for example a face: edit the item, press *Adjust position* and tap the spot that should be in the middle
- Dragging and the arrow keys work too, and two previews show how the image looks in lists and duels

## 1.1.1 - Image data

- Every image now remembers which part of it shows. Nothing looks different yet, but soon you can choose that part yourself
- Your lists and backups are updated on their own

## 1.1.0 - Full images

- See the whole images in a duel with the new *Full images* button or the ↑ key, for example when only a face shows and you want the rest too
- On phones, *Undo* shows just its icon, so the buttons fit on one line

## 1.0.1 - Phone tweaks

- Images in duels are larger on phones
- The buttons for editing an item fit on one line on phones, and deleting it is a trash can now

## 1.0.0 - Release

Simply Ranked is live at <https://gragongit.github.io/Simply-Ranked/>. 🎉

- Turn any list into a clear ranking, with one simple duel at a time
- Everything from the versions below is in it, in English and German, on phones and desktops, and offline
- The example lists come with images

## 0.31.5 - Performance

- The app is a little smaller, so it loads faster
- On wide screens, Skip and Undo stay in place between duels when only some items have a description

## 0.31.4 - Small screens

- On short screens and at high zoom, dialogs scroll as a whole, so every field and button can be reached
- Menus stay on the screen and scroll when there's little room
- The edit button next to a long list title keeps its size
- High contrast mode shows which option is selected and how far a progress bar is

## 0.31.3 - Keyboard and screen readers

- Opening a page moves the keyboard focus to its heading, and screen readers read it out
- The first Tab on a page offers a link that skips to the content
- The keyboard focus no longer gets lost when a button disappears or is busy, e.g. after removing duplicates or deleting a list
- Screen readers hear when an image is being prepared

## 0.31.2 - Home button

- The header has a Home button, next to About

## 0.31.1 - Storage problems

- A notice on every page tells you when your changes can't be saved, and why
- Home tells you when a list can't be opened. A damaged one can be brought back from a backup without touching your other lists, or deleted
- When the storage is full, a message says so and stays until saving works again
- Deleting a list to make room saves the changes that were waiting
- Duplicating a list or saving an image tells you when there's no space left
- Leftover images nothing uses any more are cleaned up

## 0.31.0 - Storage

- Settings shows how much space your lists and uploaded images take
- Delete all data removes your lists, images and settings from the browser. It offers a backup and asks twice before it does

## 0.30.0 - Backup Reminder

- Home reminds you to download a backup when your lists changed and the last backup is a week old
- "Later" hides the reminder for a week
- Settings shows when your last backup was

## 0.29.0 - Offline

- Simply Ranked works offline and starts without internet, links to your lists included
- When a new version is out, a message offers to reload. The app never reloads on its own

## 0.28.0 - Install

- Simply Ranked can be installed as an app, on phones and desktops
- The app has its own icon: the trophy on purple
- The browser's bars take the colors of the theme you picked
- About explains how the app keeps your lists on iPhone and iPad

## 0.27.0 - Restore

- Settings can restore a backup
- Merge adds the backup's lists to yours, Replace everything swaps all of yours for them

## 0.26.0 - Import conflicts

- Files whose answers contradict each other can be imported now
- Before anything is saved, you pick which answer goes or answer the pairs again

## 0.25.0 - Import

- Import lists on the home page, from a list file or a backup
- A list you already have can be replaced or imported as a copy
- Uploaded images come back with their lists
- A file that can't be imported tells you why

## 0.24.0 - Ranking export

- Copy your ranking as text or Markdown, or download it as text, Markdown or CSV
- Find it in the new export menu on the list page, next to the more actions menu
- The list export moved there too
- A ranking in progress is marked provisional, and the items not yet placed follow it

## 0.23.0 - Export

- Export a list as a JSON file from its menu, on the home page or the list page
- Download a backup of all your lists in the settings
- Uploaded images go into the file, or you leave them out for a much smaller one
- Image links always stay in the file

## 0.22.0 - Image links

- Give items an image right in the item input: `Name | Description | https://…`
- For an image without a description, leave the middle empty: `Name | | https://…`
- The third column of a CSV file is the image link
- A line whose image link isn't a web address is pointed out before saving

## 0.21.1 - Quieter item rows

- An item's edit button shows once you open its row
- Every item row opens, also on new lists and for items not placed yet
- Items not placed yet show their duels so far

## 0.21.0 - Start over

- Start over clears a list's answers and keeps its items
- Once a list you started over is ranked again, each item shows how far it moved
- Clear comparison removes the old ranking

## 0.20.0 - Refine
- Refine a ranked list: it asks the nearby pairs you haven't compared yet, until the ranking strength reads 100%
- An answer that contradicts earlier ones opens the conflict dialog, and undo works as in normal duels
- Pairs you skip in Refine come back the next time you refine
- A fully checked list no longer asks you to add at least 2 items

## 0.19.0 - Confidence
- The ranking strength now counts the nearby pairs you compared directly
- A ranking with nothing left to check reads 100%, two items right after their duel too

## 0.18.0 - Ranking strength
- A ranked list shows its ranking strength: how well your answers back up the order

## 0.17.0 - Ask me again
- When a flip contradicts other answers, you can also answer the pairs involved again, right in the dialog
- Skip a pair you can't decide on. Normal duels ask it later if the ranking needs it

## 0.16.0 - Conflicts
- Flip an answer from the history
- When a flip contradicts other answers, you pick which one to drop, with the weakest one suggested

## 0.15.0 - History
- The history page lists every answer, newest first, with when it was given and where it came from
- Delete an answer from the history. You're told first whether the ranking changes

## 0.14.0 - Celebration
- Finishing a ranking celebrates with a burst of confetti
- With reduced motion turned on, a calm glow fades in and out instead

A very important feature.

## 0.13.0 - Rankings
- The list page shows the ranking, best first, with gold, silver and bronze for the top three
- Open an item in the ranking to see who it beat and lost to
- While you rank, the list shows the ranking so far and where the other items may still go

## 0.12.0 - Duels
- Rank a list in duels: pick the one you prefer, skip a duel or undo answers
- Keyboard shortcuts: ← and → to pick, Space to skip, Ctrl+Z to undo and Esc to leave
- Every answer is saved right away, and you go on where you left off
- A skipped duel comes back when the ranking can't go on without it
- Progress and the duels left are shown while you rank, and read out to screen readers
- Notifications now show up, e.g. when a dropped file can't be read

## 0.11.0 - Images
- Items can have an image: pick a file, drop it, paste it or use an image address
- Uploaded images are stored small, so they take little space
- Images fill their frame and are cropped around the center
- List cards show the image of the best placed item
- Replaced, removed and deleted images free their space right away
- The About page mentions that image addresses load from other websites

## 0.10.0 - Manage Items
- Edit an item's name and description from the list page
- Delete an item after a question that says what happens to the ranking
- A ranked list stays ranked when you delete an item
- Confirmation questions always show on top, also when asked from inside another dialog

## 0.9.0 - List Page
- Each list has its own page with its items, status and progress
- The main button fits the list: start ranking, continue or refine
- Edit a list's title and description
- Add items to a list, with an estimate of the extra duels
- Duplicate or delete a list from its page
- Opening a list that doesn't exist says so

## 0.8.0 - Create Lists
- Added a page to create a list with a title, a description and its items, one per line
- Items can have a description after a |, like "Margherita | Tomato and basil"
- Drop a .txt or .csv file to fill in the items
- While typing you see the item count, the expected number of duels and a warning for large lists
- Duplicate names are pointed out and can be removed with one click
- The browser is asked to keep your lists when you create your first one
- Selected text is easy to see in text fields, also in light mode

## 0.7.0 - Lists
- The start page shows your lists as cards with their status, item count and ranking progress
- With no lists yet, you can try one of three example lists
- Lists can be duplicated with or without their progress
- Deleting a list asks first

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
