import rss from '@astrojs/rss';
import { SITE_TITLE, SITE_DESCRIPTION } from '../consts';
import { localEntries } from '../utils/localEntries';
import { sanityProject, sanityDataset } from '../runtime/config';
import { fetchSanityFeed } from '../utils/sanityFeed';
import { combineFeedEntries, feedItem } from '../utils/rssEntries';

export async function GET(context) {
	const now = Date.now();
	const rows = await fetchSanityFeed(sanityProject, sanityDataset);
	const entries = combineFeedEntries(localEntries, rows, context.site, sanityProject, sanityDataset, now);
	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site,
		xmlns: { atom: 'http://www.w3.org/2005/Atom' },
		customData: `<atom:link href="${new URL('/rss.xml', context.site).href}" rel="self" type="application/rss+xml" />`,
		items: entries.map(feedItem),
	});
}
