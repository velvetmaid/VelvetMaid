import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { normalizeNoteStatus } from "./utils/noteStatus";

const contentSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  pubDate: z
    .string()
    .or(z.date())
    .optional()
    .transform((val) => (val === undefined ? undefined : new Date(val))),
  heroImage: z.string().optional(),
  tags: z.array(z.string()).default([]),
  noteStatus: z.unknown().optional().transform(normalizeNoteStatus),
  public: z.boolean().default(true),
});

export const collections = {
  entries: defineCollection({
    loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/entries' }),
    schema: contentSchema,
  }),
};
