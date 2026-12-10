# Provider catalog — 2026-12-10

A shortlist for Drafter's existing browser text and screenshot workflows, not each vendor's full model inventory. Direct requests use user-supplied credentials, and may be blocked by account, region, or organization policy. Prices and model availability can change. No production keys were used to validate this update.

| Provider | Enabled IDs | Official basis |
|---|---|---|
| Claude | `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-opus-5-5`, `claude-fable-5-2` | [Model IDs, modalities and limits](https://platform.claude.com/docs/en/models/overview?trk=feed_main-feed-card_feed-article-content); [browser authentication and account restrictions](https://platform.claude.com/docs/en/manage-claude/authentication#requests-sent-from-a-browser) |
| OpenAI | `gpt-6.2-sol`, `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-astra` | [Model catalog](https://developers.openai.com/api/docs/models); [GPT-6.2 API compatibility](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra); [Chat Completions token limit field](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| Gemini | `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite` | [Model catalog](https://aistudio.google.com/docs/models); [OpenAI-compatible endpoint](https://aistudio.google.com/docs/openai); [pricing and quotas](https://ai.google.dev/gemini-api/docs/pricing) |
| Groq | `openai/gpt-oss-120b`, `openai/gpt-oss-20b` | [Production models and completion limits](https://console.groq.com/docs/models); [Chat Completions reference](https://console.groq.com/docs/api-reference) |
| OpenRouter | `openrouter/free`, `anthropic/claude-sonnet-5.5`, `google/gemini-4-hydrogen` | [Free router and quotas](https://openrouter.ai/collections/free-models); [Claude listing](https://openrouter.ai/anthropic/claude-sonnet-5.5); [Gemini listing](https://openrouter.ai/google/gemini-4-hydrogen) |
| DeepSeek | `deepseek-flash`, `deepseek-v4-pro` | [Model IDs, current versions, output caps and pricing](https://api-docs.deepseek.com/quick_start/pricing/); [Flash image format](https://api-docs.deepseek.com/guides/vision/) |
| Together AI | `Qwen/Qwen3.8-Flash`, `Qwen/Qwen4-Max`, `Qwen/Qwen3.5-9B` | [Serverless and vision catalogs](https://docs.together.ai/docs/serverless/models); [current endpoint](https://docs.together.ai/docs/inference/openai-compatibility) |
| Novita AI | `qwen/qwen4-max`, `qwen/qwen3.6-27b` | [Qwen4 Max](https://novita.ai/models/model-detail/qwen-qwen4-max); [Qwen3.6 27B vision](https://novita.ai/models/model-detail/qwen-qwen3.6-27b); [current REST endpoint](https://blogs.novita.ai/typingmind-novita-ai-integration/) |

- OpenAI and Groq use `max_completion_tokens`; the maintained Claude, Gemini, DeepSeek, Together and Novita paths keep their documented limit format. Per-request budgets remain deliberately below provider model limits. For routed or less explicitly specified models, catalog values are conservative app budgets, not advertised provider maxima.
- OpenRouter's free router requires an API key, has quotas, and may pick different models on each request. Drafter offers it for text only; use a fixed vision model above for screenshots.
- The old Lepton service is not selectable. [NVIDIA documents workspace/deployment endpoints](https://docs.nvidia.com/dgx-cloud/lepton/get-started/endpoint/index.html), not a verified drop-in for the retired/shared integration. Drafter keeps the provider identifier so existing encrypted vault data is not deleted or sent elsewhere.
