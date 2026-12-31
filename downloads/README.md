# Downloads

In git:

- `gsu-connect-motion-pack.zip` — docs/motion from GSU-Connect.
- `door-book-materials.zip` — docs/door-book from GSU-Connect.
- `design-against-the-app.pdf` — the comparison PDF from GSU-Connect.

Not in git:

- `gsu-connect-everything.zip` — about 197 MB (206,554,390 bytes). It holds the Door
  Book designs, the GSU Connect app captures, the six-panel sheets, the data files and
  the Design against the app PDF. It is over GitHub's 100 MB file limit, so `.gitignore`
  keeps it out. Build it with:

  ```sh
  python3 tools/build.py --gsu ../GSU-Connect --side ../gsu-connect-side-by-side --out . --zips
  ```
