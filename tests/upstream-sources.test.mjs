import assert from 'node:assert/strict'
import { test } from 'node:test'
import { liveBenchMetadata, liveBenchRows, refreshSupplemental } from '../shared/benchmarks/sources.ts'

const now = '2026-11-21T08:00:00.000Z'
// The official bundle publishes a JavaScript data literal (including minified booleans).
const metadataScript = 'const models={"beam-1.0":{displayName:"Beam 1.0",organization:"Reflection AI",openweight:!0,effort:"max",reasoner:!0},"claude-fable-5.2":{displayName:"Claude Fable 5.2 (xhigh)",organization:"Anthropic",openweight:!1,effort:"xhigh",notes:["The max-effort run scored lower overall."]},"nemotron":{displayName:"Nemotron (NVFP4)",organization:"NVIDIA",openweight:!0,effort:"max",variants:[{rawName:"nemotron-high",displayName:"Nemotron (high)",effort:"high"}]}};const releases=["20261106"];'

test('LiveBench preserves published names, effort, creator and open weights without changing raw IDs', () => {
  const metadata = liveBenchMetadata(metadataScript)
  const rows = liveBenchRows('model,coding\nbeam-1.0,80\nclaude-fable-5.2,79.2\nnemotron,60\nnemotron-high,50\n', { Coding: ['coding'] }, '20261106', now, false, metadata)
  assert.equal(rows[0].name, 'Beam 1.0 (max)')
  assert.equal(rows[0].model_creator.name, 'Reflection AI')
  assert.equal(rows[0].open_weights, true)
  assert.equal(rows[0].id, 'livebench:20261106-beam-1.0')
  assert.equal(rows[1].name, 'Claude Fable 5.2 (xhigh)')
  assert.equal(rows[1].open_weights, false)
  assert.match(rows[1].benchmarks[0].configuration, /effort xhigh; The max-effort/)
  assert.equal(rows[2].name, 'Nemotron (NVFP4) (max)')
  assert.equal(rows[3].name, 'Nemotron (high)')
  assert.equal(rows[3].open_weights, true)
})

test('LiveBench metadata fails closed for executable or incomplete upstream literals', () => {
  assert.throws(() => liveBenchMetadata('const m={"A":{displayName:"A",organization:dangerous()}}'))
  assert.throws(() => liveBenchMetadata('const m={"A":{displayName:"A",organization:"X"}'))
  assert.throws(() => liveBenchMetadata('window.doSomething()'))
})

test('blank scores are missing and invalid category weights use the official default', () => {
  const rows = liveBenchRows('model,coding,agents\nMissing, ,60\nComplete,80,60\n', { Coding: ['coding'], 'Long Agentic': ['agents'], _overall_weights: { Coding: -1, 'Long Agentic': 0 } }, '20261106', now)
  assert.equal(rows[0].benchmarks.some((r) => r.task === 'coding' || r.task === 'intelligence'), false)
  assert.equal(rows[1].benchmarks.find((r) => r.task === 'intelligence').score, 70)
})

test('upstream metadata changes retain LiveBench scores and their last successful retrieval date', async () => {
  const priorTime = '2026-11-20T08:00:00.000Z'
  const previous = {
    models: liveBenchRows('model,coding\nbeam-1.0,80\n', { Coding: ['coding'] }, '20261106', priorTime, false, liveBenchMetadata(metadataScript)),
    prices: [], checkedAt: priorTime,
    sources: [{ id: 'livebench', name: 'LiveBench', url: 'https://livebench.ai/', status: 'ok', fetchedAt: priorTime }],
  }
  const fetcher = async (url) => {
    if (url === 'https://livebench.ai/') return new Response('<script src="/static/js/main.test.js"></script>')
    if (url.endsWith('main.test.js')) return new Response('const releases=["20261106"];window.changedMetadataFormat()')
    throw new Error('offline')
  }
  const updated = await refreshSupplemental(previous, fetcher, now)
  assert.deepEqual(updated.models, previous.models)
  assert.equal(updated.sources.find((s) => s.id === 'livebench').status, 'stale')
  assert.equal(updated.sources.find((s) => s.id === 'livebench').fetchedAt, priorTime)
})

test('the LiveBench loader applies current metadata and retains frozen legacy suites', async () => {
  const fetcher = async (url) => {
    if (url === 'https://livebench.ai/') return new Response('<script src="/static/js/main.test.js"></script>')
    if (url.endsWith('main.test.js')) return new Response(metadataScript)
    if (url.endsWith('/data/20261106/table.csv')) return new Response('model,coding\nbeam-1.0,80\n')
    if (url.endsWith('/data/20261106/categories.json')) return Response.json({ Coding: ['coding'] })
    if (url.endsWith('/v1/table_2026_06_25.csv')) return new Response('model,math\nold,70\n')
    if (url.endsWith('/v1/categories_2026_06_25.json')) return Response.json({ Mathematics: ['math'] })
    throw new Error('offline')
  }
  const updated = await refreshSupplemental(undefined, fetcher, now)
  assert.equal(updated.sources.find((s) => s.id === 'livebench').status, 'ok')
  assert.equal(updated.models[0].name, 'Beam 1.0 (max)')
  assert.equal(updated.models[0].open_weights, true)
  assert.equal(updated.models[1].benchmarks[0].historical, true)
})
