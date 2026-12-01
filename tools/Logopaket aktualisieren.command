#!/bin/bash
# Doppelklick im Finder: erzeugt Manifest, ZIP und Master-SVGs neu.
cd "$(dirname "$0")/.." || exit 1
python3 tools/logopaket.py
echo
read -n 1 -s -r -p "Fertig. Taste drücken zum Schließen."
