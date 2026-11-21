import type { Plugin } from 'vite'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { refreshLocal, localFresh } from './shared/local/sources.ts'
import type { LocalSnapshot } from './shared/local/models.ts'
export function localApiPlugin(): Plugin {
  let inflight: Promise<LocalSnapshot> | null = null
  return { name: 'local-ai-api', configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url?.split('?')[0] !== '/api/local-models') return next()
      if (req.method !== 'GET') { res.statusCode = 405; res.end(); return }
      const path = resolve(server.config.root, '.cache/mercury/local-models.json')
      inflight ??= (async () => {
        const candidates: LocalSnapshot[] = []
        for (const file of [path, resolve(server.config.root, 'src/data/local-models.json')]) try { candidates.push(JSON.parse(readFileSync(file, 'utf8'))) } catch { /* no cache */ }
        const previous = candidates.sort((a,b) => (Date.parse(b.checkedAt) || 0) - (Date.parse(a.checkedAt) || 0))[0]
        if (previous && localFresh(previous)) return previous
        const result = await refreshLocal(previous)
        mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(result))
        return result
      })().finally(() => { inflight = null })
      try { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(await inflight)) }
      catch { res.statusCode = 503; res.end('{}') }
    })
  } }
}
