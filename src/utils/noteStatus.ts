const labels = {
  verified: 'Verified',
  reference: 'Reference',
  experimental: 'Experimental',
  scratchpad: 'Scratchpad',
  deprecated: 'Deprecated',
} as const;

export type NoteStatus = keyof typeof labels;

export function normalizeNoteStatus(value: unknown): NoteStatus | undefined {
  return typeof value === 'string' && Object.hasOwn(labels, value) ? value as NoteStatus : undefined;
}

export function noteStatusLabel(value: unknown) {
  const status = normalizeNoteStatus(value);
  return status ? labels[status] : '';
}

export function displayNoteStatus(container: HTMLElement, value: unknown) {
  const indicator = container.querySelector<HTMLElement>('[data-note-status]');
  if (!indicator) return;
  const label = noteStatusLabel(value);
  indicator.textContent = label;
  indicator.hidden = !label;
}
