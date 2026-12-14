#!/bin/bash
# Draws banner.png for the README and social-preview.png for GitHub's link cards
# from card.html. CHROME names a Chrome or Chrome headless shell binary.
set -euo pipefail
cd "$(dirname "$0")"
chrome=${CHROME:-chrome-headless-shell}
draw() {
  "${chrome}" --headless --hide-scrollbars --window-size="$2" \
    --force-device-scale-factor="$3" --screenshot="${PWD}/$1" "file://${PWD}/card.html"
}
draw banner.png 1280,400 2
draw social-preview.png 1280,640 1
