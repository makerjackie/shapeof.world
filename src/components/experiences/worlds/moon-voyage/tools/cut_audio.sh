#!/bin/zsh
# Cuts the two recordings the world plays. Both are NASA recordings in the public domain.
#   countdown.mp3   nasa.gov, "Apollo 11 countdown" ringtone (590320main_ringtone_apollo11_countdown.mp3): Jack King, launch control
#   eagle.mp4       "The Flight of Apollo 11: Eagle Has Landed", NASA film HQ-194, 1969 (National Archives 255-HQ-194), images.nasa.gov
# cut_audio.sh <downloads> <output>
S=$1; O=$2
C="highpass=f=180,lowpass=f=5200,afftdn=nr=8:nf=-32"
ffmpeg -v error -y -i $S/countdown.mp3 -ac 1 -ar 24000 -af "highpass=f=90,loudnorm=I=-18:TP=-2,afade=t=in:d=0.05,afade=t=out:st=23.9:d=0.8" -b:a 40k $O/launch.mp3
# The film shortens some silences; the clock in mission.ts follows the film.
ffmpeg -v error -y -i $S/eagle.mp4 -filter_complex "[0:a]atrim=767.6:805.9,asetpts=PTS-STARTPTS,aresample=24000,aformat=channel_layouts=mono,afade=t=in:d=0.2,afade=t=out:st=37.9:d=0.4[a];[0:a]atrim=126.2:133.0,asetpts=PTS-STARTPTS,aresample=24000,aformat=channel_layouts=mono,afade=t=in:d=0.1,afade=t=out:st=6.4:d=0.4[b];[a][b]concat=n=2:v=0:a=1,$C,loudnorm=I=-19:TP=-2" -ac 1 -ar 24000 -b:a 40k $O/landing.mp3
ls -la $O/*.mp3
