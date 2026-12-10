/**
 * API key configuration modal
 * @module ApiKeyModal
 * @author ssrjkk
 */

import { useState } from 'react';
import { validateApiKey } from '../../lib';
import { hasLegacyUnboundKey, removeProviderCredential, saveProviderCredential } from '../../lib/providerCredentials';
import { keyManager } from '../../lib/keyManagement';
import { useAppStore } from '../../store/useAppStore';
import { PROVIDER_INFO, type AiProvider } from '../../data/api/types';
import { Modal } from '../ui';
import { MasterPasswordModal } from './MasterPasswordModal';
import { ErrorService } from '../../lib/errorService';
import { ErrorCode } from '../../lib/constants';
import { t } from '../../lib/i18n';

interface ApiKeyModalProps {
  onClose: () => void;
}

export function ApiKeyModal({ onClose }: ApiKeyModalProps) {
  const currentProvider = useAppStore((state) => state.provider);
  const setProvider = useAppStore((state) => state.setProvider);
  const setProviderKey = useAppStore((state) => state.setProviderKey);
  const [provider, chooseProvider] = useState(currentProvider);
  const registered = useAppStore((state) => !!state.apiKeys[provider]);
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [legacy] = useState(hasLegacyUnboundKey);
  const [settingUpVault, setSettingUpVault] = useState(false);
  const vaultReady = keyManager.isReady();
  const providerInfo = PROVIDER_INFO[provider];

  const handleSave = async () => {
    if (saving || !key.trim()) return;
    const value = key.trim();
    if (!validateApiKey(value, provider).valid) {
      setError(t('apiKey.invalidFormat'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (vaultReady) await saveProviderCredential(provider, value);
      setProviderKey(provider, value);
      setProvider(provider);
      onClose();
    } catch (err) {
      ErrorService.reportAsync(ErrorCode.API_KEY_INVALID, err);
      setError(t('apiKey.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = () => {
    if (saving) return;
    try {
      if (vaultReady) removeProviderCredential(provider);
      setProviderKey(provider, '');
      setKey('');
      setError('');
    } catch {
      setError(t('apiKey.removeFailed'));
    }
  };

  if (settingUpVault) {
    return <MasterPasswordModal
      onSuccess={() => setSettingUpVault(false)}
      onCancel={() => setSettingUpVault(false)}
    />;
  }

  return (
    <Modal isOpen={true} onClose={onClose} title={t('apiKey.title', { provider: providerInfo.name })}>
      <label className="mb-3 block text-sm">
        <span className="mb-1 block">{t('provider.provider')}</span>
        <select
          value={provider}
          onChange={(event) => {
            chooseProvider(event.target.value as AiProvider);
            setKey('');
            setError('');
          }}
          aria-label={t('apiKey.connectionProvider')}
          disabled={saving}
          className="w-full rounded-lg border border-gray-300 bg-white p-2 text-gray-900 dark:border-white/20 dark:bg-slate-900 dark:text-gray-100"
        >
          {(Object.keys(PROVIDER_INFO) as AiProvider[]).map(id => <option value={id} key={id}>{PROVIDER_INFO[id].name}</option>)}
        </select>
      </label>
      {legacy && !registered && <p className="mb-3 text-sm text-amber-700 dark:text-amber-300">{t('apiKey.legacyReconnect')}</p>}
      {!vaultReady && <div className="mb-3 text-sm text-gray-700 dark:text-gray-300">
        <p>{t('apiKey.sessionOnly')}</p>
        <button type="button" onClick={() => setSettingUpVault(true)} className="mt-1 text-teal-700 underline dark:text-teal-300">
          {t('apiKey.enableVault')}
        </button>
      </div>}
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
        {providerInfo.free ? t('apiKey.freeTier') : t('apiKey.paid')} · {t('apiKey.getKeyAt')}{' '}
        <a
          href={providerInfo.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-purple-600 dark:text-purple-400 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
        >
          {new URL(providerInfo.docsUrl).hostname}
        </a>
      </p>
      <input
        type="password"
        value={key}
        onChange={(e) => { setKey(e.target.value); setError(''); }}
        autoComplete="new-password"
        disabled={saving}
        onKeyDown={(e) => e.key === 'Enter' && handleSave()}
        placeholder={t('apiKey.placeholder')}
        aria-label={t('apiKey.label')}
        autoFocus
        className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 focus:border-purple-500 transition-colors"
      />
      {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {registered && (
        <button type="button" disabled={saving} onClick={handleRemove} className="mt-3 text-sm text-red-700 underline dark:text-red-300">
          {t('apiKey.remove')}
        </button>
      )}
      <div className="flex gap-3 mt-4">
        <button
          onClick={onClose}
          disabled={saving}
          className="flex-1 px-4 py-2 bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-white/10 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          {t('common.cancel')}
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !key.trim()}
          className="flex-1 px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
        >
          {saving ? t('apiKey.saving') : t('common.save')}
        </button>
      </div>
    </Modal>
  );
}
