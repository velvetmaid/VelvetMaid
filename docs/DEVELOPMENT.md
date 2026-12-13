# Velvet Maid

Velvet Maid is a static Astro site published to GitHub Pages.

## Development

Use Node 24 as specified in `.nvmrc`.

```sh
npm ci
npm run dev
npm run lint
npm run build
npm run preview
```

## Content

- **Local Astro content.** Add `.md` or `.mdx` to `src/content/entries/`. The archive is `/entries/` and local permalinks use `/entries/<slug>/`. Set `public: false` to exclude an entry from generated pages and search. A public entry with `pubDate` is included in RSS.
- **Sanity.** The browser reads published `entry` documents from the public project and dataset in `src/runtime/config.ts`. Choose `markdown` or `mdx` and supply the matching body field. The reader URL comes from `slug.current`. Allow the deployed site origin in Sanity CORS with credentials disabled.
- **Optional GitHub.** Use `entries/` at the root of a public content repository. Each Markdown or MDX file needs YAML frontmatter with a `title`. A configured repository selects GitHub unless an explicit provider is set.

```dotenv
PUBLIC_RUNTIME_CONTENT_PROVIDER=github
PUBLIC_RUNTIME_MDX_REPOSITORY=owner/content-repo
PUBLIC_RUNTIME_MDX_BRANCH=main
```

External entries use `/read/?entry=entries/<slug>`. Slugs must be unique after URL normalization within local pages or within the active external provider. The browser restores cached listings and search results, then checks for new revisions. Verified MDX executes automatically with the site's browser privileges. Treat publishing MDX and its imported modules as code publishing. Grant that access only to trusted maintainers and keep credentials out of public configuration and content.

### Tags and note status

Use optional string `tags` to organize entries. The Entries archive filters by tag, and search matches tags. Entries also accept an optional `noteStatus` field in local and GitHub Markdown or MDX frontmatter, for example `noteStatus: reference`. Sanity uses the same field name and values.

| Value | Display label |
| --- | --- |
| `verified` | Verified |
| `reference` | Reference |
| `experimental` | Experimental |
| `scratchpad` | Scratchpad |
| `deprecated` | Deprecated |

Supported values appear on archive cards and entry headers. Publishing an external metadata change updates the site through ordinary revalidation. The editorial `verified` label is independent of MDX execution checks.

## Deployment

The GitHub Pages workflow builds on pushes to the app's `main` branch and can also run manually. `astro.config.mjs` sets the canonical origin, and `public/CNAME` is copied into the static output. Configure the custom domain in GitHub Pages settings. Keep GitHub content in a separate repository so normal external content updates, like Sanity publishes, require zero application builds or deployments. The RSS feed and sitemap are generated from local content.

## Dependency advisories

The three moderate `css-what` advisories are accepted for the current Pages release. Astro uses the affected package through SVGO during builds on repository SVGs. External Sanity and GitHub content is fetched in the browser and does not pass through SVGO. The current SVGO and `css-select` releases require `css-what` 7, while the fixes are in the ESM-only 8.1 release. Revisit when the SVG optimization chain supports the patched major. [Selector escaping](https://github.com/advisories/GHSA-4x64-245j-54h4) · [Parser stack exhaustion](https://github.com/advisories/GHSA-2xp8-p559-r942) · [Serializer stack exhaustion](https://github.com/advisories/GHSA-9j36-46c5-8qff)
