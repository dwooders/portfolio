# davywoodward.com

Portfolio site for Davy Woodward, built with [Astro](https://astro.build), edited with [Pages CMS](https://pagescms.org), and deployed on Cloudflare.

## Run it locally

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # static site in ./dist
npm run preview    # build, then serve ./dist with Cloudflare's local runtime
```

## Where the content lives

| What | File | Pages CMS menu |
| --- | --- | --- |
| Case studies (one file each) | `src/content/work/*.md` | Case studies |
| Header, hero, marquee, footer | `src/data/settings.json` | Home page → Header, hero & footer |
| Process stages | `src/data/process.json` | Home page → Process |
| Services | `src/data/services.json` | Home page → Services |
| About + stats | `src/data/about.json` | Home page → About |
| Contact details + socials | `src/data/contact.json` | Home page → Contact |
| Uploaded images | `public/images/` | Media |

Case studies marked **Show on home page** appear in the home grid, sorted by **Sort order**. Every case study gets its own page at `/work/<file-name>/` and is listed on `/work/`.

## Editing with Pages CMS

1. Go to <https://app.pagescms.org> and sign in with GitHub.
2. Install the Pages CMS GitHub app on `dwooders/portfolio` when asked, then open the repo and branch `main`.
3. Edit and save. Each save is a commit, and Cloudflare rebuilds the site automatically.

The forms are defined in `.pages.yml`.

## Deploying on Cloudflare

The site is fully static. `wrangler.jsonc` serves `./dist` as Cloudflare Workers static assets.

**Git integration (recommended):** Cloudflare dashboard → Workers & Pages → Create → Import a repository → `dwooders/portfolio`.

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Production branch: `main`

Then add `www.davywoodward.com` (and the apex) under the Worker's **Settings → Domains & Routes** once the domain's DNS is on Cloudflare.

**From your machine:** `npx wrangler login`, then `npm run deploy`.

## Images from the old site

Project images and the headshot currently load from the old Webflow CDN. Before the Webflow site is cancelled, run:

```sh
npm run localize-images
```

It downloads every Webflow image into `public/images/` and rewrites the content to use the local copies. Commit the result.
