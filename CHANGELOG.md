# Changelog

## Unreleased

- Skill: short audio (up to 60 s) that needs its text right away goes to `audio_transcription_sync` (price: `audio_transcription_sync_price`), with `audio_transcription` as the fallback when the account has no access.

## 0.1.1

- README: the `X-Deapi-Source` header carries the package version (`pi/0.1.1`), not just `pi`.
- Releases go through npm trusted publishing with provenance.

## 0.1.0

- First release: registers deAPI's MCP server as `deapi` (API key from `DEAPI_API_KEY` or OAuth sign-in) and adds the `deapi` skill.
