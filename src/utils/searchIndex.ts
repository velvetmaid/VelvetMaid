// Only published, routable entries are sent to the browser.
import { localEntries } from './localEntries';
import { extractSearchText } from './searchText';

export const searchIndex = localEntries.map(({ entry, href }) => ({
  title: entry.data.title,
  description: entry.data.description ?? '',
  href,
  tags: entry.data.tags,
  content: extractSearchText(entry.body ?? '', entry.filePath?.endsWith('.mdx')),
}));
