#!/usr/bin/env bash
# Appends this week's public download numbers for Cortext to CSV files in the
# directory given as the first argument:
#   wporg.csv            date, version, active installs, all-time downloads
#   wporg-downloads.csv  downloads per day, one row per day not already saved
#   github.csv           date, release, asset, all-time downloads of that asset
# GitHub only gives running totals, so the weekly change is the difference
# between two snapshots.
set -euo pipefail

out="$1"
today="$(date -u +%F)"
mkdir -p "$out"

# One snapshot a day, so a manual rerun does not count twice.
if grep -q "^\"${today}\"," "$out/wporg.csv" 2>/dev/null; then
	echo "Already saved for ${today}."
	exit 0
fi

info="$(curl -fsS 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request%5Bslug%5D=cortext&request%5Bfields%5D%5Bactive_installs%5D=1&request%5Bfields%5D%5Bdownloaded%5D=1')"
[ -f "$out/wporg.csv" ] || echo 'date,version,active_installs,downloaded' > "$out/wporg.csv"
jq -r --arg d "$today" '[$d, .version, .active_installs, .downloaded] | @csv' <<< "$info" >> "$out/wporg.csv"

[ -f "$out/wporg-downloads.csv" ] || echo 'date,downloads' > "$out/wporg-downloads.csv"
curl -fsS 'https://api.wordpress.org/stats/plugin/1.0/downloads.php?slug=cortext&limit=180' |
	jq -r 'to_entries[] | [.key, (.value | tonumber)] | @csv' |
	while IFS= read -r row; do
		day="${row%%,*}"
		grep -q "^${day}," "$out/wporg-downloads.csv" || echo "$row" >> "$out/wporg-downloads.csv"
	done
# Keep the days in order after appending.
{ head -n 1 "$out/wporg-downloads.csv"; tail -n +2 "$out/wporg-downloads.csv" | sort; } > "$out/wporg-downloads.tmp"
mv "$out/wporg-downloads.tmp" "$out/wporg-downloads.csv"

[ -f "$out/github.csv" ] || echo 'date,release,asset,downloads' > "$out/github.csv"
gh api --paginate repos/Automattic/cortext/releases |
	jq -r --arg d "$today" '.[] | .tag_name as $t | .assets[] | [$d, $t, .name, .download_count] | @csv' >> "$out/github.csv"
