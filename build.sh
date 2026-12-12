#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

rm -rf dist
mkdir -p dist/fonts
cp -R index.html favicon.svg css js pages-web dist/
cp fonts/Entropia-Light-Italic.otf dist/fonts/

echo "Готово: dist/ — папку можно перетащить на https://app.netlify.com/drop"
