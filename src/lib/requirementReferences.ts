export interface RequirementReference {
  id: string;
  line: string;
  start: number;
  end: number;
}

// Only explicit, unique IDs at the beginning of a requirement line count.
// The offsets match a textarea's LF-normalized UTF-16 value.
export function indexRequirementReferences(source: string): ReadonlyMap<string, RequirementReference> {
  const references = new Map<string, RequirementReference>();
  const duplicates = new Set<string>();
  let offset = 0;
  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    const text = line.trim().replace(/^[-*]\s+/, '');
    const separator = text.indexOf(':');
    const candidate = separator < 0 ? '' : text.slice(0, separator).trim();
    const match = text.slice(separator + 1).trim() ? /^(R\d{1,9})$/i.exec(candidate) : null;
    const id = match?.[1]?.toUpperCase();
    if (id) {
      if (references.has(id) || duplicates.has(id)) {
        duplicates.add(id);
        references.delete(id);
      } else {
        references.set(id, { id, line: line.trim(), start: offset, end: offset + line.length });
      }
    }
    offset += line.length + 1;
  }
  return references;
}

export function resolveRequirementReference(value: string | undefined, references: ReadonlyMap<string, RequirementReference>) {
  const key = value?.trim().toUpperCase();
  return key && /^R\d{1,9}$/.test(key) ? references.get(key) : undefined;
}
