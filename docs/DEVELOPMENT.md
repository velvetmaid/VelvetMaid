# Velvet Maid

Velvet Maid is a static Astro site published to GitHub Pages.

## Development

Use Node 24 as specified in `.nvmrc`.
Keep development and preview servers loopback-only: do not use a bare `--host`,
`0.0.0.0`, or a public tunnel. To select an explicit development binding, use
`npm run dev -- --host 127.0.0.1`.

```sh
npm ci
npm run dev
```

`npm run preview` serves the production output created by `npm run build`.

### Validation

Before deploying or after dependency changes:

```sh
npm run lint
npm run build
node --test tests/*.test.mjs
npm audit
npm audit --omit=dev
npm ls vite rolldown minimatch postcss-selector-parser --all
```

Check local and runtime Markdown/MDX, imported SVGs, interactive components and
article image previews. For local external-content testing, allow the loopback
origin in the provider's CORS settings without enabling credentials.

## Content

- **Local Astro content.** Add `.md` or `.mdx` to `src/content/entries/`. The archive is `/entries/` and local permalinks use `/entries/<slug>/`. Set `public: false` to exclude an entry from generated pages, search, and RSS. RSS permits an omitted `pubDate`; supplied dates must be valid and non-future.
- **Sanity.** The browser reads published `entry` documents from the public project and dataset in `src/runtime/config.ts`. Choose `markdown` or `mdx` and supply the matching body field. The reader URL comes from `slug.current`. Allow the deployed site origin in Sanity CORS with credentials disabled.
- **Optional GitHub.** Use `entries/` at the root of a public content repository. Each Markdown or MDX file needs YAML frontmatter with a `title`. A configured repository selects GitHub unless an explicit provider is set.

```dotenv
PUBLIC_RUNTIME_CONTENT_PROVIDER=github
PUBLIC_RUNTIME_MDX_REPOSITORY=owner/content-repo
PUBLIC_RUNTIME_MDX_BRANCH=main
```

External entries use `/read/?entry=entries/<slug>`. Slugs must be unique after URL normalization within local pages or within the active external provider. The browser restores cached listings and search results, then checks for new revisions. Verified MDX executes automatically with the site's browser privileges. Treat publishing MDX and its imported modules as code publishing. Grant that access only to trusted maintainers and keep credentials out of public configuration and content.

### Article image previews

Local and runtime Markdown/MDX article images support a lightbox without layout
wrappers. It provides keyboard navigation, wheel/pinch zoom and drag panning; close
with Escape, the backdrop or the close button. Linked images, controls,
images without descriptive alt text, small UI assets and decorative images are excluded.
Custom interactive components should mark their outer element `data-no-lightbox` if
they do not already use a semantic control, role or tab stop.

For responsive images, previews select the largest `srcset` candidate (or Astro's
original asset when available). An optional `data-original-src` on an image supplies
an explicit full-resolution HTTP(S) asset. `data-no-lightbox` or
`data-lightbox="false"` on an image or ancestor disables previews.

For UI checks, use an article with multiple descriptive images and verify Enter/Space,
Escape, Tab focus containment/restoration, arrow navigation, backdrop/close controls,
wheel zoom, drag panning and mobile pinch. Closing restores focus to the opener:
keyboard activation retains its visible indicator; pointer/touch activation does not.
Check exclusions, captions, image dimensions, lazy loading and narrow-screen overflow.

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

The GitHub Pages workflow builds on pushes to `main`, manual dispatch, and daily at 20:00 UTC (03:00 WIB the next day). Deployments are serialized. `astro.config.mjs` sets the canonical origin; configure the custom domain in GitHub Pages settings.

### RSS operations

`/rss.xml` combines public local and published Sanity entry metadata at build time. Sanity has no separate visibility mechanism in the current provider: published entries are public. Drafts, versions, unreadable entries, invalid dates, future dates, and conflicting Sanity reader URLs are excluded. Feed generation never retrieves or executes Sanity article bodies. Tags become RSS categories; local GUIDs retain their article URLs, while Sanity GUIDs use document IDs. Keep local permalinks and Sanity document IDs stable.

Dated entries sort newest first, followed by undated entries in stable GUID order. Missing publication dates are omitted from feed items, never replaced with creation, modification, or build dates.

Sanity failures fail the build, leaving the last successful Pages deployment intact. Check failed Actions runs and use **Run workflow** to retry. GitHub schedules may be delayed and can be disabled after 60 days of public-repository inactivity; monitor Actions if timely delivery matters. Feed removals appear after a successful deployment, not in copies already downloaded by readers.

Browser-side Sanity publishing and revalidation remain independent of these builds. The sitemap still covers static pages only. Keep optional GitHub content in a separate repository so runtime updates do not trigger application builds.

Run `npm run build` before `node --test tests/*.test.mjs` so the tests can check generated RSS output. Open `/rss.xml` in a feed reader to check subscription compatibility.

## Dependency advisories

Unresolved findings come through Astro/its MDX integration → SVGO →
css-select/css-what/domutils. Both audit commands report this production dependency
chain and exit nonzero while findings remain:

- **css-what (three moderate):** [selector scope escape / CSS injection](https://github.com/advisories/GHSA-4x64-245j-54h4),
  [parser stack exhaustion](https://github.com/advisories/GHSA-2xp8-p559-r942),
  [serializer stack exhaustion](https://github.com/advisories/GHSA-9j36-46c5-8qff).
  Fixed in **8.1.0**.
- **domutils (two high):** [removeSubsets CPU exhaustion](https://github.com/advisories/GHSA-42h4-gpjh-8xhf),
  [nested feed memory exhaustion](https://github.com/advisories/GHSA-67qx-9g9r-35qr).
- **domutils (four moderate):** [quadratic searches](https://github.com/advisories/GHSA-qx47-vpjg-465w),
  [text-extraction stack exhaustion](https://github.com/advisories/GHSA-f3vc-4w2g-4762),
  [recursive-search stack exhaustion](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj),
  [quadratic node-position comparisons](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp).
  All six domutils findings are fixed in **4.1.0**; there is no patched 3.x release.

**Exposure:** This chain is build tooling, not a deployed Node server. GitHub Pages
serves static output, and external articles do not pass through SVGO. No
browser-runtime path to these findings has been identified. Attacker-controlled SVG
selectors could affect build-time optimization; keep SVG/CSS inputs trusted and
review asset contributions. SVGO uses a custom css-select adapter rather than the
default domutils adapter; no application use of the affected domutils functions or
untrusted-feed parsing has been identified.

**Remediation:** SVGO's current dependency ranges require css-select 6 and css-what 7.
Revisit when supported SVGO/Astro releases can resolve **css-what >=8.1.0** and a
compatible css-select chain using **domutils >=4.1.0**. These cross major-version,
module and API boundaries: do not force overrides or downgrade Astro/MDX merely to
clear audit output. Verify all resolved copies and rerun the validation above.
