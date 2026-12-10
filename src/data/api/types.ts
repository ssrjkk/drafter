import type { AiProvider } from '../../config/security';
export type { AiProvider };

export interface ApiConfig {
  baseUrl: string;
  model: string;
  maxTokens: number;
  anthropicVersion?: string;
  provider: AiProvider;
}

export interface ApiRequest {
  apiKey: string;
  systemPrompt: string;
  userMessage: string;
  maxTokens: number;
  model: string;
}

export interface StreamingMessage {
  type: 'content_block_delta' | 'message_delta' | 'message_start' | 'message_stop';
  delta?: { text?: string; type?: string };
  usage?: { output_tokens: number };
}

export interface ApiResult {
  success: boolean;
  output?: string;
  error?: string;
  usage?: { outputTokens?: number; inputTokens?: number };
}

export interface ExecuteOptions {
  systemPrompt: string;
  userMessage: string;
  screenshotBase64?: string | null;
  signal?: AbortSignal;
  taskType?: string;
  onChunk?: (text: string) => void;
}

export interface RateLimitInfo {
  remaining: number;
  resetIn: number;
}

export interface ClaudeContentBlock {
  type: 'text' | 'image';
  source?: {
    type: 'base64' | 'url';
    media_type: string;
    data: string;
  };
  text?: string;
}

export interface AiModel {
  id: string;
  name: string;
  provider: AiProvider;
  maxTokens: number;
  supportsVision: boolean;
  free?: boolean;
  default?: boolean;
  description?: string;
}

export function getModelInfo(provider: AiProvider, modelId: string): AiModel | undefined {
  return PROVIDER_MODELS[provider]?.find(m => m.id === modelId);
}

export function getDefaultModelForProvider(provider: AiProvider): AiModel {
  const models = PROVIDER_MODELS[provider];
  if (!models || models.length === 0) {
    throw new Error(`No models defined for provider: ${provider}`);
  }
  return models.find(m => m.default) ?? models[0]!;
}

export function getVisionProviders(): AiProvider[] {
  return (Object.keys(PROVIDER_MODELS).filter((k): k is AiProvider => k in PROVIDER_MODELS)).filter(p =>
    PROVIDER_MODELS[p].some(m => m.supportsVision)
  );
}

/** Verified public API shortlist, 2026-12-10. See docs/provider-catalog.md. */
export const PROVIDER_MODELS: Record<AiProvider, AiModel[]> = {
  claude: [
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', provider: 'claude', maxTokens: 128000, supportsVision: true, default: true },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', provider: 'claude', maxTokens: 128000, supportsVision: true },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', provider: 'claude', maxTokens: 128000, supportsVision: true },
    { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', provider: 'claude', maxTokens: 128000, supportsVision: true },
  ],
  openai: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', provider: 'openai', maxTokens: 128000, supportsVision: true, default: true },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'openai', maxTokens: 128000, supportsVision: true },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', provider: 'openai', maxTokens: 128000, supportsVision: true },
    { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra', provider: 'openai', maxTokens: 128000, supportsVision: true },
  ],
  gemini: [
    { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', provider: 'gemini', maxTokens: 65536, supportsVision: true, default: true },
    { id: 'gemini-4-neon', name: 'Gemini 4 Neon', provider: 'gemini', maxTokens: 65536, supportsVision: true },
    { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', provider: 'gemini', maxTokens: 65536, supportsVision: true },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', provider: 'gemini', maxTokens: 65536, supportsVision: true },
  ],
  groq: [
    { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', provider: 'groq', maxTokens: 65536, supportsVision: false, default: true },
    { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', provider: 'groq', maxTokens: 65536, supportsVision: false },
  ],
  openrouter: [
    { id: 'openrouter/free', name: 'Free Models Router', provider: 'openrouter', maxTokens: 8192, supportsVision: false, default: true, free: true },
    { id: 'anthropic/claude-sonnet-5.5', name: 'Claude Sonnet 5.5', provider: 'openrouter', maxTokens: 8192, supportsVision: true },
    { id: 'google/gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', provider: 'openrouter', maxTokens: 8192, supportsVision: true },
  ],
  deepseek: [
    { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash', provider: 'deepseek', maxTokens: 384000, supportsVision: true, default: true },
    { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', provider: 'deepseek', maxTokens: 384000, supportsVision: false },
  ],
  together: [
    { id: 'Qwen/Qwen3.8-Flash', name: 'Qwen3.8 Flash', provider: 'together', maxTokens: 8192, supportsVision: false, default: true },
    { id: 'Qwen/Qwen4-Max', name: 'Qwen4 Max', provider: 'together', maxTokens: 8192, supportsVision: true },
    { id: 'Qwen/Qwen3.5-9B', name: 'Qwen3.5 9B', provider: 'together', maxTokens: 8192, supportsVision: true },
  ],
  novita: [
    { id: 'qwen/qwen4-max', name: 'Qwen4 Max', provider: 'novita', maxTokens: 131072, supportsVision: true, default: true },
    { id: 'qwen/qwen3.6-27b', name: 'Qwen3.6 27B', provider: 'novita', maxTokens: 8192, supportsVision: true },
  ],
  // Existing vault entries remain readable, but NVIDIA documents workspace endpoints,
  // not a drop-in replacement for the old shared Lepton hostname.
  lepton: [],
};

export const PROVIDER_INFO: Record<AiProvider, { name: string; apiUrl: string; docsUrl: string; authType: string }> = {
  claude: { name: 'Claude (Anthropic)', apiUrl: 'https://api.anthropic.com/v1/messages', docsUrl: 'https://platform.claude.com/docs/en/models/overview', authType: 'x-api-key' },
  openai: { name: 'OpenAI', apiUrl: 'https://api.openai.com/v1/chat/completions', docsUrl: 'https://developers.openai.com/api/docs/models', authType: 'bearer' },
  gemini: { name: 'Google Gemini', apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', docsUrl: 'https://aistudio.google.com/docs/models', authType: 'bearer' },
  groq: { name: 'Groq', apiUrl: 'https://api.groq.com/openai/v1/chat/completions', docsUrl: 'https://console.groq.com/docs/models', authType: 'bearer' },
  openrouter: { name: 'OpenRouter', apiUrl: 'https://openrouter.ai/api/v1/chat/completions', docsUrl: 'https://openrouter.ai/models', authType: 'bearer' },
  deepseek: { name: 'DeepSeek', apiUrl: 'https://api.deepseek.com/chat/completions', docsUrl: 'https://api-docs.deepseek.com/quick_start/pricing/', authType: 'bearer' },
  together: { name: 'Together AI', apiUrl: 'https://api.together.ai/v1/chat/completions', docsUrl: 'https://docs.together.ai/docs/serverless/models', authType: 'bearer' },
  novita: { name: 'Novita AI', apiUrl: 'https://api.novita.ai/openai/v1/chat/completions', docsUrl: 'https://novita.ai/models?type=chat', authType: 'bearer' },
  lepton: { name: 'Lepton AI', apiUrl: '', docsUrl: 'https://docs.nvidia.com/dgx-cloud/lepton/get-started/endpoint/index.html', authType: 'bearer' },
};

export function getSelectableProviders(): AiProvider[] {
  return (Object.keys(PROVIDER_INFO) as AiProvider[]).filter(provider => PROVIDER_MODELS[provider].length > 0);
}

export function getDefaultApiUrl(provider: AiProvider): string {
  const endpoint = PROVIDER_INFO[provider].apiUrl;
  if (!endpoint) throw new Error(`No verified API endpoint for provider: ${provider}`);
  return endpoint;
}
