/**
 * Dependency injection context for use cases
 * @module UseCasesContext
 * @author ssrjkk
 */

import React, { createContext, useContext, useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { UnifiedAiService, createUnifiedAiService, type AiProvider, getDefaultModelForProvider } from '../../data/api';
import { RateLimiter } from '../../lib/rateLimiter';
import { SECURITY_CONFIG } from '../../config';

interface UseCasesContext {
  aiService: UnifiedAiService;
  currentProvider: AiProvider;
  setCurrentProvider: (provider: AiProvider) => void;
  apiKeys: Record<AiProvider, string>;
  setApiKey: (provider: AiProvider, key: string) => void;
  currentModel: string;
  setCurrentModel: (model: string) => void;
}

const UseCasesContext = createContext<UseCasesContext | null>(null);

interface UseCasesProviderProps {
  children: React.ReactNode;
}

export function UseCasesProvider({ children }: UseCasesProviderProps) {
  const [aiService] = useState<UnifiedAiService>(() => createUnifiedAiService());
  const [currentProvider, setCurrentProvider] = useState<AiProvider>('claude');
  const [apiKeys, setApiKeys] = useState<Record<AiProvider, string>>({
    claude: '',
    groq: '',
    openai: '',
    gemini: '',
    openrouter: '',
    deepseek: '',
    together: '',
    novita: '',
    lepton: '',
  });
  const [currentModel, setCurrentModel] = useState<string>(getDefaultModelForProvider('claude').id);

  const handleSetApiKey = useCallback((provider: AiProvider, key: string) => {
    setApiKeys(prev => ({ ...prev, [provider]: key }));
    if (provider === currentProvider) {
      aiService.setApiKey(key);
    }
  }, [aiService, currentProvider]);

  const handleSetCurrentProvider = useCallback((provider: AiProvider) => {
    setCurrentProvider(provider);
    aiService.setProvider(provider, apiKeys[provider]);
    setCurrentModel(getDefaultModelForProvider(provider).id);
  }, [aiService, apiKeys]);

  const handleSetCurrentModel = useCallback((model: string) => {
    setCurrentModel(model);
    aiService.setModel(model);
  }, [aiService]);

  useEffect(() => {
    RateLimiter.init(SECURITY_CONFIG);
  }, []);

  const contextValue = useMemo(() => ({
    aiService,
    currentProvider,
    setCurrentProvider: handleSetCurrentProvider,
    apiKeys,
    setApiKey: handleSetApiKey,
    currentModel,
    setCurrentModel: handleSetCurrentModel,
  }), [
    aiService, currentProvider, handleSetCurrentProvider, apiKeys, handleSetApiKey,
    currentModel, handleSetCurrentModel,
  ]);

  return React.createElement(
    UseCasesContext.Provider,
    { value: contextValue },
    children
  );
}

export function useUseCases() {
  const context = useContext(UseCasesContext);
  if (!context) {
    throw new Error('useUseCases must be used within UseCasesProvider');
  }
  return context;
}

export interface RetryInfo {
  attempt: number;
  delay: number;
  error: string;
  isRetrying: boolean;
}

export function useClaudeApi() {
  const { aiService, currentProvider, apiKeys } = useUseCases();
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimitInfo, setRateLimitInfo] = useState({ remaining: 10, resetIn: 0 });
  const [retryInfo, setRetryInfo] = useState<RetryInfo | null>(null);

  const execute = useCallback(async (options: {
    apiKey?: string;
    systemPrompt: string;
    userMessage: string;
    screenshotBase64?: string | null;
    onChunk?: (text: string) => void;
    taskType?: string;
    maxRetries?: number;
  }) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setError(null);
    setRetryInfo(null);

    const apiKey = options.apiKey || apiKeys[currentProvider];
    if (!apiKey) {
      if (abortControllerRef.current === controller) setIsLoading(false);
      return { success: false, error: `${currentProvider} API key is required` };
    }

    aiService.setApiKey(apiKey);

    let result;
    try {
      result = await aiService.executeWithRetry({
        ...options,
        signal: controller.signal,
        onRetryAttempt: (attempt, delay, err) => {
          if (abortControllerRef.current === controller) {
            setRetryInfo({ attempt, delay, error: err, isRetrying: true });
          }
        },
        onChunk: options.onChunk,
      });
    } catch (err) {
      if (abortControllerRef.current !== controller) return { success: false, error: 'Superseded' };
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      setIsLoading(false);
      setRetryInfo(null);
      return { success: false, error: errorMsg };
    }

    if (abortControllerRef.current !== controller) return { success: false, error: 'Superseded' };
    setIsLoading(false);
    setRetryInfo(null);

    if (!result.success && result.error) {
      setError(result.error);
    }

    setRateLimitInfo({
      remaining: RateLimiter.getRemaining(),
      resetIn: RateLimiter.getResetTime()
    });

    return result;
  }, [aiService, currentProvider, apiKeys]);

  const abort = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setRateLimitInfo({
        remaining: RateLimiter.getRemaining(),
        resetIn: RateLimiter.getResetTime()
      });
    }, 1000);
    return () => {
      clearInterval(interval);
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  return { execute, abort, isLoading, error, setError, rateLimitInfo, retryInfo };
}
