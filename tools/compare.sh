#!/bin/bash
# tools/compare.sh games '{"setting":value}' '{...}' ... : the same games under different numbers, side by side
G=$1; shift; cd "$(dirname "$0")/.."; i=0; F=(); 
for s in "$@"; do i=$((i+1)); timeout 100 node tools/sim.mjs $G 1 "$s" ${LEANS:-} > /tmp/cmp$i.txt & F+=(/tmp/cmp$i.txt); if (( i % 4 == 0 )); then wait; fi; done; wait
i=0; for s in "$@"; do i=$((i+1)); echo "$i: $s  unfinished $(grep -c '^unfinished [0-9]* [0-9]*,' /tmp/cmp$i.txt)"; done
for k in "turns" "trips" "goals" "goal 1 at turn" "goal 2 at turn" "goal 3 at turn" "win score" "last score" "margin" "ender wins" "src:goals" "src:science" "src:sets" "src:photos" "src:readings" "sci cards" "tech cards" "money left" "crew" ${KEYS:-}; do printf "%-16s" "$k"; for f in "${F[@]}"; do printf "%9s" "$(grep "^$k " $f | awk '{print $NF}')"; done; echo; done
for f in "${F[@]}"; do tail -1 $f; done
