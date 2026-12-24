#!/bin/sh
# Bundle the hero ecosystem (js/ecosystem3d.js) and the Viper Browser laptop + phone scene (js/devices3d.js) with the
# parts of the vendored three.js they use into js/ecosystem3d.min.js and js/devices3d.min.js; the three.js both share
# goes into js/three3d-chunk.js, so the second scene downloads only its own code. (js/eco.js, the Lottie of the same
# hero for reduced motion and no WebGL, is made by vf-rebuild/tools/eco-lottie.)
# Needs any local esbuild (no download): ESBUILD=/path/to/esbuild sh i18n/build-3d.sh
set -e
cd "$(dirname "$0")/.."
"${ESBUILD:-esbuild}" ecosystem3d.min=js/ecosystem3d.js devices3d.min=js/devices3d.js --bundle --minify --format=esm \
  --splitting --chunk-names=three3d-[name] --target=es2020 --legal-comments=eof \
  --alias:three=./js/three-0.187.0/build/three.module.js --outdir=js
