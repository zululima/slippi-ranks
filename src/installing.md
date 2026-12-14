# Installing

Slippi ranks is a web page, so there is nothing to install. Open https://zululima.github.io/slippi-ranks/ or serve `src/site/` from any static web server.

## What it keeps

When you look up a connect code, the page saves it in your browser's localStorage under the key `slippi-ranks:connect-code`, so your next visit looks it up again. It keeps nothing else and sets no cookie. A link with `?code=abcd-123` in its address opens that player's rank without saving the code. **Forget it** on the page removes the code, and so does clearing the site's data in your browser.

## What it reads

Each visit reads from three places:

- `api.github.com`: the tag of Slippi Launcher's latest release
- `raw.githubusercontent.com`: two files of that release, one with the rank thresholds and one with the free ranked days
- `internal.slippi.gg`: the player data for the code you look up

When GitHub cannot be read, the page uses a copy of the rules from Slippi Launcher v2.15.2 and says so at the bottom.

## Hosting a copy

GitHub Pages serves the live page from the `gh-pages` branch, which holds `src/site/` at its root. After a change to `src/site/` is on `main`, this updates that branch:

```bash
git push origin "$(git subtree split --prefix src/site)":refs/heads/gh-pages
```

In a fork, set **Settings** > **Pages** > **Branch** to `gh-pages` and `/ (root)` once.
