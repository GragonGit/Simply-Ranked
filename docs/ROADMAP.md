# Roadmap

What's still ahead for Simply Ranked. Steps are ticked as they get done, and a finished feature is deleted from this file: the [changelog](../CHANGELOG.md) says what changed, and [DESIGN](DESIGN.md) says how it works and why.

## Next

### Image position and full images

Images are cropped around their center, which can cut off a face. People should be able to choose what shows, and to see the whole image during a duel.

- [x] **1. Full images in duels** (`Y`)
- [x] **2. Saved image position** (`Z`)
  - The position lives inside the image, `image: { …, position: { x, y } }`, so an item without an image has none and a new image starts centered. There is room for a zoom value later.
  - Schema v2. Lists, imports and backups from v1 are upgraded in the background, with the center as the saved position.
  - Every cropped image uses the position: lists, list cards, duels, the conflict dialog.
  - The text import gets no field for it, and the example lists stay centered.
  - *Done when:* v1 data and files open with every image centered, and a position survives saving, duplicating, export and import.
- [ ] **3. Adjust position** (`Y`)
  - *Adjust position* sits above *Remove image* in the edit dialog, and only while the image loads.
  - It opens the whole image in the same dialog. A tap or click moves a marker there, and dragging and the arrow keys work too.
  - A list preview (square) and a duel preview (4:3) follow live, and *Center* resets the position. Nothing is saved before *Save*.
  - *Done when:* a face near the top of a tall photo can be brought into view with a finger, a mouse and the keyboard.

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
