#!/usr/bin/env bash
set -euo pipefail
dir=$(cd "$(dirname "$0")" && pwd)
cd "${LUMINOUS_PORTABLE_ROOT:-$dir/../../../../luminous-portable}"
exec 9>"$dir/.publish-lock"
flock 9
archive() {
  if [[ -f "$dir/design.html" ]]; then
    mkdir -p "$dir/archive"
    read -r digest _ < <(sha256sum "$dir/design.html")
    [[ -e "$dir/archive/$digest.html" ]] || ln "$dir/design.html" "$dir/archive/$digest.html"
  fi
}
archive
just portable --input "$dir/design.md" --theme "$dir/theme.json" --css "$dir/style.css" --history "$dir" --title 'Which subway stop gets you there first?' --force "$@"
archive
