// Refreshes the bundled fallback datasets from the live Artificial Analysis API.
// Runs automatically before every build; exits 0 (keeping the old files) if the key is missing or the API fails.
// The free tier allows only 100 requests / 24h (each refresh ~6–12), so it skips when the snapshot is recent
// (set REFRESH_FALLBACK=force to override) and stops at the first 429.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fetchModels, payloadAgeMs } from '../shared/aaModels.ts'

const root = resolve(import.meta.dirname, '..')
const MAX_AGE_MS = 20 * 60 * 60 * 1000
const targets = [
  resolve(root, 'src/data/fallback-models.json'),
  resolve(root, 'netlify/functions/fallback-models.json'),
]

function loadKey() {
  if (process.env.ARTIFICIAL_ANALYSIS_API_KEY) return process.env.ARTIFICIAL_ANALYSIS_API_KEY
  try {
    const text = readFileSync(resolve(root, '.env'), 'utf8')
    return text.match(/^ARTIFICIAL_ANALYSIS_API_KEY=(.+)$/m)?.[1]?.trim()
  } catch {
    return undefined
  }
}

/** State saved by the Vite dev route; reused to avoid API calls (fresh snapshot or an active 429 cooldown). */
function devCache() {
  for (const path of ['.cache/mercury/aa-models.json', 'node_modules/.cache/mercury/aa-models.json']) {
    try {
      return JSON.parse(readFileSync(resolve(root, path), 'utf8'))
    } catch {
      // try next
    }
  }
  return {}
}

function devSnapshot(cache) {
  const { snapshot } = cache
  if (!snapshot?.payload?.language?.length || !['image', 'speech', 'video'].every((kind) => Array.isArray(snapshot.payload[kind]))) return null
  return { ...snapshot, age: payloadAgeMs(snapshot.payload) }
}

function snapshotAgeMs() {
  try {
    const { fetchedAt } = JSON.parse(readFileSync(targets[0], 'utf8'))
    return payloadAgeMs({ fetchedAt })
  } catch {
    return Infinity
  }
}

async function main() {
  const apiKey = loadKey()
  if (!apiKey) {
    console.warn('[refresh-fallback] ARTIFICIAL_ANALYSIS_API_KEY not set; keeping existing fallback files.')
    return
  }

  const age = snapshotAgeMs()
  const force = process.env.REFRESH_FALLBACK === 'force'
  if (!force && age < MAX_AGE_MS) {
    console.log(`[refresh-fallback] Snapshot is ${Math.round(age / 3600000)}h old; skipping to save API quota.`)
    return
  }

  const cache = devCache()
  const dev = devSnapshot(cache)
  if (!force && dev && dev.age < MAX_AGE_MS && dev.age < age) {
    const { language, image, speech, video = [], fetchedAt } = dev.payload
    const body = JSON.stringify({ fetchedAt, language, image, speech, video })
    for (const target of targets) writeFileSync(target, body)
    console.log(`[refresh-fallback] Reused the ${Math.round(dev.age / 3600000)}h-old dev snapshot (no API call).`)
    return
  }

  if (!force && cache.cooldownUntil > Date.now()) {
    console.log(`[refresh-fallback] API quota cooldown until ${new Date(cache.cooldownUntil).toLocaleString()}; keeping existing files.`)
    return
  }

  const result = await fetchModels(apiKey, cache.freeOnly)
  const cachePath = resolve(root, '.cache/mercury/aa-models.json')
  if (!result.ok) {
    const cooldownUntil = result.retryAt ?? Date.now() + 60 * 60 * 1000
    mkdirSync(dirname(cachePath), { recursive: true })
    writeFileSync(cachePath, JSON.stringify({ ...cache, freeOnly: result.freeOnly, cooldownUntil, lastReason: result.reason }))
    console.warn(`[refresh-fallback] ${result.reason}; keeping existing fallback files.`)
    return
  }

  const { language, image, speech, video, fetchedAt } = result.payload
  const payload = { fetchedAt, language, image, speech, video }
  const body = JSON.stringify(payload)
  for (const target of targets) writeFileSync(target, body)
  mkdirSync(dirname(cachePath), { recursive: true })
  writeFileSync(cachePath, JSON.stringify({ snapshot: { payload: result.payload, savedAt: Date.parse(fetchedAt) }, freeOnly: result.freeOnly }))
  console.log(
    `[refresh-fallback] Wrote ${language.length} LLM / ${image.length} image / ${speech.length} speech models (${Math.round(body.length / 1024)} KB).`,
  )
}

main().catch((err) => {
  console.warn('[refresh-fallback] Failed, keeping existing fallback files:', err?.message ?? err)
})
