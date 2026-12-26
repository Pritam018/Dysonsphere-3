#!/usr/bin/env bash
# Join the 20 segments (no re-encode) and add a synthesized deep-space ambient score.
set -euo pipefail
dir=${1:-segments}
out=${2:-dyson_forge_1440p30.mp4}
count=$(find "$dir" -name 'seg-*.mp4' | wc -l)
[ "$count" -eq 20 ] || { echo "expected 20 segments, found $count"; exit 1; }
for f in "$dir"/seg-*.mp4; do echo "file '$(realpath "$f")'"; done > list.txt
ffmpeg -y -loglevel warning -f concat -safe 0 -i list.txt -c copy silent.mp4
ffmpeg -y -loglevel warning -i silent.mp4 \
  -f lavfi -i "sine=frequency=55:sample_rate=48000:duration=30" \
  -f lavfi -i "sine=frequency=82.4:sample_rate=48000:duration=30" \
  -f lavfi -i "sine=frequency=110.6:sample_rate=48000:duration=30" \
  -f lavfi -i "anoisesrc=color=brown:sample_rate=48000:amplitude=0.6:seed=7:duration=30" \
  -filter_complex "[1]volume=1.6[a];[2]volume=0.9,tremolo=f=0.2:d=0.6[b];[3]volume=0.6,tremolo=f=0.13:d=0.8[c];[4]lowpass=f=260,volume=0.5[d];[a][b][c][d]amix=inputs=4:normalize=0,aecho=0.8:0.7:120|260:0.3|0.2,afade=t=in:d=2.5,afade=t=out:st=26.5:d=3.5,aformat=channel_layouts=stereo[m]" \
  -map 0:v -map "[m]" -c:v copy -c:a aac -b:a 192k -t 30 -movflags +faststart "$out"
frames=$(ffprobe -v error -count_packets -select_streams v:0 -show_entries stream=nb_read_packets -of csv=p=0 "$out")
[ "${frames%,}" -eq 900 ] || { echo "expected 900 frames, got $frames"; exit 1; }
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate:format=duration "$out"
