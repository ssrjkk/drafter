import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../store/useAppStore';
import { buildPrompt } from '../config/prompts';
import { hasLegacyUnboundKey, loadProviderCredentials, removeProviderCredential, saveProviderCredential } from '../lib/providerCredentials';
import { STORAGE_KEYS } from '../lib/constants';

const vault = vi.hoisted(() => ({
  isReady: vi.fn(() => true),
  encryptApiKey: vi.fn(async (value: string) => btoa(value)),
  decryptApiKey: vi.fn(async (value: string) => atob(value)),
}));
vi.mock('../lib/keyManagement', () => ({ keyManager: vault }));

describe('provider connections', () => {
  const groq = 'gsk_unit_placeholder_0123456789';
  const openai = 'sk-unit-placeholder-0123456789';
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState(useAppStore.getInitialState());
    vault.isReady.mockReturnValue(true);
  });

  it('atomically clears and restores the active key when changing providers', () => {
    const app = useAppStore.getState();
    app.setProvider('groq');
    app.setProviderKey('groq', groq);
    expect(useAppStore.getState()).toMatchObject({ provider: 'groq', apiKey: groq, apiKeyValid: true });
    app.setProvider('openai');
    expect(useAppStore.getState()).toMatchObject({ provider: 'openai', apiKey: '', apiKeyValid: false });
    app.setProviderKey('openai', openai);
    expect(useAppStore.getState()).toMatchObject({ provider: 'openai', apiKey: openai, apiKeyValid: true });
    app.setProvider('groq');
    expect(useAppStore.getState()).toMatchObject({ provider: 'groq', apiKey: groq, apiKeyValid: true });
    app.setProviderKey('groq', '');
    expect(useAppStore.getState()).toMatchObject({ apiKey: '', apiKeyValid: false, apiKeys: { openai } });
  });

  it('loads and removes vault entries independently and never treats a legacy key as a connection', async () => {
    localStorage.setItem(STORAGE_KEYS.apiKey, 'old-unbound-slot');
    expect(hasLegacyUnboundKey()).toBe(true);
    expect(await loadProviderCredentials(vi.fn())).toEqual({});
    await saveProviderCredential('groq', groq);
    await saveProviderCredential('openai', openai);
    expect(await loadProviderCredentials(vi.fn())).toEqual({ groq, openai });
    removeProviderCredential('openai');
    expect(await loadProviderCredentials(vi.fn())).toEqual({ groq });
    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBe('old-unbound-slot');
  });

  it('refuses to persist a credential outside the unlocked vault', async () => {
    vault.isReady.mockReturnValue(false);
    await expect(saveProviderCredential('groq', groq)).rejects.toThrow(/vault/i);
    expect(localStorage.length).toBe(0);
  });
});

it('keeps special substitution characters and code literal in task input', () => {
  const input = "x: $&; `$\``; $'; $$; {context}; проверка";
  expect(buildPrompt('test_cases', input).user).toContain(input);
});
