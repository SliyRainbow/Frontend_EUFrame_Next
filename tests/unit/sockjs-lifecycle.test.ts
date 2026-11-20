import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { patchSockJsLifecycle } from '../../scripts/patch-sockjs-lifecycle.mjs'

const require = createRequire(import.meta.url)
const source = readFileSync(require.resolve('sockjs-client/lib/utils/event'), 'utf8')

function lifecycle() {
  const listeners = new Map<string, Array<(event?: { persisted: boolean }) => void>>()
  let sequence = 0
  const timers = vi.fn()
  const module = { exports: {} as { unloadAdd: (callback: () => void) => void; attachEvent: (event: string, callback: () => void) => void; detachEvent: (event: string, callback: () => void) => void } }
  runInNewContext(patchSockJsLifecycle(source), {
    module, require: () => ({ string: () => String(sequence++) }), setTimeout: timers,
    global: {
      addEventListener: (event: string, callback: () => void) => listeners.set(event, [...(listeners.get(event) ?? []), callback]),
      removeEventListener: (event: string, callback: () => void) => listeners.set(event, (listeners.get(event) ?? []).filter(value => value !== callback))
    }
  })
  return { listeners, timers, api: module.exports }
}

it('registers pagehide cleanup without requesting unload permission and keeps legacy callers removable', () => {
  const { listeners, api } = lifecycle()
  expect(listeners.has('unload')).toBe(false)
  const callback = vi.fn()
  api.attachEvent('unload', callback)
  expect(listeners.get('pagehide')).toContain(callback)
  api.detachEvent('unload', callback)
  expect(listeners.get('pagehide')).not.toContain(callback)
})

it('cleans up once on pagehide and accepts fresh connections after a cached page is restored', () => {
  const { listeners, timers, api } = lifecycle()
  const first = vi.fn()
  api.unloadAdd(first)
  listeners.get('pagehide')!.forEach(callback => callback({ persisted: true }))
  expect(first).toHaveBeenCalledTimes(1)
  listeners.get('pageshow')!.forEach(callback => callback({ persisted: true }))
  const next = vi.fn()
  api.unloadAdd(next)
  expect(timers).not.toHaveBeenCalled()
  listeners.get('pagehide')!.forEach(callback => callback({ persisted: false }))
  expect(next).toHaveBeenCalledTimes(1)
  expect(first).toHaveBeenCalledTimes(1)
})

it('is idempotent and rejects an unexpected dependency source', () => {
  const patched = patchSockJsLifecycle(source)
  expect(patchSockJsLifecycle(patched)).toBe(patched)
  expect(() => patchSockJsLifecycle(source + '\nchanged')).toThrow()
})
