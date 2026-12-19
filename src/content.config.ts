import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Case studies. One Markdown file per project in src/content/work/,
// edited through Pages CMS (see .pages.yml → "Case studies").
const work = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
  schema: z.object({
    title: z.string(),                        // Project title: the Notion "Name", e.g. "Vogue x Lexus: The Fashion Workshop"
    discipline: z.string(),                   // Client: the Notion "Client", e.g. "Vogue"
    tagline: z.string().optional(),           // Sector: the Notion "Sector", e.g. "Fashion & Luxury"
    summary: z.string().optional(),           // One-line description for cards and SEO
    category: z.enum(['Video', 'Website', 'Branding']).default('Website'),
    tags: z.array(z.string()).default([]),    // e.g. ["UX/UI", "Video"]
    year: z.string().optional(),
    thumbnail: z.string().optional(),         // Card image (without one, the card shows the title as type)
    cover: z.string().optional(),             // Wide hero image on the case-study page
    featured: z.boolean().default(false),     // Show on the home page
    order: z.number().default(100),           // All Work order (follows the Notion Projects database); lower first
    featuredOrder: z.number().default(100),   // Home page Featured Work order; lower first
    liveUrl: z.string().optional(),
    videos: z
      .array(z.object({ title: z.string().optional(), url: z.string() }))
      .default([]),
    gallery: z
      .array(z.object({ image: z.string(), caption: z.string().optional() }))
      .default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { work };
