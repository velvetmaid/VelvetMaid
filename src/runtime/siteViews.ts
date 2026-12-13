import { displayNoteStatus } from '../utils/noteStatus';
import { formatEntryDate } from '../utils/entryDate';
import { archiveTags } from './archiveTags';
import type { CatalogEntry } from './catalog';
import { readerHref } from './readerRoutes';

function order(a: { date: number; id: string }, b: { date: number; id: string }) {
  return b.date - a.date || a.id.localeCompare(b.id);
}

export function siteViews() {
  const latestTemplate = document.querySelector<HTMLTemplateElement>('#runtime-latest-entry');
  const slots = Array.from(document.querySelectorAll<HTMLElement>('[data-latest]'));
  const localPreviews = slots.flatMap((slot) => slot.firstElementChild ? [{
    link: slot.firstElementChild,
    id: slot.dataset.id ?? '',
    date: Number(slot.dataset.date ?? 0),
  }] : []);
  const list = document.querySelector<HTMLElement>('[data-runtime-archive]');
  const template = document.querySelector<HTMLTemplateElement>('#runtime-archive-entry');
  const empty = document.getElementById('archive-empty');
  const tagGroup = document.getElementById('archive-tags');
  const localRows = Array.from(list?.children ?? [], (row) => ({
    row: row as HTMLElement,
    id: (row as HTMLElement).dataset.id ?? '',
    date: Number((row as HTMLElement).dataset.date ?? 0),
    tags: JSON.parse((row as HTMLElement).dataset.tags ?? '[]') as string[],
  }));
  let rows = localRows;

  function filterRows(tag: string) {
    let visible = 0;
    for (const { row, tags } of rows) {
      row.hidden = Boolean(tag && !tags.includes(tag));
      if (!row.hidden) row.querySelector('.entry-number')!.textContent = String(++visible).padStart(2, '0');
    }
    if (list) list.hidden = !visible;
    if (empty) empty.hidden = Boolean(visible);
  }

  const updateTags = tagGroup && archiveTags(tagGroup, filterRows);

  return (entries: CatalogEntry[]) => {
    if (latestTemplate && slots.length) {
      const latest = [...localPreviews, ...entries.slice(0, slots.length).map((entry) => {
        const link = latestTemplate.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
        link.href = readerHref(entry.key);
        link.querySelector('[data-title]')!.prepend(document.createTextNode(entry.document.title));
        return { link, date: entry.document.date ?? 0, id: entry.id };
      })].sort(order);
      slots.forEach((slot, index) => {
        const preview = latest[index];
        slot.replaceChildren(...(preview ? [preview.link] : []));
      });
    }

    if (!list || !template) return;
    rows = [...localRows];
    for (const entry of entries) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      const { title, tags, date, description } = entry.document;
      row.querySelector('a')!.href = readerHref(entry.key);
      row.querySelector('.entry-label')!.textContent = tags[0] || 'Entry';
      displayNoteStatus(row, entry.document.noteStatus);
      row.querySelector('h2')!.textContent = title;
      const summary = row.querySelector('p')!;
      summary.textContent = description ?? '';
      summary.hidden = !description;
      if (date !== undefined) {
        const time = row.querySelector('time')!;
        const stamp = new Date(date);
        time.dateTime = stamp.toISOString();
        time.textContent = formatEntryDate(stamp);
        time.hidden = false;
      }
      rows.push({ row, id: entry.id, date: date ?? 0, tags });
    }
    rows.sort(order);
    filterRows(updateTags?.(rows.map(({ tags }) => tags)) ?? '');
    list.replaceChildren(...rows.map(({ row }) => row));
  };
}
