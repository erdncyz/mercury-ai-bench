import { readFileSync, writeFileSync } from 'node:fs'
import { refreshLocal, localFresh } from '../shared/local/sources.ts'
const path = new URL('../src/data/local-models.json', import.meta.url)
const previous = JSON.parse(readFileSync(path, 'utf8'))
if (!previous.sources.length || !localFresh(previous)) {
  const snapshot = await refreshLocal(previous)
  writeFileSync(path, JSON.stringify(snapshot))
  console.log('[local-ai]', snapshot.models.length, 'configurations;', snapshot.benchmarks.length, 'benchmark rows;', snapshot.sources)
} else console.log('[local-ai] Snapshot fresh; no requests.')
