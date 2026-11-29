# Changelog

## Unreleased

- Skill: fast transcription of short audio clips that need their text right away goes to `audio_transcription_sync` (price: `audio_transcription_sync_price`). Longer audio, and accounts without access, use `audio_transcription`.
- Skill: web search (`web_search`) and reading known pages (`web_contents`), with their price tools. Web search is in limited availability; accounts without access get a 404.

## 0.1.1

- README: the `X-Deapi-Source` header carries the package version (`pi/0.1.1`), not just `pi`.
- Releases go through npm trusted publishing with provenance.

## 0.1.0

- First release: registers deAPI's MCP server as `deapi` (API key from `DEAPI_API_KEY` or OAuth sign-in) and adds the `deapi` skill.
