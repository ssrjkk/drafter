import { describe, it, expect } from 'vitest';
import { PROVIDER_MODELS, PROVIDER_INFO, getDefaultModelForProvider, getVisionProviders, getSelectableProviders } from '../data/api/types';
import type { AiProvider } from '../data/api/types';

describe('PROVIDER_MODELS', () => {
  it('contains all expected providers', () => {
    const providers = Object.keys(PROVIDER_MODELS) as AiProvider[];
    expect(providers).toContain('claude');
    expect(providers).toContain('groq');
    expect(providers).toContain('openai');
    expect(providers).toContain('gemini');
    expect(providers).toContain('openrouter');
    expect(providers).toContain('deepseek');
    expect(providers).toContain('together');
    expect(providers).toContain('novita');
    expect(providers).toContain('lepton');
  });

  it('each provider has at least one model', () => {
    for (const provider of getSelectableProviders()) {
      const models = PROVIDER_MODELS[provider];
      expect(models.length, `${provider} should have models`).toBeGreaterThan(0);
    }
  });

  it('each model has required fields', () => {
    for (const [provider, models] of Object.entries(PROVIDER_MODELS)) {
      for (const model of models) {
        expect(model.id, `${provider}/${model.id} needs id`).toBeTruthy();
        expect(model.name, `${provider}/${model.id} needs name`).toBeTruthy();
        expect(model.provider, `${provider}/${model.id} provider mismatch`).toBe(provider);
        expect(model.maxTokens, `${provider}/${model.id} needs maxTokens`).toBeGreaterThan(0);
        expect(typeof model.supportsVision, `${provider}/${model.id} needs supportsVision`).toBe('boolean');
      }
    }
  });

  it('exactly one model per provider is marked default', () => {
    for (const provider of getSelectableProviders()) {
      const models = PROVIDER_MODELS[provider];
      const defaults = models.filter(m => m.default);
      expect(defaults.length, `${provider} should have exactly 1 default model`).toBe(1);
    }
  });
});

describe('getDefaultModelForProvider', () => {
  it('returns default model for each provider', () => {
    for (const provider of getSelectableProviders()) {
      const model = getDefaultModelForProvider(provider);
      expect(model.default).toBe(true);
      expect(model.provider).toBe(provider);
    }
  });

  it('uses the verified Claude default', () => {
    const model = getDefaultModelForProvider('claude');
    expect(model.id).toBe('claude-sonnet-5-5');
  });

  it('throws for unknown provider', () => {
    expect(() => getDefaultModelForProvider('unknown' as AiProvider)).toThrow('No models defined');
  });
});

describe('getVisionProviders', () => {
  it('includes claude', () => {
    expect(getVisionProviders()).toContain('claude');
  });

  it('includes gemini', () => {
    expect(getVisionProviders()).toContain('gemini');
  });

  it('does not include groq (no vision models)', () => {
    expect(getVisionProviders()).not.toContain('groq');
  });

  it('only advertises image input for DeepSeek Flash, not V4 Pro', () => {
    expect(getVisionProviders()).toContain('deepseek');
    expect(PROVIDER_MODELS.deepseek.map(model => [model.id, model.supportsVision])).toEqual([['deepseek-flash', true], ['deepseek-v4-pro', false]]);
  });
});

describe('PROVIDER_INFO', () => {
  it('has entries for all providers', () => {
    const providers = Object.keys(PROVIDER_MODELS) as AiProvider[];
    for (const provider of providers) {
      const info = PROVIDER_INFO[provider];
      expect(info, `${provider} should have info`).toBeDefined();
      expect(info.name).toBeTruthy();
      if (provider !== 'lepton') expect(info.apiUrl).toMatch(/^https:\/\//);
      expect(info.docsUrl).toBeTruthy();
      expect(info.authType).toBeTruthy();
    }
  });
});

it('keeps the legacy Lepton provider ID for saved credentials, but never offers it for generation', () => {
  expect(PROVIDER_INFO.lepton).toBeDefined();
  expect(getSelectableProviders()).not.toContain('lepton');
  expect(getSelectableProviders()).toHaveLength(8);
  expect(PROVIDER_MODELS.lepton).toEqual([]);
  expect(() => getDefaultModelForProvider('lepton')).toThrow(/No models defined/);
});
