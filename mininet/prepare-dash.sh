#!/usr/bin/env bash
# Generate the same DASH assets as backend/internal/processing/worker.go for Mininet tests.
set -euo pipefail

input_path=${1:?"Usage: $0 INPUT_MP4 [OUTPUT_DIRECTORY]"}
output_dir=${2:-"$(pwd)/mininet/media"}
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo_root=$(cd -- "$script_dir/.." && pwd)

for tool in ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || {
    echo "Error: $tool must be installed and available on PATH." >&2
    exit 1
  }
done

if [[ ! -f "$input_path" ]]; then
  echo "Error: input file not found: $input_path" >&2
  exit 1
fi

dashjs_bundle=''
for candidate in \
  "$repo_root/frontend/node_modules/dashjs/dist/modern/umd/dash.all.min.js" \
  "$repo_root/frontend/node_modules/dashjs/dist/dash.all.min.js"; do
  if [[ -f "$candidate" ]]; then
    dashjs_bundle=$candidate
    break
  fi
done

if [[ -z "$dashjs_bundle" ]]; then
  echo "Error: dash.js bundle not found. Run 'npm ci' in frontend first." >&2
  exit 1
fi

if ! ffprobe -v error -select_streams v:0 -show_entries stream=codec_type -of csv=p=0 "$input_path" | grep -qx "video"; then
  echo "Error: input does not contain a video stream." >&2
  exit 1
fi

if [[ -e "$output_dir" ]] && [[ -n "$(find "$output_dir" -mindepth 1 -maxdepth 1 -print -quit)" ]]; then
  echo "Error: output directory must be empty: $output_dir" >&2
  echo "Choose a new directory or empty this one yourself before rerunning." >&2
  exit 1
fi
mkdir -p "$output_dir"

filter='[0:v:0]split=3[v360src][v480src][v720src];[v360src]scale=-2:360[v360];[v480src]scale=-2:480[v480];[v720src]scale=-2:720[v720]'
args=(
  -hide_banner -loglevel error -y
  -i "$input_path"
  -filter_complex "$filter"
  -map '[v360]' -map '[v480]' -map '[v720]'
)
adaptation_sets='id=0,streams=v'

if ffprobe -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0 "$input_path" | grep -qx "audio"; then
  args+=(-map '0:a:0' -c:a aac -b:a 128k)
  adaptation_sets+=' id=1,streams=a'
fi

args+=(
  -c:v libx264 -preset veryfast -pix_fmt yuv420p
  -b:v:0 800k -b:v:1 1400k -b:v:2 2800k
  -g 48 -keyint_min 48 -sc_threshold 0
  -force_key_frames 'expr:gte(t,n_forced*4)'
  -f dash -seg_duration 4 -use_template 1 -use_timeline 1
  -init_seg_name 'init-stream$RepresentationID$.m4s'
  -media_seg_name 'chunk-stream$RepresentationID$-$Number%05d$.m4s'
  -adaptation_sets "$adaptation_sets"
  "$output_dir/manifest.mpd"
)

ffmpeg "${args[@]}"
ffmpeg -hide_banner -loglevel error -y -ss 0 -i "$input_path" \
  -frames:v 1 -vf 'scale=640:-2' -q:v 2 "$output_dir/thumbnail.jpg"

cp "$dashjs_bundle" "$output_dir/dash.all.min.js"
cp "$script_dir/player.html" "$output_dir/player.html"

echo "DASH assets created in: $output_dir"
find "$output_dir" -maxdepth 1 -type f -printf '%f\n' | sort
