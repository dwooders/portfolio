// Bundles src/scripts/card-warp-gl.js (with the parts of Three.js it uses)
// into public/js/card-warp.js as a classic script, so it runs from file:// too.
import { build } from 'esbuild';
await build({
  entryPoints: ['src/scripts/card-warp-gl.js'],
  outfile: 'public/js/card-warp.js',
  bundle: true, minify: true, format: 'iife', target: 'es2019',
  legalComments: 'eof',
});
