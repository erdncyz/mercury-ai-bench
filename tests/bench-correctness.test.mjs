import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] }, appType: 'custom' })
after(() => server.close())
const { attachArtificialAnalysis, combinedTaskResults, modelPath } = await server.ssrLoadModule('/src/lib/benchmarks.ts')
const { estimateRequestCost, isNewRelease, rankModels } = await server.ssrLoadModule('/src/lib/ranking.ts')
const { rankedToCsv } = await server.ssrLoadModule('/src/lib/export.ts')
const { parseCsv } = await import('../shared/benchmarks/sources.ts')
const now = new Date().toISOString()
const model = (name, score) => ({ id: name, slug: name, name, kind: 'language', open_weights: false, model_creator: { id: 'test', name: 'Test' }, evaluations: { artificial_analysis_coding_index: score }, pricing: { price_1m_input_tokens: 2, price_1m_output_tokens: 8, price_1m_blended_3_to_1: 3.5 }, median_output_tokens_per_second: null })

test('equal published scores share rank regardless of secondary sorting', () => {
  const models = attachArtificialAnalysis([model('a', 80), model('b', 80), model('c', 60)], now)
  assert.deepEqual(rankModels(models, 'coding').map((row) => row.rank), [1, 1, 3])
  assert.deepEqual(rankModels(models, 'coding', 'price').map((row) => row.rank), [1, 1, 3])
})

test('combined zero scores use midranks and retain every published component in CSV', () => {
  const original = attachArtificialAnalysis([model('a', 0), model('b', 0)], now)
  const other = original.map((row) => ({ ...row, id: `other:${row.id}`, benchmarks: row.benchmarks.map((benchmark) => ({ ...benchmark, id: 'other:coding', source: 'Other', label: 'Other test' })) }))
  const ranked = rankModels([...original, ...other], 'coding')
  assert.ok(ranked.every((row) => row.score === 50 && row.benchmark.components.length === 2))
  const exported = parseCsv(rankedToCsv(ranked))
  const components = JSON.parse(exported[0].benchmark_components)
  assert.deepEqual(components.map((result) => result.score), [0, 0])
  assert.deepEqual(components.map((result) => result.source), ['Artificial Analysis', 'Other'])
})

test('combined retrieval date is the oldest contributing observation', () => {
  const earlier = new Date(Date.now() - 3600000).toISOString()
  const rows = attachArtificialAnalysis([model('a', 80), model('b', 40)], now)
  const extra = rows.map((row) => ({ ...row, id: `other:${row.id}`, benchmarks: row.benchmarks.map((benchmark) => ({ ...benchmark, id: 'other:coding', source: 'Other', label: 'Other test', collectedAt: earlier })) }))
  assert.ok(combinedTaskResults([...rows, ...extra], 'coding').every((row) => row.benchmark.collectedAt === earlier))
})

test('model links preserve the exact benchmark including configuration characters', () => {
  const row = rankModels(attachArtificialAnalysis([model('a', 80)], now), 'coding')[0]
  const path = new URL(modelPath(row, 'coding'), 'https://example.test')
  assert.equal(path.searchParams.get('benchmark'), row.benchmark.id)
  assert.equal(path.searchParams.get('task'), 'coding')
})

test('raw AA metric selection survives snapshot refresh while unavailable tests stay empty', () => {
  const rows = attachArtificialAnalysis([model('a', 80)], now)
  const oldId = `aa:snapshot:2026-01-01T00:00:00.000Z:artificial_analysis_coding_index`
  const ranked = rankModels(rows, 'coding', 'score', 4000, 1000, oldId)
  assert.equal(ranked[0].benchmark.id, rows[0].benchmarks[0].id)
  assert.equal(ranked[0].score, 80)
  assert.deepEqual(rankModels(rows, 'coding', 'score', 4000, 1000, 'Unavailable:test'), [])
})

test('request estimates use the specified token scenario and reject incompatible media units', () => {
  assert.equal(estimateRequestCost(model('a', 80), 4000, 1000), 0.016)
  assert.equal(estimateRequestCost({ ...model('speech', 80), kind: 'speech', pricing: { price_unit: 3, price_unit_label: 'per_minute' } }, 4000, 1000), null)
  assert.equal(estimateRequestCost({ ...model('speech', 80), kind: 'speech', pricing: { price_unit: 30, price_unit_label: 'per_1m_chars' } }, 4000, 1000), 0.03)
})

test('published media prices receive the actual snapshot date while static estimates stay undated', () => {
  const priced = { ...model('image', 80), pricing: { price_unit: 40, provenance: { source: 'Artificial Analysis', url: '', collectedAt: null, estimated: false } } }
  const estimated = { ...priced, pricing: { ...priced.pricing, provenance: { ...priced.pricing.provenance, estimated: true } } }
  const rows = attachArtificialAnalysis([priced, estimated], now)
  assert.equal(rows[0].pricing.provenance.collectedAt, now)
  assert.equal(rows[1].pricing.provenance.collectedAt, null)
})

test('future releases are not displayed as already released new models', () => {
  assert.equal(isNewRelease({ release_date: '2099-01-01' }), false)
})
