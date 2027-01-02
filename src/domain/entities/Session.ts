/**
 * Session entity
 * @module Session
 * @author ssrjkk
 */

export interface Session {
  /** Persisted task row identity; optional for legacy callers. */
  id?: number;
  task_type: string;
  context: string;
  output: string;
  created_at: string;
}

export function mapRowToSession(row: Record<string, unknown>): Session {
  const id = typeof row.id === 'number' && Number.isSafeInteger(row.id) && row.id > 0 ? row.id : undefined;
  return {
    ...(id === undefined ? {} : { id }),
    task_type: String(row.task_type || ''),
    context: row.context != null ? String(row.context) : '',
    output: row.output != null ? String(row.output) : '',
    created_at: String(row.created_at || ''),
  };
}
