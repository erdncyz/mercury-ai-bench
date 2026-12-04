import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

async function load(path) {
  const result = await build({ entryPoints: [path], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

const { normalizeIncomingModels, normalizeLanguageModel } = await load('src/lib/normalize.ts')
const { historySnapshot } = await load('shared/modelHistory.ts')

const language = (performance) => ({
  id: 'm',
  name: 'Model',
  slug: 'model',
  model_creator: { id: 'c', name: 'Creator' },
  evaluations: {},
  pricing: { price_1m_input_tokens: 1, price_1m_output_tokens: 2 },
  ...performance,
})

test('language models take speed and latency from performance_v3 means', () => {
  const model = normalizeLanguageModel(language({
    performance: {
      median_output_tokens_per_second: 80,
      median_time_to_first_token_seconds: 2.22,
      median_time_to_first_answer_token_seconds: 27.19,
    },
    median_output_tokens_per_second: 10,
    median_time_to_first_token_seconds: 9,
    performance_v3: {
      mean_output_tokens_per_second: 62,
      mean_time_to_first_token_seconds: 3.45,
      mean_time_to_first_answer_token_seconds: 79.11,
      time_per_task_seconds: 1907.94,
    },
  }))
  assert.equal(model.median_output_tokens_per_second, 62)
  assert.equal(model.median_time_to_first_token_seconds, 3.45)
  assert.equal(model.median_time_to_first_answer_token, 79.11)
})

test('a present performance_v3 object does not fill gaps from deprecated medians', () => {
  const model = normalizeLanguageModel(language({
    performance: {
      median_output_tokens_per_second: 80,
      median_time_to_first_token_seconds: 2.22,
      median_time_to_first_answer_token_seconds: 27.19,
    },
    performance_v3: {
      mean_output_tokens_per_second: 0,
      mean_time_to_first_token_seconds: null,
      mean_time_to_first_answer_token_seconds: null,
    },
  }))
  assert.equal(model.median_output_tokens_per_second, 0)
  assert.equal(model.median_time_to_first_token_seconds, null)
  assert.equal(model.median_time_to_first_answer_token, null)
})

test('snapshots without performance_v3 keep deprecated performance and top-level medians', () => {
  const nested = normalizeLanguageModel(language({
    performance: {
      median_output_tokens_per_second: 42.3,
      median_time_to_first_token_seconds: 3.72,
      median_time_to_first_answer_token: 4.1,
    },
    performance_v3: null,
  }))
  assert.equal(nested.median_output_tokens_per_second, 42.3)
  assert.equal(nested.median_time_to_first_token_seconds, 3.72)
  assert.equal(nested.median_time_to_first_answer_token, 4.1)

  const archived = normalizeLanguageModel(language({
    median_output_tokens_per_second: 69.665,
    median_time_to_first_token_seconds: 153.324,
    median_time_to_first_answer_token: 153.324,
  }))
  assert.equal(archived.median_output_tokens_per_second, 69.665)
  assert.equal(archived.median_time_to_first_token_seconds, 153.324)
  assert.equal(archived.median_time_to_first_answer_token, 153.324)
})

test('non-numeric performance values stay missing', () => {
  const model = normalizeLanguageModel(language({
    performance: {
      median_output_tokens_per_second: 80,
      median_time_to_first_token_seconds: 2,
      median_time_to_first_answer_token_seconds: 9,
    },
    performance_v3: {
      mean_output_tokens_per_second: '62',
      mean_time_to_first_token_seconds: Number.NaN,
      mean_time_to_first_answer_token_seconds: Infinity,
    },
  }))
  assert.equal(model.median_output_tokens_per_second, null)
  assert.equal(model.median_time_to_first_token_seconds, null)
  assert.equal(model.median_time_to_first_answer_token, null)
})

test('incoming model lists expose v3 speed on the normalized language rows', () => {
  const [model] = normalizeIncomingModels({
    language: [language({ performance_v3: { mean_output_tokens_per_second: 114.3, mean_time_to_first_token_seconds: 1.2, mean_time_to_first_answer_token_seconds: 8 } })],
    image: [],
    speech: [],
    video: [],
  })
  assert.equal(model.median_output_tokens_per_second, 114.3)
  assert.equal(model.median_time_to_first_token_seconds, 1.2)
})

test('history archives v3 means and keeps them off the older median series', () => {
  const payload = {
    fetchedAt: '2026-12-04T08:00:00Z',
    language: [language({
      performance: { median_output_tokens_per_second: 80, median_time_to_first_token_seconds: 2.22 },
      performance_v3: { mean_output_tokens_per_second: 62, mean_time_to_first_token_seconds: 3.45 },
    })],
    image: [],
    speech: [],
    data: [],
  }
  const snapshot = historySnapshot(payload)
  const speed = snapshot.models.model.find((metric) => metric.key === 'speed')
  const latency = snapshot.models.model.find((metric) => metric.key === 'latency')
  assert.equal(speed.value, 62)
  assert.equal(speed.unit, 'tokens/s')
  assert.equal(speed.cohort, 'Artificial Analysis:mean_output_tokens_per_second')
  assert.equal(latency.value, 3.45)
  assert.equal(latency.unit, 'seconds')
  assert.equal(latency.cohort, 'Artificial Analysis:mean_time_to_first_token_seconds')
})

test('history keeps legacy medians on the existing speed and latency series', () => {
  const payload = {
    fetchedAt: '2026-11-12T04:00:00Z',
    language: [language({
      performance: { median_output_tokens_per_second: 42.3, median_time_to_first_token_seconds: 3.72 },
    })],
    image: [],
    speech: [],
    data: [],
  }
  const snapshot = historySnapshot(payload)
  assert.equal(snapshot.models.model.find((metric) => metric.key === 'speed').cohort, 'Artificial Analysis:speed')
  assert.equal(snapshot.models.model.find((metric) => metric.key === 'latency').value, 3.72)
  assert.equal(snapshot.models.model.find((metric) => metric.key === 'latency').cohort, 'Artificial Analysis:latency')
})

test('history does not archive a deprecated median once performance_v3 is present', () => {
  const payload = {
    fetchedAt: '2026-12-10T00:00:00Z',
    language: [language({
      performance: { median_output_tokens_per_second: null, median_time_to_first_token_seconds: null },
      median_output_tokens_per_second: 80,
      performance_v3: { mean_output_tokens_per_second: null, mean_time_to_first_token_seconds: 1.5 },
    })],
    image: [],
    speech: [],
    data: [],
  }
  const metrics = historySnapshot(payload).models.model
  assert.equal(metrics.some((metric) => metric.key === 'speed'), false)
  assert.equal(metrics.find((metric) => metric.key === 'latency').value, 1.5)
  assert.equal(metrics.find((metric) => metric.key === 'latency').cohort, 'Artificial Analysis:mean_time_to_first_token_seconds')
})
