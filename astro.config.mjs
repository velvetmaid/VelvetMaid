import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from "@astrojs/mdx";

export default defineConfig({
  site: 'https://velvetmaid.my.id',
  integrations: [sitemap({ filter: (page) => !['/read/', '/read'].includes(new URL(page).pathname) }), mdx()],
  output: "static",
}); 
