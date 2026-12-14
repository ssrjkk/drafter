# Drafter — QA team evaluation / Пилот для QA-команды

[Live demo / Демо](https://ssrjkk.github.io/drafter/) · [Source / Код](https://github.com/ssrjkk/drafter)

## 1. Try without an API key / Начните без ключа

Open the demo in a current desktop browser. Use the requirements comparison tool and its built-in example. Compare by explicit requirement IDs, review changes and record QA notes. Repeat with plain text comparison. No AI provider is required for these comparison modes.

Use the following synthetic versions instead of customer data:

Version A:
```
REQ-01: A registered user can sign in with a valid password.
REQ-02: The reset link expires after 30 minutes.
REQ-03: Five unsuccessful sign-in attempts temporarily lock the account.
```

Version B:
```
REQ-01: A registered user can sign in with a valid password.
REQ-02: The reset link expires after 15 minutes.
REQ-04: The reset link can be used only once.
```

Expected review: REQ-01 unchanged, REQ-02 modified, REQ-03 removed, REQ-04 added. A human reviewer should flag removal of the lockout requirement and add tests for the new expiry and one-time use.

## 2. Data handling / Работа с данными

- Use synthetic or explicitly approved and redacted requirements first. Never paste credentials, customer records or proprietary code without authorization.
- Local comparison does not send text to an AI provider. Browser-local storage is not a team backup or a guarantee of isolation from other users of the same browser profile.
- AI generation sends the task and supported attachments to the chosen provider. Review the provider terms, retention, costs and company policy before using it. Do not assume every provider is free.
- Use individual browser profiles and separate test keys if the team opts into generation. Do not share keys or export confidential material.

## 3. Evaluate / Оцените результат

Suggested evaluation: 2–3 reviewers, 5–10 representative requirement pairs, one week. This is a proposed pilot protocol, not an existing customer result.

Record baseline manual review time and tool-assisted time, changed requirements correctly found, missed changes, false positives and the time spent correcting output. Have a second reviewer adjudicate disagreements. Keep source data and individual results internal. Do not publish efficiency claims unless measured.

Success is agreed with the team before the pilot: correct results on the synthetic fixture, no unauthorized external data transfer, and a useful reduction in review effort without lower quality. AI-generated artifacts need human review.

The current browser application is not a hosted multi-tenant collaboration service. No paid subscription, centralized team workspace, enterprise SSO or automated compliance guarantee is implied.

## 4. Feedback / Обратная связь

For reproducible bugs, use [GitHub issues](https://github.com/ssrjkk/drafter/issues) and provide sanitized examples only. For an assisted evaluation or a project-specific integration, contact [ssrjkk](https://t.me/ssrjkk). Scope and any fees are agreed separately.
