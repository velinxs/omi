import { describe, it, expect, vi } from 'vitest'

// app.getPath isn't available under vitest; the sanitize logic is what we test,
// so stub electron's app to a tmp path (get/set are exercised indirectly).
vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }))

// Re-implement-free: import the module and test sanitize via set→get round-trips
// would touch fs; instead test the exported pure behavior through setCaptureTarget's
// return value (sanitize runs on input and is returned).
import { setCaptureTarget } from './captureTarget'

describe('captureTarget sanitize (via setCaptureTarget return)', () => {
  it('keeps desktop/focused without an id', () => {
    expect(setCaptureTarget({ mode: 'desktop' })).toEqual({ mode: 'desktop' })
    expect(setCaptureTarget({ mode: 'focused' })).toEqual({ mode: 'focused' })
  })
  it('keeps display/window WITH an id', () => {
    expect(setCaptureTarget({ mode: 'window', id: 'window:1:0' })).toEqual({ mode: 'window', id: 'window:1:0' })
    expect(setCaptureTarget({ mode: 'display', id: 'screen:0:0' })).toEqual({ mode: 'display', id: 'screen:0:0' })
  })
  it('falls back to desktop when display/window lack an id', () => {
    expect(setCaptureTarget({ mode: 'window' })).toEqual({ mode: 'desktop' })
    expect(setCaptureTarget({ mode: 'display', id: '' })).toEqual({ mode: 'desktop' })
  })
  it('rejects an unknown mode', () => {
    // @ts-expect-error testing untrusted input
    expect(setCaptureTarget({ mode: 'bogus' })).toEqual({ mode: 'desktop' })
  })
})
