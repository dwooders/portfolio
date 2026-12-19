// @ts-check
import { defineConfig } from 'astro/config';

// Fully static build: `astro build` writes plain HTML/CSS to ./dist,
// which Cloudflare serves as static assets (see wrangler.jsonc).
export default defineConfig({
  site: 'https://www.davywoodward.com',
  output: 'static',
  trailingSlash: 'ignore',
});
