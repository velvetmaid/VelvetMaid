import { ARCHIVES } from '../consts';
import { displayNoteStatus } from '../utils/noteStatus';
import type { CatalogEntry } from './catalog';
import { readerHref } from './readerRoutes';

function order(a: { date: number; id: string }, b: { date: number; id: string }) {
  return b.date - a.date || a.id.localeCompare(b.id);
}

export function siteViews() {
  const latestTemplate = document.querySelector<HTMLTemplateElement>('#runtime-latest-entry');
  const latest = Array.from(document.querySelectorAll<HTMLElement>('[data-latest]'), (slot) => ({
    slot,
    local: slot.firstElementChild,
  }));
  const list = document.querySelector<HTMLElement>('[data-runtime-archive]');
  const template = document.querySelector<HTMLTemplateElement>('#runtime-archive-entry');
  const empty = document.getElementById('archive-empty');
  const localRows = Array.from(list?.children ?? [], (row) => ({
    row: row as HTMLElement,
    id: (row as HTMLElement).dataset.id ?? '',
    date: Number((row as HTMLElement).dataset.date ?? 0),
  }));

  return (entries: CatalogEntry[]) => {
    for (const { slot, local } of latest) {
      const entry = entries.find(({ collection }) => collection === slot.dataset.latest);
      const newer = entry && (!local || order(
        { date: entry.document.date ?? 0, id: entry.id },
        { date: Number(slot.dataset.date ?? 0), id: slot.dataset.id ?? '' },
      ) < 0);
      if (!newer || !entry || !latestTemplate) {
        slot.replaceChildren(...(local ? [local] : []));
        continue;
      }
      const link = latestTemplate.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
      link.href = readerHref(entry.key);
      link.querySelector('[data-title]')!.prepend(document.createTextNode(entry.document.title));
      if (entry.collection === 'notes') displayNoteStatus(link, entry.document.noteStatus);
      slot.replaceChildren(link);
    }

    if (!list || !template) return;
    const rows = [...localRows];
    for (const entry of entries) {
      if (entry.collection !== list.dataset.runtimeArchive) continue;
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      const { title, tags, date, description } = entry.document;
      row.querySelector('a')!.href = readerHref(entry.key);
      row.querySelector('.entry-label')!.textContent = tags[0] ?? ARCHIVES[entry.collection].entryLabel;
      if (entry.collection === 'notes') displayNoteStatus(row, entry.document.noteStatus);
      row.querySelector('h2')!.textContent = title;
      const summary = row.querySelector('p')!;
      summary.textContent = description ?? '';
      summary.hidden = !description;
      if (date !== undefined) {
        const time = row.querySelector('time')!;
        const stamp = new Date(date);
        time.dateTime = stamp.toISOString();
        time.textContent = stamp.toLocaleDateString('en-us', {
          year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
        });
        time.hidden = false;
      }
      rows.push({ row, id: entry.id, date: date ?? 0 });
    }
    rows.sort(order);
    list.replaceChildren(...rows.map(({ row }, i) => {
      row.querySelector('.entry-number')!.textContent = String(i + 1).padStart(2, '0');
      return row;
    }));
    list.hidden = !rows.length;
    if (empty) empty.hidden = !!rows.length;
  };
}
