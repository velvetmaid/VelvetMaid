import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from "@astrojs/mdx";

export default defineConfig({
  site: 'https://velvetmaid.my.id',
  prerenderConflictBehavior: 'error',
  integrations: [sitemap({
    filter: (page) => !/^\/read\/?$/.test(new URL(page).pathname),
  }), mdx()],
  output: "static",
}); 
