#!/bin/sh
# Pause my Blender jobs (command line mentions rocket-vfx or tools/vfx) while any play.mjs browser
# run is active on this machine (someone may be measuring frame rates); resume when it ends.
while true; do
  mine=$(pgrep -f 'Blender.*(rocket-vfx|tools/vfx)' | tr '\n' ' ')
  if pgrep -f '^(/opt/homebrew/bin/)?node play[.]mjs' > /dev/null; then
    [ -n "$mine" ] && kill -STOP $mine 2>/dev/null && echo "$(date +%T) paused $mine"
  else
    [ -n "$mine" ] && kill -CONT $mine 2>/dev/null
  fi
  sleep 4
done
