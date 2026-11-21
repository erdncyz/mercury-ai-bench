import type { SourceStatus, SupplementalData } from '../../src/types/models.ts'
import { sourceDefinitions, SOURCE_TTL_MS } from './sources.ts'

/** A request date is not evidence that the underlying observations are fresh. */
export function normalizeSourceStatuses(sources: SourceStatus[], now = Date.now()): SourceStatus[] {
  return sources.map((source) => {
    const fetched = Date.parse(source.fetchedAt ?? '')
    if (!Number.isFinite(fetched) || fetched > now + 60000) return { ...source, fetchedAt: null, status: 'unavailable' }
    return { ...source, status: source.status !== 'ok' || now - fetched >= SOURCE_TTL_MS ? 'stale' : 'ok' }
  })
}

/** All cache entry points use the same daily refresh and one-hour failure retry. */
export function supplementalIsFresh(snapshot: SupplementalData | undefined, maxAgeMs = SOURCE_TTL_MS, now = Date.now()): boolean {
  if (!snapshot || !Array.isArray(snapshot.models) || !Array.isArray(snapshot.prices) || !Array.isArray(snapshot.sources)) return false
  if (!sourceDefinitions.every((definition) => snapshot.sources.some((source) => source.id === definition.id))) return false
  const checked = Date.parse(snapshot.checkedAt)
  const retryMs = normalizeSourceStatuses(snapshot.sources, now).some((source) => source.status !== 'ok') ? 3600000 : SOURCE_TTL_MS
  return Number.isFinite(checked) && checked <= now + 60000 && now - checked < Math.min(maxAgeMs, retryMs)
}

export function normalizeSupplemental(snapshot: SupplementalData, now = Date.now()): SupplementalData {
  const sources = normalizeSourceStatuses(snapshot.sources, now)
  const stale = sources.filter((source) => source.status !== 'ok').map((source) => `${source.id}:`)
  return {
    ...snapshot,
    sources,
    models: snapshot.models.map((model) => stale.some((prefix) => model.id.startsWith(prefix))
      ? { ...model, benchmarks: model.benchmarks?.map((benchmark) => ({ ...benchmark, historical: true })) }
      : model),
  }
}
