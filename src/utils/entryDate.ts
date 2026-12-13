const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
});

export function formatEntryDate(date: number | Date) {
  return dateFormatter.format(date);
}
