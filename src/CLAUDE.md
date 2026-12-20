# slippi-ranks

A static page in `site/`. GitHub Pages serves it from the `gh-pages` branch, which holds `src/site/` at its root.

- Run it from the repository root with `python3 -m http.server -d src/site 8000`.
- Check each change with a viewport screenshot of http://localhost:8000 at 1440x730, with a connect code saved, without one and with `?code=hbox-305` in the address: the page fits one screen at that size.
- Deploy after the change is pushed to `main`, from the repository root: `git push origin "$(git subtree split --prefix src/site)":refs/heads/gh-pages`.
- `site/app.js` parses two Slippi Launcher files at its latest release. When Slippi moves or reshapes them, the page falls back to `BUILT_IN`: update the paths, the parsers and that copy together.
- `installing.md` tells people what the page keeps and reads and how to host a copy. It repeats `STORAGE_KEY`, the hosts `app.js` fetches and the release in `BUILT_IN`: change it with them.
- `assets/draw.sh` draws `banner.png` and `social-preview.png` from `assets/card.html` in a headless Chrome of its own, so ask the user before running it. Its default, `chrome-headless-shell`, is not installed: download the Stable build from https://googlechromelabs.github.io/chrome-for-testing/ to a scratch folder, set `CHROME` to that binary, never to the installed Chrome, and delete the folder afterwards. Upload a new social preview in the repository's settings after redrawing it.
