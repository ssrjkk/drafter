/**
 * SQLite stores UTC task timestamps without a timezone suffix. Treat
 * timezone-less ISO and SQLite task timestamps as UTC when reading backups.
 */
export function parseTaskTimestamp(value: string): number {
  const timezoneLess = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value);
  return Date.parse(timezoneLess ? value.replace(' ', 'T') + 'Z' : value);
}
