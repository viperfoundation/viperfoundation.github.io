#!/bin/sh
# Bundle the Viper Browser laptop + phone scene (js/devices3d.js) with the parts of the vendored three.js it uses into
# js/devices3d.min.js. (The hero ecosystem is a Lottie now, js/eco.js, made by vf-rebuild/tools/eco-lottie.)
# Needs any local esbuild (no download): ESBUILD=/path/to/esbuild sh i18n/build-3d.sh
set -e
cd "$(dirname "$0")/.."
"${ESBUILD:-esbuild}" devices3d.min=js/devices3d.js --bundle --minify --format=esm \
  --target=es2020 --legal-comments=eof --alias:three=./js/three-0.187.0/build/three.module.js --outdir=js
