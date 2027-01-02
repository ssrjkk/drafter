import { describe, expect, it, vi } from 'vitest';
import { readZipRequest } from '../workers/zipParser.worker';

const origin = 'https://fixture.invalid';
const request = { requestId: 1, data: new ArrayBuffer(8), filename: 'fixture.zip' };

describe('dedicated ZIP worker requests', () => {
  it('accepts empty dedicated-worker origin and explicit matching origin', () => {
    expect(readZipRequest({ origin: '', data: request }, origin)).toEqual(request);
    expect(readZipRequest({ origin, data: request }, origin)).toEqual(request);
  });

  it('rejects explicit nonmatching origin', () => {
    expect(readZipRequest({ origin: 'https://other.invalid', data: request }, origin)).toBeNull();
  });

  it.each([null, 'text', {}, { ...request, requestId: 0 }, { ...request, requestId: NaN },
    { ...request, requestId: 1.5 }, { ...request, data: 'zip' }, { ...request, filename: null }])('ignores malformed request %j', data => {
    expect(readZipRequest({ origin: '', data }, origin)).toBeNull();
  });

  it('does not replace a window message handler when imported outside a worker', async () => {
    const original = window.onmessage;
    const sentinel = vi.fn();
    window.onmessage = sentinel;
    try {
      vi.resetModules();
      await import('../workers/zipParser.worker');
      expect(window.onmessage).toBe(sentinel);
    } finally { window.onmessage = original; }
  });
});
