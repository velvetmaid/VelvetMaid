import rss from '@astrojs/rss';
import { SITE_TITLE, SITE_DESCRIPTION } from '../consts';
import { localEntries } from '../utils/localEntries';

export async function GET(context) {
	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site,
		items: localEntries.filter(({ entry }) => Number.isFinite(entry.data.pubDate?.valueOf()))
			.map(({ entry, href }) => ({ ...entry.data, link: href })),
	});
}
