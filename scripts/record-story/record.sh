#!/usr/bin/env bash
# Records the homepage story video from a real Cortext.
#
#   ./record.sh                     # Cortext from WordPress.org
#   ./record.sh --plugin ~/cortext  # a built local checkout (needs build/ and vendor/)
#   ./record.sh --install           # also replace the videos the page uses
#
# Output in out/site/: three videos and two posters, named with a hash of
# their contents, and story-manifest.json, which lists them with the step
# timings. --install puts them in assets/video/ in place of the old ones.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$HERE/out}"
PORT="${PORT:-9431}"
PLUGIN=""
INSTALL_VIDEOS=""
while [ $# -gt 0 ]; do
	case "$1" in
		--plugin) PLUGIN="$(cd "$2" && pwd)"; shift 2 ;;
		--install) INSTALL_VIDEOS=1; shift ;;
		*) echo "Unknown option: $1" >&2; exit 1 ;;
	esac
done

RENDER="${SCREENSTUDIO_RENDER:-$(ls ~/.claude/plugins/cache/screenstudio-alt/screenstudio-alt/*/src/render.py 2>/dev/null | sort -V | tail -1)}"
[ -f "$RENDER" ] || { echo "render.py from the screenstudio-alt skill not found; set SCREENSTUDIO_RENDER." >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is required." >&2; exit 1; }
[ -d "$HERE/node_modules/playwright" ] || (cd "$HERE" && npm install --silent)

mkdir -p "$OUT"

# WP-CLI, downloaded once and kept: Playground's own download fails now and then.
WPCLI="${XDG_CACHE_HOME:-$HOME/.cache}/cortext-record-story/wp-cli.phar"
if [ ! -s "$WPCLI" ]; then
	mkdir -p "$(dirname "$WPCLI")"
	curl -fsSL --retry 3 -o "$WPCLI" https://playground.wordpress.net/wp-cli.phar
fi

# 1. A fresh Cortext with the sample content and no tour.
TOUR_OFF="<?php require '/wordpress/wp-load.php'; \$u = get_user_by( 'login', 'admin' ); update_user_meta( \$u->ID, 'cortext_tour', array( 'off' => true, 'done' => array() ) );"
MOUNTS=( "--mount=$WPCLI:/wp-cli/wp-cli.phar" )
if [ -n "$PLUGIN" ]; then
	INSTALL='{ "step": "activatePlugin", "pluginPath": "cortext/cortext.php" }'
	for d in cortext.php includes build vendor seed-assets templates assets; do
		MOUNTS+=( "--mount=$PLUGIN/$d:/wordpress/wp-content/plugins/cortext/$d" )
	done
else
	INSTALL='{ "step": "installPlugin", "pluginData": { "resource": "wordpress.org/plugins", "slug": "cortext" }, "options": { "activate": true } }'
fi
# Playground reads the folder around the blueprint, so keep it apart from
# the frames and videos in out/.
BLUEPRINT_DIR="$(mktemp -d)"
cat > "$BLUEPRINT_DIR/blueprint.json" <<JSON
{
	"preferredVersions": { "php": "8.3", "wp": "latest" },
	"login": true,
	"steps": [
		$INSTALL,
		{ "step": "wp-cli", "command": "wp cortext seed", "wpCliPath": "/wp-cli/wp-cli.phar" },
		{ "step": "runPHP", "code": $(printf '%s' "$TOUR_OFF" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))') }
	]
}
JSON

echo "Starting Cortext on port ${PORT}…"
npx -y @wp-playground/cli@latest server --blueprint="$BLUEPRINT_DIR/blueprint.json" --port="$PORT" --login "${MOUNTS[@]}" > "$OUT/server.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$BLUEPRINT_DIR"' EXIT
until grep -q "Ready!" "$OUT/server.log"; do
	kill -0 $SERVER 2>/dev/null || { cat "$OUT/server.log" >&2; exit 1; }
	sleep 2
done

# 2. Record, then work out zooms and step timings from the marks.
echo "Recording…"
CORTEXT_URL="http://127.0.0.1:$PORT" OUT="$OUT" node "$HERE/record.js"
OUT="$OUT" node "$HERE/build.js"

# 3. Frames to video, then cursor and zooms, then the two sizes the page uses.
echo "Rendering…"
ffmpeg -loglevel error -y -f concat -safe 0 -i "$OUT/frames.txt" -vf "fps=30,format=yuv420p" -c:v libx264 -crf 16 -preset slow "$OUT/src.mp4"
python3 "$RENDER" "$OUT/src.mp4" --regions "$OUT/regions.json" --events "$OUT/events.jsonl" --out "$OUT/story.mp4" \
	--aspect 16:9 --width 1920 --fps 30 --cursor --cursor-scale 1.5 --click-press --cursor-idle-fade 2.5 \
	--cursor-spring 470,70,3 --bg none --pad 0 --radius 0 --no-shadow --no-metadata > /dev/null
# A keyframe every 30 frames keeps scroll scrubbing smooth in both directions.
encode() {
	ffmpeg -loglevel error -y -i "$OUT/story.mp4" -vf "scale=$1:-2" -c:v libx264 -preset slow -crf "$2" \
		-g 30 -keyint_min 30 -sc_threshold 0 -bf 0 -pix_fmt yuv420p -movflags +faststart -an "$OUT/story-$1.mp4"
}
encode 1600 25
encode 1280 27
encode 960 28

# 4. The first frame, shown while the video downloads: large, and small for phones.
ffmpeg -loglevel error -y -ss 0.3 -i "$OUT/story-1600.mp4" -frames:v 1 -q:v 4 "$OUT/story-poster.jpg"
ffmpeg -loglevel error -y -ss 0.3 -i "$OUT/story-960.mp4" -frames:v 1 -q:v 5 "$OUT/story-poster-small.jpg"

# 5. Names that change with the contents, so no cache serves an old copy, and
# the manifest the page reads to find them.
SITE="$OUT/site"
rm -rf "$SITE"
mkdir -p "$SITE"
hashed() {
	local name="$1" ext="${1##*.}"
	local copy="${name%.*}.$(shasum -a 256 "$OUT/$name" | cut -c1-10).$ext"
	cp "$OUT/$name" "$SITE/$copy"
	printf '%s' "$copy"
}
SITE="$SITE" node -e '
	const [ timings, v1600, v1280, v960, large, small ] = process.argv.slice( 1 );
	const manifest = {
		videos: { 1600: v1600, 1280: v1280, 960: v960 },
		posters: { large, small },
		steps: JSON.parse( require( "fs" ).readFileSync( timings, "utf8" ) ),
	};
	require( "fs" ).writeFileSync( process.env.SITE + "/story-manifest.json", JSON.stringify( manifest, null, 1 ) + "\n" );
' "$OUT/story-timings.json" "$(hashed story-1600.mp4)" "$(hashed story-1280.mp4)" "$(hashed story-960.mp4)" \
	"$(hashed story-poster.jpg)" "$(hashed story-poster-small.jpg)"
ls -lh "$SITE"

if [ -n "$INSTALL_VIDEOS" ]; then
	VIDEOS="$HERE/../../assets/video"
	rm -f "$VIDEOS"/story-*
	cp "$SITE"/* "$VIDEOS"/
	echo "Installed in assets/video/. Bump Version in style.css before deploying."
fi
