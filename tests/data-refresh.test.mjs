import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchModels, fallbackPayload, payloadAgeMs } from '../shared/aaModels.ts'
import { sourceDefinitions, SOURCE_TTL_MS } from '../shared/benchmarks/sources.ts'
import { normalizeSourceStatuses, normalizeSupplemental, supplementalIsFresh } from '../shared/benchmarks/freshness.ts'

const list = (data, hasMore = false) => Response.json({ data, pagination: { has_more: hasMore } })

test('AA refresh waits for all pages and every media list before declaring a fresh snapshot', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url)
    assert.ok(options.signal instanceof AbortSignal)
    if (url.includes('/language/')) return url.endsWith('page=1') ? list([{ id: 'first' }], true) : list([{ id: 'second' }])
    return list([{ id: 'media' }])
  })
  const result = await fetchModels('test-key')
  assert.equal(result.ok, true)
  assert.equal(result.payload.language.length, 2)
  assert.equal(result.payload.data.length, 5)
  assert.equal(calls.length, 5)
  assert.ok(result.payload.image.every((row) => row.kind === 'image'))
})

test('AA never publishes a partial paginated response after a later page fails', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    return url.endsWith('page=1') ? list([{ id: 'partial' }], true) : new Response(null, { status: 503 })
  })
  const result = await fetchModels('test-key')
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'upstream-error')
  assert.equal(calls.length, 2)
})

test('AA rejects an empty promised next page and a page limit with more results remaining', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('page=1') ? list([{ id: 'partial' }], true) : list([]))
  assert.equal((await fetchModels('test-key')).ok, false)
  mock.mock.mockImplementation(async () => list([{ id: 'partial' }], true))
  assert.equal((await fetchModels('test-key')).ok, false)
  assert.equal(mock.mock.callCount(), 22)
})

test('AA media endpoint failures preserve the previous whole snapshot through the caller', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => url.includes('/language/') ? list([{ id: 'language' }]) : new Response(null, { status: 503 }))
  const result = await fetchModels('test-key')
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'upstream-error')
  assert.equal('payload' in result, false)
})

test('AA accepts a valid empty media list and stops immediately on rate limits', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url) => list(url.includes('/language/') ? [{ id: 'language' }] : []))
  assert.equal((await fetchModels('test-key')).ok, true)
  mock.mock.mockImplementation(async () => new Response(null, { status: 429, headers: { 'Retry-After': '120' } }))
  const before = Date.now()
  const result = await fetchModels('test-key')
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'rate-limited')
  assert.ok(result.retryAt >= before + 120000)
  assert.equal(mock.mock.callCount(), 5)
})

test('unknown or future fallback timestamps are never replaced with today', () => {
  const date = '2025-01-01T00:00:00Z'
  assert.equal(fallbackPayload({ fetchedAt: date }).fetchedAt, date)
  for (const fetchedAt of [undefined, 'invalid', '9999-01-01T00:00:00Z']) {
    assert.equal(fallbackPayload({ fetchedAt }).fetchedAt, '')
    assert.equal(payloadAgeMs({ fetchedAt }), Infinity)
  }
})

const now = Date.parse('2026-11-21T10:00:00Z')
const at = (age) => new Date(now - age).toISOString()
const snapshot = (age = 0) => ({
  models: [], prices: [], checkedAt: at(age),
  sources: sourceDefinitions.map((source) => ({ ...source, status: 'ok', fetchedAt: at(age) })),
})

test('source freshness reflects observation dates even when the API claims ok', () => {
  const sources = [
    { ...snapshot().sources[0], fetchedAt: at(SOURCE_TTL_MS + 1) },
    { ...snapshot().sources[1], status: 'stale' },
    { ...snapshot().sources[2], fetchedAt: 'invalid' },
    { ...snapshot().sources[3], fetchedAt: '9999-01-01' },
  ]
  const statuses = normalizeSourceStatuses(sources, now)
  assert.deepEqual(statuses.map((source) => source.status), ['stale', 'stale', 'unavailable', 'unavailable'])
  assert.equal(statuses[0].fetchedAt, sources[0].fetchedAt)
  assert.equal(statuses[2].fetchedAt, null)
})

test('retained results from failed sources become historical immediately without redating them', () => {
  const original = snapshot()
  original.sources[0].status = 'stale'
  original.models = [{ id: `${original.sources[0].id}:model`, benchmarks: [{ historical: false, collectedAt: at(1000) }] }]
  const normalized = normalizeSupplemental(original, now)
  assert.equal(normalized.models[0].benchmarks[0].historical, true)
  assert.equal(normalized.models[0].benchmarks[0].collectedAt, at(1000))
  assert.equal(original.models[0].benchmarks[0].historical, false)
})

test('all entry points retry failed sources after one hour and refresh incomplete source sets', () => {
  assert.equal(supplementalIsFresh(snapshot(), SOURCE_TTL_MS, now), true)
  assert.equal(supplementalIsFresh(snapshot(SOURCE_TTL_MS), SOURCE_TTL_MS, now), false)
  const incomplete = snapshot()
  incomplete.sources.pop()
  assert.equal(supplementalIsFresh(incomplete, SOURCE_TTL_MS, now), false)
  const failed = snapshot(3600001)
  failed.sources[0].status = 'stale'
  assert.equal(supplementalIsFresh(failed, SOURCE_TTL_MS, now), false)
  failed.checkedAt = at(3599999)
  assert.equal(supplementalIsFresh(failed, SOURCE_TTL_MS, now), true)
  assert.equal(supplementalIsFresh({ ...snapshot(), checkedAt: 'invalid' }, SOURCE_TTL_MS, now), false)
})
