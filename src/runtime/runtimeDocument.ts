import { parse } from 'yaml';
import type { ContentDocument } from './catalog';
import { normalizeNoteStatus } from '../utils/noteStatus';

export function parseDocument(source: string): ContentDocument {
  const frontmatter = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(source);
  if (frontmatter?.index !== 0) throw new Error('Expected YAML frontmatter at the start of the file.');
  if (frontmatter[1].length > 16 * 1024) throw new Error('Frontmatter exceeds the size limit.');
  const data: Record<string, unknown> | null = parse(frontmatter[1], { maxAliasCount: 0 });
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid frontmatter.');

  const { title, description, heroImage, pubDate, tags = [], public: visible = true, slug } = data;
  if (typeof title !== 'string' || !title.trim()) throw new Error('Frontmatter must contain a title.');
  if (description !== undefined && typeof description !== 'string') throw new Error('Invalid description.');
  if (heroImage !== undefined && typeof heroImage !== 'string') throw new Error('Invalid hero image.');
  if (pubDate !== undefined && (typeof pubDate !== 'string' || isNaN(Date.parse(pubDate)))) {
    throw new Error('Invalid publication date.');
  }
  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string')) throw new Error('Invalid tags.');
  if (typeof visible !== 'boolean') throw new Error('Invalid visibility.');
  if (slug !== undefined && typeof slug !== 'string') throw new Error('Invalid slug.');

  return {
    title,
    description,
    heroImage,
    date: pubDate === undefined ? undefined : Date.parse(pubDate),
    tags,
    noteStatus: normalizeNoteStatus(data.noteStatus) ?? null,
    visible,
    slug,
    body: source.slice(frontmatter[0].length),
  };
}
