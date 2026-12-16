# Changelog

## Unreleased

- Chat models: the built-in fallback list has the nine models added in December 2026 (`hy4-flash`, `hy4`, `deepseek-v4.1-flash-1017`, `glm-5.4`, `qwen4-max`, `kimi-k3.1-pro`, `minimax-m3.1-flash`, `mimo-v2.6-flash`, `minimax-m4`) and no longer has `hy3`, which deAPI retires on 30 December 2026 (use `hy4-flash`). Thinking levels follow each model: the four models that take no `none` send no value for Off.

## 0.2.1

- Skill: fast transcription (`audio_transcription_sync`) is now available to all accounts; the limited-availability note was removed. Longer audio still goes to `audio_transcription`.

## 0.2.0

- Chat models: the extension registers deAPI's chat models as the `deapi` model provider (OpenAI-compatible API, `https://oai.deapi.ai/v1`), read at startup from `GET /v1/models` with the account's prices, with a built-in fallback list. Thinking levels map to deAPI's `reasoning_effort`.
- Skill: fast transcription of short audio clips that need their text right away goes to `audio_transcription_sync` (price: `audio_transcription_sync_price`). Longer audio, and accounts without access, use `audio_transcription`.
- Skill: web search (`web_search`) and reading known pages (`web_contents`), with their price tools. Web search is in limited availability; accounts without access get a 404.

## 0.1.1

- README: the `X-Deapi-Source` header carries the package version (`pi/0.1.1`), not just `pi`.
- Releases go through npm trusted publishing with provenance.

## 0.1.0

- First release: registers deAPI's MCP server as `deapi` (API key from `DEAPI_API_KEY` or OAuth sign-in) and adds the `deapi` skill.
