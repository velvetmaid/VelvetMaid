import type { NoteStatus } from '../utils/noteStatus';

type Collection = 'notes' | 'stuff';

export type ContentDocument = {
  title: string;
  description: string | undefined;
  heroImage: string | undefined;
  date: number | undefined;
  tags: string[];
  noteStatus?: NoteStatus | null;
  visible: boolean;
  slug: string | undefined;
  body: string;
};

export type CatalogEntry = {
  key: string;
  id: string;
  collection: Collection;
  path: string;
  source: URL;
  sha?: string;
  cmsRevision?: string;
  imageAlt?: string;
  format: 'md' | 'mdx';
  document: ContentDocument;
};

type CatalogSnapshot = { entries: CatalogEntry[]; skipped: number; unavailable: number };

export type ContentCatalog = {
  restore(): Promise<CatalogSnapshot | undefined>;
  refresh(): Promise<CatalogSnapshot>;
  executable(entry: CatalogEntry): Promise<CatalogEntry>;
};