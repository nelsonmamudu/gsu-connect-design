# GSU Connect design review

A static site that shows The Door Book design beside the real GSU Connect app, screen by
screen. It holds all 22 chapters and 667 screens. The old site
`gsu-connect-side-by-side.vercel.app` keeps the six other apps and is not changed by this
repo.

No framework and no build step on the host. Open `index.html` through any static file
server, or deploy this folder as it is.

## Layout

```
index.html              page shell (hash router)
app.css                 all styles; dark first, light switch
app.js                  renders overview, status groups, chapters, screens, search, downloads, links
data/
  status.json           per-row status (the one editable file for status)
  screens.json          667 Door Book screens: p, id, name, chapter, chapterTitle, state, desc, notes, motion, assets
  chapters.json         22 chapters with motion tier, signature and rules
  motion.json           motion patterns, tokens, transitions and springs from docs/motion
  downloads.json        download list and file sizes
  links.json            links, checked for HTTP 200
i/design/<p>-<variant>.webp    The Door Book design (375/320, light/dark)
i/app/<p>-<variant>.webp       GSU Connect app capture (375/320, light/dark)
i/app/<p>-sheet.webp           six-panel sheet where it exists
downloads/              motion pack zip, Door Book materials zip, Design against the app PDF
tools/build.py          rebuilds data, images, zips and link checks from the source repos
```

Run locally: `python3 -m http.server 8000` in this folder, then open
<http://localhost:8000/>.

## Status file

`data/status.json` holds one row for every screen under `rows`, keyed by Door Book row
number `p`:

```json
"68": { "id": "perm-denied-set", "chapter": "03", "status": "waiting", "note": "Parked..." }
```

`status` is one of `approved`, `waiting` or `not_done`. Every count on the site is
computed from this file, so editing a row and reloading the page changes the counts and
the chapter and status pages. Edit `note` to correct the wording.

The statuses were derived from evidence, not guessed:

- `approved`: rows 1 to 73, except row 68, when a fresh app capture and six-panel sheet
  exist in `comparison/design-vs-app/` of GSU-Connect.
- `waiting`: row 68 (parked); chapter 04 rows after 73 with a fresh capture and sheet;
  chapters 14 to 20 (built by code chats and on main) with a fresh capture and sheet; the
  chapter 02 tail rows 532, 535 and 536 with a fresh capture and sheet.
- `not_done`: chapters 05 to 13, 21 and 22, and any row without a fresh app capture.
  Rows without a fresh capture say "no app capture yet".

The chapter READMEs in `comparison/design-vs-app/` are the evidence for what is built,
parked or departed. Row 68 is parked by the owner's instruction.

## How the data and images are built

`tools/build.py` reads two local checkouts of the source repos:

- `--gsu`: `nelsonmamudu/GSU-Connect` main (or another branch)
- `--side`: `nelsonmamudu/gsu-connect-side-by-side` main
- `--out`: this repo root

Rebuild everything except the big zip:

```sh
python3 tools/build.py --gsu ../GSU-Connect --side ../gsu-connect-side-by-side --out . --assets --zips --links
```

What it does:

- `data/screens.json`: copies the required fields of `docs/door-book/door-book.json`
  (`p`, `id`, `name`, `chapter`, `chapterTitle`, `state`, `desc`, `notes`), adds the
  per-screen motion from `docs/motion/screen-motion.json`, the chapter rules, and the
  asset paths. Motion text and pattern text are copied, not rewritten.
- `data/status.json`: applies the status rules above and writes the editable file.
- `data/chapters.json`, `data/motion.json`: chapter tiers, signatures and rules; the 45
  patterns, durations, easings, springs, page transitions, gestures and haptics.
- `i/design/`: copies the already processed Door Book WebP images from the side-by-side
  repo (the `D` column): 375/320, light/dark. All 667 screens exist.
- `i/app/`: copies the already processed GSU Connect WebP images from the side-by-side
  repo (the `G` column) where they exist, and fills missing variants and rows from
  `comparison/design-vs-app/*/app/` in GSU-Connect, converted to WebP with Pillow.
  The six-panel sheets come from the same folders. Rows with no fresh capture have no
  app image and say "no app capture yet".
- `downloads/gsu-connect-motion-pack.zip`: `docs/motion/` from GSU-Connect.
- `downloads/door-book-materials.zip`: `docs/door-book/` from GSU-Connect.
- `downloads/design-against-the-app.pdf`: `comparison/design-vs-app/design-vs-app.pdf`.
- `downloads/gsu-connect-everything.zip`: one zip with the designs, app captures, sheets,
  data files and the PDF. It is about 197 MB, over GitHub's 100 MB file limit, so it is
  kept out of git by `.gitignore`. The size is recorded in `data/downloads.json`.

`--links` checks each URL with curl and writes the HTTP status into `data/links.json`.
Only HTTP 200 links are listed on the Links page.

When the source repos change, pull them and run the command again, then commit the
changed files in this repo.

## Notes

- The site does not hotlink another repo at runtime. Every image and file it shows is in
  this repo.
- The Drive copy of "Design against the app" is not linked: no public Drive URL is
  recorded in the source repos. Add it to `data/links.json` when it is known.
- The old side-by-side site is linked from the Links page and stays unchanged.
