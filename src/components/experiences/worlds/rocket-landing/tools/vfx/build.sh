#!/bin/sh
# Rebuild the deck-fire and smoke flipbooks from scratch (M1 mini, a few hours of CPU).
#   sh src/components/experiences/worlds/rocket-landing/tools/vfx/build.sh [step ...]
# Steps (default all): deck-sim puff-sim deck-render puff-render pack encode
# Blender 4.5 LTS (GPL; used as an offline application, nothing of it ships). Simulations and
# renders run at nice 15 on 4 threads; caches stay outside the repository in $SCRATCH.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../../../../../.." && pwd)
BLENDER=${BLENDER:-$HOME/Applications/Blender.app/Contents/MacOS/Blender}
SCRATCH=${SCRATCH:-$HOME/code/sow-machines/scratch/rocket-vfx}
OUT=$ROOT/public/assets/rocket-landing/vfx
B="nice -n 15 $BLENDER --background --factory-startup --threads 4"
STEPS=${*:-deck-sim puff-sim deck-render puff-render pack encode}

# Deck fire: a 0.9 m jet at 90 m/s from 4 m onto the plate; 30 fps; frames 26-89 loop, 90-97 fade.
DECK_SIM="--res 160 --noise 2 --end 97 --half 11 --height 6 --nozzle 4 --speed 90 --beta 0.06 --fuel 2.0 --burn 2.2 --vort 0.4 --flamevort 2.0 --turb 0 --smoke 0.3 --flamesmoke 1.0"
DECK_FRAMES=26:98:1
# Side: 20 m wide, 7 degrees above the deck, bottom 1.4 m below the impact point; top: 20 m.
SIDE="--view side --width 20 --elev 7 --below 1.4 --size 512x128 --colz 1.6 --zmax 6"
TOP="--view top --width 20 --size 256x256 --colz 1.6 --zmax 6"
# Puff: a burst thrown out and up, 24 fps, every second frame from 4: 64 frames over 5.3 s.
PUFF_SIM="--res 96 --noise 2 --end 132"
PUFF_FRAMES=4:132:2
PUFF_VIEW="--view puff --width 10 --center 0,0,5 --size 256x256"

for step in $STEPS; do
  case $step in
    deck-sim) $B --python "$HERE/sim_deck_fire.py" -- --out "$SCRATCH/deck" $DECK_SIM ;;
    puff-sim) $B --python "$HERE/sim_puff.py" -- --out "$SCRATCH/puff" $PUFF_SIM ;;
    deck-render)
      for p in A B; do
        $B "$SCRATCH/deck/deck_fire.blend" --python "$HERE/render_flipbook.py" -- $SIDE --pass $p --frames $DECK_FRAMES --samples 40 --out "$SCRATCH/deck/side" --prefix side_
        $B "$SCRATCH/deck/deck_fire.blend" --python "$HERE/render_flipbook.py" -- $TOP --pass $p --frames $DECK_FRAMES --samples 40 --out "$SCRATCH/deck/top" --prefix top_
      done
      $B "$SCRATCH/deck/deck_fire.blend" --python "$HERE/render_flipbook.py" -- $SIDE --pass E --frames $DECK_FRAMES --samples 24 --out "$SCRATCH/deck/side" --prefix side_
      $B "$SCRATCH/deck/deck_fire.blend" --python "$HERE/render_flipbook.py" -- $TOP --pass E --frames $DECK_FRAMES --samples 24 --out "$SCRATCH/deck/top" --prefix top_
      ;;
    puff-render)
      for p in A B; do
        $B "$SCRATCH/puff/puff.blend" --python "$HERE/render_flipbook.py" -- $PUFF_VIEW --pass $p --frames $PUFF_FRAMES --samples 40 --out "$SCRATCH/puff/frames"
      done
      ;;
    pack)
      mkdir -p "$SCRATCH/packed"
      # Where each book sits in the world (from the render settings above); reach = radius the
      # simulated sheet of flame reaches on the deck (inspect_vdb.py: flame > 0.1 within 1.5 m, p90).
      cat > "$SCRATCH/packed/placement.json" <<'JSON'
{
  "side": { "width": 20, "height": 5, "below": 1.4, "elevationDeg": 7, "fps": 30, "reach": 6.0 },
  "top": { "width": 20, "fps": 30 },
  "puff": { "width": 10 },
  "notes": "Mantaflow gas with fire, Blender 4.5.18 LTS; deck fire 160 cells across 22 m (noise upres x2), puff 96 cells across 10 m (x2)."
}
JSON
      $B --python "$HERE/pack_flipbook.py" -- --src "$SCRATCH/deck/side" --prefix side_ --frames 26:90:1 --loop 8 --cols 4 --rows 16 --name fire-side --out "$SCRATCH/packed" --blur 0.8
      $B --python "$HERE/pack_flipbook.py" -- --src "$SCRATCH/deck/top" --prefix top_ --frames 26:90:1 --loop 8 --cols 8 --rows 8 --name fire-top --out "$SCRATCH/packed" --blur 0.8
      $B --python "$HERE/pack_flipbook.py" -- --src "$SCRATCH/puff/frames" --frames $PUFF_FRAMES --cols 8 --rows 8 --name puff --out "$SCRATCH/packed" --noemit --blur 0.6
      ;;
    encode)
      mkdir -p "$OUT/1k"
      for name in fire-side fire-top puff; do
        node "$HERE/encode_webp.mjs" "$SCRATCH/packed/$name-a.png" "$OUT/$name-a.webp" --quality 88
        node "$HERE/encode_webp.mjs" "$SCRATCH/packed/$name-b.png" "$OUT/$name-b.webp" --quality 88 --opaque
        node "$HERE/encode_webp.mjs" "$SCRATCH/packed/$name-a.png" "$OUT/1k/$name-a.webp" --quality 86 --resize 1024
        node "$HERE/encode_webp.mjs" "$SCRATCH/packed/$name-b.png" "$OUT/1k/$name-b.webp" --quality 86 --resize 1024 --opaque
      done
      node "$HERE/make_books_ts.mjs" "$SCRATCH/packed" "$HERE/../../deck-vfx-books.ts"
      ;;
    *) echo "unknown step $step" >&2; exit 2 ;;
  esac
done
