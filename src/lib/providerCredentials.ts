/**
 * New stored credentials contain their provider identity inside the vault.
 * The unbound legacy slot is deliberately never read as a connection.
 */
import { keyManager } from './keyManagement';
import { STORAGE_KEYS } from './constants';
import { validateApiKey } from './utils';
import { PROVIDER_INFO, type AiProvider } from '../data/api/types';

const slot = (provider: AiProvider) => `drafter-provider-credential-v1:${provider}`;

export function hasLegacyUnboundKey(): boolean {
  try { return localStorage.getItem(STORAGE_KEYS.apiKey) !== null; }
  catch { return false; }
}

export async function saveProviderCredential(provider: AiProvider, key: string): Promise<void> {
  if (!keyManager.isReady()) throw new Error('Credential vault is not unlocked');
  const encrypted = await keyManager.encryptApiKey(JSON.stringify({ provider, key }));
  localStorage.setItem(slot(provider), encrypted);
}

export function removeProviderCredential(provider: AiProvider): void {
  localStorage.removeItem(slot(provider));
}

export async function loadProviderCredentials(
  onUnreadable: () => void,
): Promise<Partial<Record<AiProvider, string>>> {
  if (!keyManager.isReady()) return {};
  const pairs = await Promise.all((Object.keys(PROVIDER_INFO) as AiProvider[]).map(async (provider) => {
    try {
      const encrypted = localStorage.getItem(slot(provider));
      if (!encrypted) return null;
      const record: unknown = JSON.parse(await keyManager.decryptApiKey(encrypted));
      if (!record || typeof record !== 'object' || !('provider' in record) || record.provider !== provider
          || !('key' in record) || typeof record.key !== 'string' || !validateApiKey(record.key, provider).valid) {
        throw new Error('Invalid stored provider connection');
      }
      return [provider, record.key] as const;
    } catch {
      onUnreadable();
      return null;
    }
  }));
  return Object.fromEntries(pairs.filter(pair => pair !== null));
}
