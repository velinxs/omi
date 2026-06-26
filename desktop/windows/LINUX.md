# Omi on Linux

Status: **MVP working** — builds, full test suite green (530 passed), launches
and renders on X11. App-usage tracking works via X11 active-window detection.

## Run from source
```bash
cd desktop/windows
cp .env.example .env          # public Firebase/PostHog config; sign-in works as-is
npm install
npm run dev                   # launch on an X11 session (DISPLAY set)
```
Runtime dep for usage-tracking: `xprop` (Debian/Ubuntu: `sudo apt-get install x11-utils`).
`xdotool` optional. Headless/CI: run under `xvfb-run` and pass `--no-sandbox`.

## What works / what's next
- ✅ Sign-in, mic → cloud transcription, chat, memory (inherited, cross-platform)
- ✅ App-usage tracking (X11 active-window via `linuxForeground.ts`; poll-driven, 15s)
- ⏳ Rewind/OCR, pendant BLE, Glass video, Wayland, packaging — see
  `docs/superpowers/plans/` follow-on phases.

## Implementation notes
- `src/main/usage/linuxForeground.ts` — X11 active-window (xprop + /proc/<pid>/exe).
- `src/main/usage/nativeForeground.ts` — Linux branch delegates to the above; the
  Windows (koffi) path is unchanged.
- `src/main/automation/foregroundTargetLogic.ts` — uses `path.win32.basename` so
  exe-path comparison is correct on both Windows and Linux.
