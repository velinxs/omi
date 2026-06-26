# Omi on Linux

Status: **MVP + screen-reading working** — builds, full test suite green (530
passed), launches and renders on X11, app-usage tracking works, and **screen
OCR ("what's on my screen") works** via a Tesseract-backed helper.

## Run from source
```bash
cd desktop/windows
cp .env.example .env          # public Firebase/PostHog config; sign-in works as-is
npm install
npm run dev                   # launch on an X11 session (DISPLAY set)
```

## Runtime dependencies (Debian/Ubuntu)
```bash
sudo apt-get install -y x11-utils tesseract-ocr tesseract-ocr-eng
```
- `x11-utils` provides `xprop` — used for active-window detection (usage-tracking,
  and the OCR helper's window-info op).
- `tesseract-ocr` (+ the `eng` language pack) backs screen OCR. Without it, screen
  reading degrades gracefully (the helper returns an error frame; the rest of the
  app is unaffected).
- Headless/CI: run under `xvfb-run` and pass `--no-sandbox`.

## What works / what's next
- ✅ Sign-in, mic → cloud transcription, chat, memory (inherited, cross-platform)
- ✅ App-usage tracking (X11 active-window via `linuxForeground.ts`; poll-driven, 15s)
- ✅ Screen OCR / "what's on my screen" (Rewind capture → `omi-ocr-helper` → Tesseract)
- ⏳ Pendant BLE, Glass video, Wayland capture, packaging — see `docs/superpowers/plans/`.

## Implementation notes
- `src/main/usage/linuxForeground.ts` — X11 active-window (xprop + /proc/<pid>/exe).
- `src/main/usage/nativeForeground.ts` — Linux branch delegates to the above; the
  Windows (koffi) path is unchanged.
- `src/main/automation/foregroundTargetLogic.ts` — uses `path.win32.basename` so
  exe-path comparison is correct on both Windows and Linux.
- `resources/linux-ocr-helper/omi-ocr-helper` — a Node-script helper (executable,
  `#!/usr/bin/env node`) that speaks the exact `ocr/helperProtocol.ts` stdio frame
  protocol as `win-ocr-helper.exe`, backed by the `tesseract` CLI for OCR and
  `xprop`/`/proc` for window info.
- `src/main/ocr/resolveHelperPath.ts` — returns the Linux helper path on Linux;
  the Windows path is unchanged. `electron-builder.yml` already unpacks
  `resources/**`, so packaged Linux builds ship the helper.

### Future enhancement
For one-shot "look at my screen now" questions, a vision model (Claude vision, or
the moondream path used by the Glasses) would understand UI/images better than OCR.
OCR is used here for parity with Omi's continuous, local, searchable Rewind model.
