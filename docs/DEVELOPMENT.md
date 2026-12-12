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

- **Local Astro content.** Add `.md` or `.mdx` to `src/content/notes/` or `src/content/stuff/`. Published entries use clean collection URLs. Set `public: false` to exclude an entry from generated pages and search. Add `pubDate` to Notes entries for RSS.
- **Sanity.** The browser reads published `entry` documents from the public project and dataset in `src/runtime/config.ts`. Use the `notes` or `stuff` collection, choose `markdown` or `mdx`, and supply the matching body field. Allow the deployed site origin in Sanity CORS with credentials disabled.
- **Optional GitHub.** Use a public content repository with `notes/` and `stuff/` at its root. Each Markdown or MDX file needs YAML frontmatter with a `title`. Set the public build-time values below when configuring the site. A repository by itself also selects GitHub for compatibility. An explicit provider selection takes precedence.

```dotenv
PUBLIC_RUNTIME_CONTENT_PROVIDER=github
PUBLIC_RUNTIME_MDX_REPOSITORY=owner/content-repo
PUBLIC_RUNTIME_MDX_BRANCH=main
```

External content uses `/read/?entry=collection/slug`. The browser caches catalog data and checks for new revisions. Verified MDX executes automatically with the site's browser privileges. Treat publishing MDX and its imported modules as code publishing. Grant that access only to trusted maintainers and keep credentials out of public configuration and content.

### Note status

Notes accept an optional `noteStatus` field in local and GitHub Markdown or MDX frontmatter, for example `noteStatus: reference`. In Sanity Studio, configure an optional string field named `noteStatus` on the `entry` schema and use the same values.

| Value | Display label |
| --- | --- |
| `verified` | Verified |
| `reference` | Reference |
| `experimental` | Experimental |
| `scratchpad` | Scratchpad |
| `deprecated` | Deprecated |

The field appears on Notes archive cards, the homepage Notes preview, and note headers. Missing and unsupported values and all Stuff entries have no indicator. Publishing an external metadata change updates the site through ordinary revalidation. The editorial `verified` label is independent of MDX execution checks.

## Deployment

The GitHub Pages workflow builds on pushes to the app's `main` branch and can also run manually. `astro.config.mjs` sets the canonical origin, and `public/CNAME` is copied into the static output. Configure the custom domain in GitHub Pages settings. Keep GitHub content in a separate repository so normal external content updates, like Sanity publishes, require zero application builds or deployments. The RSS feed and sitemap are generated from local content.

## Dependency advisories

The three moderate `css-what` advisories are accepted for the current Pages release. Astro uses the affected package through SVGO during builds on repository SVGs. External Sanity and GitHub content is fetched in the browser and does not pass through SVGO. The current SVGO and `css-select` releases require `css-what` 7, while the fixes are in the ESM-only 8.1 release. Revisit when the SVG optimization chain supports the patched major. [Selector escaping](https://github.com/advisories/GHSA-4x64-245j-54h4) · [Parser stack exhaustion](https://github.com/advisories/GHSA-2xp8-p559-r942) · [Serializer stack exhaustion](https://github.com/advisories/GHSA-9j36-46c5-8qff)
