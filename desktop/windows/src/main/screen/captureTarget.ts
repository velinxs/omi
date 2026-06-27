import { app } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'
import type { CaptureTarget } from '../../shared/types'

// Default: capture the whole primary screen (legacy behavior).
const DEFAULT: CaptureTarget = { mode: 'desktop' }
const MODES = new Set<CaptureTarget['mode']>(['desktop', 'display', 'window', 'focused'])

function file(): string {
  return join(app.getPath('userData'), 'capture-target.json')
}

// Coerce an untrusted object into a valid CaptureTarget. 'display'/'window'
// require an id; without one they fall back to the default.
function sanitize(raw: Partial<CaptureTarget>): CaptureTarget {
  const mode = raw && MODES.has(raw.mode as CaptureTarget['mode']) ? raw.mode! : DEFAULT.mode
  const id = typeof raw?.id === 'string' && raw.id.trim() ? raw.id : undefined
  if ((mode === 'display' || mode === 'window') && !id) return { ...DEFAULT }
  return mode === 'focused' || mode === 'desktop' ? { mode } : { mode, id }
}

/** Persisted capture target; never throws — missing/corrupt file → default. */
export function getCaptureTarget(): CaptureTarget {
  try {
    return sanitize(JSON.parse(readFileSync(file(), 'utf-8')) as Partial<CaptureTarget>)
  } catch {
    return { ...DEFAULT }
  }
}

export function setCaptureTarget(next: CaptureTarget): CaptureTarget {
  const value = sanitize(next)
  try {
    writeFileSync(file(), JSON.stringify(value), 'utf-8')
  } catch {
    /* best-effort persistence */
  }
  return value
}
