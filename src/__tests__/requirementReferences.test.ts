import { describe, expect, it } from 'vitest';
import { indexRequirementReferences, resolveRequirementReference } from '../lib/requirementReferences';

describe('requirement references', () => {
  it('uses the exact, unique ID and LF-normalized textarea offsets', () => {
    const raw = '🧪 Сценарий\r\n- R2: Перенос недоступен\r\nR20: Другой пункт';
    const index = indexRequirementReferences(raw);
    const match = resolveRequirementReference(' r2 ', index);
    expect(match?.id).toBe('R2');
    expect(raw.replace(/\r\n/g, '\n').slice(match?.start, match?.end)).toBe('- R2: Перенос недоступен');
    expect(resolveRequirementReference('R20', index)?.line).toBe('R20: Другой пункт');
  });
  it('does not guess from duplicate, empty, partial or bundled IDs', () => {
    const index = indexRequirementReferences('R1: first\nr1: second\nR3: \nText mentions R4: other\nR5: valid');
    for (const id of ['R1', 'R3', 'R4', 'R', 'R1, R5', 'R5.']) {
      expect(resolveRequirementReference(id, index)).toBeUndefined();
    }
    expect(resolveRequirementReference('R5', index)?.line).toBe('R5: valid');
  });
});
