#!/bin/sh
# Publish the exhibition: build it and put the built files on the gh-pages branch, which GitHub Pages serves
# (Settings → Pages → Deploy from a branch → gh-pages, / root). Run from main after merging:
#
#     npm run publish
set -e
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first."; exit 1; }
rev=$(git rev-parse --short HEAD); branch=$(git rev-parse --abbrev-ref HEAD)
npm run build
tmp=$(mktemp -d)
trap 'git worktree remove --force "$tmp" 2>/dev/null; rm -rf "$tmp"' EXIT
git fetch -q origin gh-pages
git worktree add -q --detach "$tmp" origin/gh-pages
find "$tmp" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$tmp"/
touch "$tmp/.nojekyll"
cd "$tmp"
git add -A
if git diff --cached --quiet; then echo "gh-pages already matches $branch $rev."; exit 0; fi
git commit -q -m "Site build from $branch $rev"
git push -q origin HEAD:gh-pages
echo "Published $branch $rev to gh-pages."
