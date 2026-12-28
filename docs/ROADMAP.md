# Roadmap

What's still ahead for Simply Ranked. Finished work is deleted from this file: the [changelog](../CHANGELOG.md) says what changed, and [DESIGN](DESIGN.md) says how it works and why.

## Next

### Image position and full images

Images are cropped around their center, which can cut off a face. People should be able to choose what shows, and to see the whole image during a duel.

**1. Full images in duels** (`Y`)

- One switch for both cards, *Full images* / *Ganze Bilder*, next to *Skip* and *Undo*. It stays pressed while it's on, until it's switched off or the page is left.
- On phones, *Undo* and *Full images* show only their icons, so the three buttons fit on one line.
- The shortcut is `↑`. A letter would break WCAG 2.1.4, which wants single letter shortcuts to be optional.
- The frame keeps its size (`object-fit: contain`), with its plain background around the image.
- It shows in every duel of a list that has an image, and only on the duel page. Monograms stay as they are.
- *Done when:* the button and `↑` switch both images, and the cards keep their size.

**2. Saved image position** (`Z`)

- The position lives inside the image, `image: { …, position: { x, y } }`, so an item without an image has none and a new image starts centered. There is room for a zoom value later.
- Schema v2. Lists, imports and backups from v1 are upgraded in the background, with the center as the saved position.
- Every cropped image uses the position: lists, list cards, duels, the conflict dialog.
- The text import gets no field for it, and the example lists stay centered.
- *Done when:* v1 data and files open with every image centered, and a position survives saving, duplicating, export and import.

**3. Adjust position** (`Y`)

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
