import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'
import { lookupMediaPrice } from '../src/data/media-prices.ts'

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] }, appType: 'custom' })
after(() => server.close())
const { normalizeMediaModel } = await server.ssrLoadModule('/src/lib/normalize.ts')

test('supported media identities retain their explicitly estimated prices', () => {
  assert.deepEqual(lookupMediaPrice('FLUX1.1 [pro]', 'flux1-1-pro', 'image'), { price: 40, label: 'per_1k_images' })
  assert.deepEqual(lookupMediaPrice('GPT Image 2 (high)', 'gpt-image-2', 'image'), { price: 160, label: 'per_1k_images' })
  assert.deepEqual(lookupMediaPrice('Sonic 3', 'sonic3', 'speech'), { price: 45, label: 'per_1m_chars' })
  assert.deepEqual(lookupMediaPrice('TTS-1 HD', 'tts-1-hd', 'speech'), { price: 30, label: 'per_1m_chars' })
  const model = normalizeMediaModel({ id: 'flux', name: 'Flux 1.1 Pro' }, 'image')
  assert.equal(model.pricing.price_unit, 40)
  assert.equal(model.pricing.provenance.estimated, true)
  assert.equal(model.pricing.provenance.collectedAt, null)
})

test('new versions and extra configurations cannot inherit a generic media estimate', () => {
  const images = ['GPT Image 2.6 Sunburst (max)', 'GPT Image 2.5 Flare (high)', 'GPT Image 1 Mini (medium)', 'GPT Image 1 (high)', 'FLUX1.1 [pro] Ultra', 'FLUX.2 [pro]', 'Imagen 4 Ultra', 'Recraft V4.1 Utility', 'Ideogram 4.0 (Quality)', 'P-Image-Ideogram (High)', 'Stable Diffusion 3.5']
  const speech = ['Eleven v4', 'Eleven v4 Turbo', 'ElevenLabs Turbo v2.5', 'Sonic 3.6', 'Sonic 3.5', 'Realtime TTS-2', 'Gemini 3.8 Flash TTS', 'GPT-4o Mini TTS', 'AssemblyAI-TTS-1', 'Azure HD 2.5']
  for (const name of images) assert.equal(lookupMediaPrice(name, 'gpt-image-2', 'image'), null, name)
  for (const name of speech) assert.equal(lookupMediaPrice(name, 'tts-1', 'speech'), null, name)
  assert.equal(lookupMediaPrice('Flux 1.1 Pro', 'flux1-1-pro', 'speech'), null)
})

test('unknown model configurations stay unpriced unless upstream supplies a price', () => {
  const raw = { id: 'new-image', name: 'GPT Image 2.6 Sunburst (max)', slug: 'gpt-image-2' }
  const unknown = normalizeMediaModel(raw, 'image')
  assert.equal(unknown.pricing.price_unit, null)
  const published = normalizeMediaModel({ ...raw, pricing: { price_unit: 99, price_unit_label: 'per_1k_images' } }, 'image')
  assert.equal(published.pricing.price_unit, 99)
  assert.equal(published.pricing.provenance.estimated, false)
  const supported = normalizeMediaModel({ id: 'flux', name: 'Flux 1.1 Pro', pricing: { price_unit: 0, price_unit_label: 'per_1k_images' } }, 'image')
  assert.equal(supported.pricing.price_unit, 0)
  assert.equal(supported.pricing.provenance.estimated, false)
})
