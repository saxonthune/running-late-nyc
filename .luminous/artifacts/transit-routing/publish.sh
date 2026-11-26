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
stage=$(mktemp -d "$dir/.stage.XXXXXXXX")
trap 'rm -r "$stage"' EXIT
just portable --output "$stage/design.html" --input "$dir/design.md" --theme "$dir/theme.json" --css "$dir/style.css" --history "$dir" --title 'Which subway stop gets you there first?' --force "$@"
# The bundled canvas footer comes from Portable. Phrase its controls as sentences.
python3 - "$stage/design.html" "$dir/design.html" <<'PYTHON'
from pathlib import Path
import sys

staged, latest = map(Path, sys.argv[1:])
html = staged.read_text()
start = html.index("<footer>Drag nodes")
end = html.index("</footer>", start)
footer = html[start:end].replace(" · ", ". ")
staged.write_text(html[:start] + footer + html[end:])
staged.replace(latest)
PYTHON
archive
