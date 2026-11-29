# Changelog

## Unreleased

- Chat models: the extension registers deAPI's chat models as the `deapi` model provider (OpenAI-compatible API, `https://oai.deapi.ai/v1`), read at startup from `GET /v1/models` with the account's prices, with a built-in fallback list. Thinking levels map to deAPI's `reasoning_effort`.

## 0.1.1

- README: the `X-Deapi-Source` header carries the package version (`pi/0.1.1`), not just `pi`.
- Releases go through npm trusted publishing with provenance.

## 0.1.0

- First release: registers deAPI's MCP server as `deapi` (API key from `DEAPI_API_KEY` or OAuth sign-in) and adds the `deapi` skill.
