#!/usr/bin/env bash
# Puts public/news.json on the "feed" branch as a single commit, so updates never pile up in the history.
set -euo pipefail
blob=$(git hash-object -w public/news.json)
tree=$(printf '100644 blob %s\tnews.json\n' "$blob" | git mktree)
commit=$(git commit-tree "$tree" -m "Update news")
git push --quiet --force "${1:-origin}" "$commit:refs/heads/feed"
echo "Published news.json"
