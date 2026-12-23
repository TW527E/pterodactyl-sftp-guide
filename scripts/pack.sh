#!/usr/bin/env bash
# Packages a built extension the way `php artisan p:extension:pack` does: extension.json, the
# built dist/ (without source maps) and the PHP autoload directory, skipping dotfiles, plus LICENSE.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

id="$(node -p "require('./extension.json').id")"
version="$(node -p "require('./extension.json').version")"

if [[ ! -f dist/client.js ]]; then
    echo "dist/client.js is missing: run npm run build first." >&2
    exit 1
fi

# The panel publishes dist/ on the web and refuses anything that is not a browser asset.
bad="$(find dist \( -type l -o -name '.*' -o \( -type f ! -regex '.*\.\(js\|mjs\|css\|map\|json\|wasm\|txt\|png\|jpe?g\|gif\|webp\|avif\|svg\|ico\|woff2?\|ttf\|otf\|eot\|mp3\|ogg\|wav\|mp4\|webm\)' \) \) -print)"
if [[ -n "$bad" ]]; then
    echo "dist/ may only contain browser assets, found:" >&2
    echo "$bad" >&2
    exit 1
fi

out="$root/build/$id-$version.pteroext"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

cp extension.json LICENSE "$stage/"
for dir in dist src; do
    (cd "$dir" && find . -type f ! -path '*/.*' ! -name '*.map' -print0 | while IFS= read -r -d '' file; do
        mkdir -p "$stage/$dir/$(dirname "$file")"
        cp "$file" "$stage/$dir/$file"
    done)
done

mkdir -p "$root/build"
rm -f "$out"
(cd "$stage" && find . -exec touch -d '1980-01-02 00:00:00' {} + && find . -type f | LC_ALL=C sort | zip -X -q "$out" -@)
echo "Packaged $id $version: build/$(basename "$out")"
