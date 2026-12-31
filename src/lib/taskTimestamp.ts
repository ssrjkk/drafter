/**
 * SQLite stores UTC task timestamps without a timezone suffix. Treat
 * timezone-less ISO and SQLite task timestamps as UTC when reading backups.
 */
function hasUnzonedTimestamp(value: string, sqliteOnly: boolean): boolean {
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(value.slice(0, 16))) return false;
  if (sqliteOnly && value[10] !== ' ') return false;
  if (value.length === 16) return !sqliteOnly;
  if (!/^:\d{2}$/.test(value.slice(16, 19))) return false;
  if (value.length === 19) return true;
  if (value[19] !== '.') return false;
  const fraction = value.slice(20);
  return fraction.length > 0 && !/\D/.test(fraction) && (!sqliteOnly || fraction.length <= 3);
}

export function isSqliteUtcTimestamp(value: string): boolean {
  return hasUnzonedTimestamp(value, true);
}

export function parseTaskTimestamp(value: string): number {
  return Date.parse(hasUnzonedTimestamp(value, false) ? value.replace(' ', 'T') + 'Z' : value);
}
