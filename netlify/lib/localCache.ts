import { getStore } from '@netlify/blobs'
import bundled from '../../src/data/local-models.json'
import type { LocalSnapshot } from '../../shared/local/models.ts'
import { refreshLocal, localFresh } from '../../shared/local/sources.ts'
let memory = bundled as LocalSnapshot
let inflight: Promise<LocalSnapshot> | null = null
export function localSnapshot(maxAgeMs = 86400000): Promise<LocalSnapshot> {
  inflight ??= (async () => {
    let store: ReturnType<typeof getStore> | undefined
    try {
      store = getStore('local-ai')
      const saved = await store.get('snapshot', { type: 'json' }) as LocalSnapshot | null
      if (saved && Array.isArray(saved.models) && Array.isArray(saved.benchmarks) && Array.isArray(saved.sources) && Date.parse(saved.checkedAt) > Date.parse(memory.checkedAt)) memory = saved
    } catch { /* bundled fallback */ }
    if (localFresh(memory) && Date.now() - Date.parse(memory.checkedAt) < maxAgeMs) return memory
    memory = await refreshLocal(memory)
    try { await store?.setJSON('snapshot', memory) } catch { /* memory still available */ }
    return memory
  })().finally(() => { inflight = null })
  return inflight
}
