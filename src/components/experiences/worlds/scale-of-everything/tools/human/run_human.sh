#!/bin/bash
# The human lane's asset pipeline (run on a machine with Blender 5.x; see README in scene/human).
#   tools/human/run_human.sh [build] [pose] [bake] [author]      (default: pose bake author)
# Work files go to $SOE_WORK (default ~/sow/tmp/soe-human); the web assets to $SOE_WORK/out/v1 and
# $SOE_WORK/human-layout.ts is written (copy both into the repo: public/assets/…/human/v1, engine/).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${SOE_WORK:-$HOME/sow/tmp/soe-human}"
B="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
export BLENDER_USER_RESOURCES="$WORK/blender-user"
OUT="$WORK/out/v1"
SAMPLES="${SAMPLES:-64}"
RES="${RES:-4096}"
mkdir -p "$OUT" "$WORK/blend" "$WORK/hand" "$WORK/bake"
quiet() { grep -v "^\[INFO\|^\[DEBUG\|DeprecationWarning\|use_nodes = True" || true; }
steps="${*:-pose bake author}"
cd "$HERE"
for s in $steps; do
  case $s in
    build) "$B" --background --python build_person.py -- 2>&1 | quiet ;;
    pose) "$B" --background "$WORK/blend/person_rest.blend" --python pose_person.py -- 2>&1 | quiet ;;
    bake)
      "$B" --background "$WORK/blend/person_posed.blend" --python bake_hand.py -- out="$WORK/hand" 2>&1 | quiet
      "$B" --background "$WORK/blend/person_posed.blend" --python bake_person.py -- out="$WORK/bake" res="$RES" samples="$SAMPLES" 2>&1 | quiet
      "$B" --background "$WORK/bake/person.blend" --python dome.py -- out="$WORK/bake" 2>&1 | quiet ;;
    author)
      "$B" --background --python author_hand.py -- in="$WORK/hand" out="$OUT" 2>&1 | quiet
      "$B" --background "$WORK/bake/person.blend" --python author_person.py -- out="$OUT" 2>&1 | quiet
      python3 gen_layout.py "$WORK/bake" "$WORK/hand" "$OUT" "$WORK/human-layout.ts" ;;
    *) echo "unknown step $s"; exit 2 ;;
  esac
done
echo ALLDONE
