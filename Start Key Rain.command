#!/bin/bash
# Double-click: serves this folder on this Mac only and opens it in Chrome. Close this window to stop.
cd "$(dirname "$0")" || exit 1
[ -x "Key Rain Sound" ] && [ ! sound.swift -nt "Key Rain Sound" ] || swiftc -O sound.swift -o "Key Rain Sound"   # plays the piano on the chosen speaker
"./Key Rain Sound" & sound=$!
trap 'kill $sound 2>/dev/null' EXIT
trap 'exit' HUP INT TERM
(sleep 1; open -a "Google Chrome" "http://localhost:8777/") &
python3 -m http.server 8777 --bind 127.0.0.1
