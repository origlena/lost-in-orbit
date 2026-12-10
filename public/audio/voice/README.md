# Voice Audio Assets Directory

This directory holds recorded voice acting assets (`.ogg` or `.mp3`) for **LOST IN ORBIT**.

## Structure

- `astronaut/` — Protagonist dialogue (`awaken_astronaut_1.ogg`, `awaken_astronaut_2.ogg`, `prologue_log_departure.ogg`)
- `ori/` — ORI Suit AI dialogue (`awaken_ori_1.ogg`, `awaken_ori_2.ogg`, `awaken_ori_3.ogg`, `prologue_ori_*.ogg`)
- `radio/` — Band-limited deep-space transmissions (`prologue_radio_signal.ogg`)

## Fallback Behavior

Lines in `src/audio/VoiceCatalog.ts` with `assetUrl: null` currently use the browser Web `SpeechSynthesis` API as a temporary synthetic speech fallback (with synchronized subtitles) so the app runs offline with zero 404 requests. To attach recorded voice acting, drop the audio files in this directory and set each entry's `assetUrl` to `/audio/voice/<folder>/<file>.ogg`.
