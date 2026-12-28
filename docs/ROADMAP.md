# Roadmap

What's still ahead for Simply Ranked. Steps are ticked as they get done, and a finished feature is deleted from this file: the [changelog](../CHANGELOG.md) says what changed, and [DESIGN](DESIGN.md) says how it works and why.

## Next

### Cleaner item dialog

The dialog for editing an item felt crowded, and its image buttons looked more important than they are.

- [x] **1. New layout** (`Z`)
- [ ] **2. Undo for the image position** (`Z`)
  - Every move since the dialog opened or the image changed can be taken back. A tap, a drag or a run of arrow key presses is one step, and so is *Center*.
  - It covers only the position, not the text fields or *Remove image*, and starts fresh after saving.
  - *Undo* comes first in the row with *Center* and *Remove image*, and is grayed out while there's nothing to take back. On phones, *Undo* and *Center* show only their icons.
  - `Ctrl+Z` works while the circle has the focus. In text fields it keeps undoing the typing.
  - *Done when:* an accidental move on a phone can be taken back with one tap.

## Ideas

In no particular order, and without a promise:

- A tier list view (S/A/B…)
- Changing the final ranking by drag and drop
- Sharing a list via a link, compressed into the address and without images
- Exporting a ranking as an image
- Zooming into an image. Uploads are stored at 512 px, so it would need larger ones.
- A sign on each item for how many of its nearby items it was compared with: three dots for all, at least half or fewer, and in words in an opened item ("Compared with 4 of 6 nearby items")
- A preview image for shared links to the app, from a real screenshot
- End-to-end tests with Playwright
- More languages, which [CONTRIBUTING](../CONTRIBUTING.md) explains how to add
