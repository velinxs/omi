import { ipcMain, desktopCapturer } from 'electron'
import { readFile } from 'fs/promises'
import { helperProcess } from '../ocr/helperProcess'
import { getPrimarySourceId } from '../rewind/sourceId'
import { getCurrentScreen, screenCacheFresh } from '../rewind/currentScreen'
import { latestRewindFrame } from './db'
import { getCaptureTarget, setCaptureTarget } from '../screen/captureTarget'
import { getForegroundWindowTitle } from '../usage/nativeForeground'
import type { CaptureTarget } from '../../shared/types'

// Overall cap for a single read. The fast path (latest Rewind frame) is near-
// instant; this is the backstop for the desktopCapturer fallback so a wedged
// capture can never hang the chat send.
const READ_TIMEOUT_MS = 4500
const THUMB = { width: 1920, height: 1080 }

// Resolve the user-chosen capture source (a specific window/monitor, the focused
// window, or the whole desktop) to a desktopCapturer source. Falls back to the
// primary screen when a targeted source has vanished or none was chosen.
async function resolveTargetSource(
  target: CaptureTarget
): Promise<Electron.DesktopCapturerSource | null> {
  if (target.mode === 'window' && target.id) {
    const wins = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: THUMB })
    const w = wins.find((s) => s.id === target.id)
    if (w) return w
  } else if (target.mode === 'focused') {
    const title = getForegroundWindowTitle()
    if (title) {
      const wins = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: THUMB })
      const w =
        wins.find((s) => s.name === title) ??
        wins.find((s) => s.name && (title.includes(s.name) || s.name.includes(title)))
      if (w) return w
    }
  } else if (target.mode === 'display' && target.id) {
    const screens = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: THUMB })
    const d = screens.find((s) => s.id === target.id)
    if (d) return d
  }
  // Fallback: primary screen (also the 'desktop' default).
  const primaryId = await getPrimarySourceId().catch(() => null)
  const screens = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: THUMB })
  return (primaryId ? screens.find((s) => s.id === primaryId) : undefined) ?? screens[0] ?? null
}

// Capture the chosen target via desktopCapturer and OCR it. Slow (getSources can
// take seconds); used as the cold-start fallback for the default whole-desktop
// target, and as the PRIMARY path whenever a specific window/monitor is chosen.
async function captureTargetOcr(): Promise<string> {
  try {
    const source = await resolveTargetSource(getCaptureTarget())
    if (!source || source.thumbnail.isEmpty()) return ''
    const res = await helperProcess.ocr(source.thumbnail.toJPEG(80))
    return res.ok ? res.fullText : ''
  } catch {
    return ''
  }
}

// Read "what's on screen right now" as OCR text. The FAST path is the hot in-memory
// cache (currentScreen), kept ~1s fresh in the background by the capture pipeline —
// an instant read, which is what makes the chat feel like it's looking live. The
// cold-start fallbacks below only run before the cache has been seeded (capture just
// enabled / app just started): the latest stored frame's OCR, then a one-off
// desktopCapturer grab as a last resort.
async function readScreenText(): Promise<string> {
  // When the user has chosen a specific window/monitor (or "focused window"),
  // honor it LIVE: bypass the whole-desktop Rewind cache and capture the target
  // directly, so "what's on my screen" reflects the selected source.
  const target = getCaptureTarget()
  if (target.mode !== 'desktop') {
    const text = await captureTargetOcr()
    console.log(`[screen:readNow] targeted capture (${target.mode}) ${text.length} chars`)
    return text
  }

  const cached = getCurrentScreen()
  if (cached.text && cached.text.trim() && screenCacheFresh(Date.now())) {
    console.log(
      `[screen:readNow] cache hit ${Math.round((Date.now() - cached.ts) / 1000)}s old, ${cached.text.length} chars`
    )
    return cached.text
  }
  // Seeded this session but stale (capture paused on idle/lock/excluded-app) — don't
  // pass off old text as the screen "right now"; send nothing this message.
  if (cached.ts !== 0) {
    console.log(
      `[screen:readNow] stale cache ${Math.round((Date.now() - cached.ts) / 1000)}s old; skipping (capture paused)`
    )
    return ''
  }

  // Cold cache — never seeded this session — seed from the most-recent stored frame's OCR if present.
  const frame = latestRewindFrame()
  if (frame?.ocrText && frame.ocrText.trim()) {
    console.log(`[screen:readNow] cold cache; latest frame OCR ${frame.ocrText.length} chars`)
    return frame.ocrText
  }
  // The stored frame exists but isn't OCR'd yet — OCR it once to bootstrap.
  if (frame) {
    try {
      const jpeg = await readFile(frame.imagePath)
      const res = await helperProcess.ocr(jpeg)
      if (res.ok) return res.fullText
    } catch {
      /* fall through to desktopCapturer */
    }
  }
  // No usable Rewind frame at all (capture off / just started) — last resort.
  const text = await captureTargetOcr()
  console.log(`[screen:readNow] cold cache; desktopCapturer fallback ${text.length} chars`)
  return text
}

export function registerScreenHandlers(): void {
  ipcMain.handle('screen:readNow', async () =>
    Promise.race([
      readScreenText(),
      new Promise<string>((resolve) => setTimeout(() => resolve(''), READ_TIMEOUT_MS))
    ])
  )
  ipcMain.handle('capture:getTarget', async () => getCaptureTarget())
  ipcMain.handle('capture:setTarget', async (_e, t: CaptureTarget) => setCaptureTarget(t))
}
