/**
 * Provider and model selection dropdowns
 * @module ProviderModelSelector
 * @author ssrjkk
 */

import { memo } from 'react';
import { PROVIDER_INFO, PROVIDER_MODELS, getSelectableProviders, type AiProvider } from '../../data/api/types';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../lib/i18n';

export const ProviderModelSelector = memo(function ProviderModelSelector() {
  const provider = useAppStore((s) => s.provider);
  const setProvider = useAppStore((s) => s.setProvider);
  const model = useAppStore((s) => s.model);
  const loading = useAppStore((s) => s.isLoading);
  const setModel = useAppStore((s) => s.setModel);

  const providers = getSelectableProviders();
  const models = PROVIDER_MODELS[provider] || [];

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <select
        value={provider}
        onChange={(e) => setProvider(e.target.value as AiProvider)}
        disabled={loading}
        className="workspace-field min-w-0 max-w-full"
        aria-label={t('provider.provider')}
      >
        {providers.map((p) => (
          <option key={p} value={p}>
            {PROVIDER_INFO[p].name}
          </option>
        ))}
      </select>
      <select
        value={model}
        onChange={(e) => setModel(e.target.value)}
        disabled={loading}
        className="workspace-field min-w-0 max-w-full"
        aria-label={t('provider.model')}
      >
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
            {m.free ? ` (${t('provider.free')})` : ''}
          </option>
        ))}
      </select>
    </div>
  );
});
