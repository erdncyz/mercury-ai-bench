import type { LocalModel, LocalBenchmark, LocalSnapshot, LocalFormat } from './models.ts'
export const LOCAL_TTL = 86400000
const HF = 'https://huggingface.co'
export const LEADERBOARD_URL = `${HF}/datasets/open-llm-leaderboard/contents`
const validRepo = (id: unknown): id is string => typeof id === 'string' && /^[\w.-]+\/[\w.-]+$/.test(id)
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
type RecordData = Record<string, any>
async function json(url: string, fetcher: typeof fetch): Promise<any> {
  const res = await fetcher(url, { signal: AbortSignal.timeout(12000), headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}
export function kvSize(raw: RecordData): { kvBytesPerToken: number | null; maxContext: number | null } {
  const c = raw.text_config ?? raw
  const heads = c.num_attention_heads
  const kvHeads = c.num_key_value_heads ?? heads
  const dim = c.head_dim ?? (positive(heads) ? c.hidden_size / heads : null)
  const values = [c.num_hidden_layers, kvHeads, dim]
  const standard = c.kv_lora_rank == null && c.linear_num_value_heads == null && c.ssm_cfg == null && !/mamba|lfm/i.test(c.model_type ?? '') && (!Array.isArray(c.layer_types) || c.layer_types.every((type: string) => ['full_attention', 'sliding_attention'].includes(type)))
  return { kvBytesPerToken: standard && values.every(positive) ? 2 * 2 * c.num_hidden_layers * kvHeads * dim : null,
    maxContext: positive(c.max_position_embeddings) ? c.max_position_embeddings : null }
}
export function parseLocalModel(raw: RecordData, config: RecordData, format: LocalFormat, now: string): LocalModel[] {
  if (!validRepo(raw.id) || typeof raw.sha !== 'string' || !Array.isArray(raw.siblings) || raw.gated || raw.disabled) return []
  if (/(?:^|[-_/])draft(?:[-_/]|$)/i.test(raw.id) || raw.tags?.includes('peft')) return []
  const siblings = raw.siblings.filter((f: RecordData) => typeof f.rfilename === 'string')
  const groups: { quant: string; files: RecordData[] }[] = []
  if (format === 'MLX') {
    const files = siblings.filter((f: RecordData) => /^(?:model|weights)(?:-\d+-of-\d+)?\.safetensors$/.test(f.rfilename))
    const bits = config.quantization?.bits ?? config.quantization_config?.bits
    groups.push({ quant: raw.id.match(/(?:MXFP\d+(?:-Q\d+)?|OptiQ-\d+bit|W\d+A\d+|\d+bit)/i)?.[0] ?? (positive(bits) ? `${bits}-bit (config)` : 'MLX'), files })
  } else {
    for (const quant of ['Q4_K_M', 'Q6_K', 'Q8_0']) {
      const files = siblings.filter((f: RecordData) => new RegExp(`(?:[-._/])${quant}(?:-\\d+-of-\\d+)?\\.gguf$`, 'i').test(f.rfilename))
      if (files.length) groups.push({ quant, files })
    }
  }
  const base = raw.cardData?.base_model
  return groups.flatMap(({ quant, files }) => {
    if (!files.length || files.some(f => !positive(f.size))) return []
    const shards = files.map(f => f.rfilename.match(/-(\d+)-of-(\d+)\./))
    if (shards.some(Boolean) && (!shards.every(Boolean) || shards.some(s => Number(s![2]) !== files.length) || new Set(shards.map(s => s![1])).size !== files.length)) return []
    if (format === 'GGUF' && files.length > 1 && !shards.every(Boolean)) return []
    return [{ id: `${raw.id}:${quant}`, repo: raw.id, revision: raw.sha, format, quant,
      bytes: files.reduce((s, f) => s + f.size, 0), files: files.map(f => f.rfilename),
      modifiedAt: raw.lastModified ?? '', collectedAt: now, downloads: positive(raw.downloads) ? raw.downloads : 0,
      baseModel: validRepo(base) ? base : Array.isArray(base) && base.length === 1 && validRepo(base[0]) ? base[0] : null,
      license: typeof raw.cardData?.license === 'string' ? raw.cardData.license : null, ...kvSize(config) }]
  })
}
export function parseLeaderboard(data: RecordData): LocalBenchmark[] {
  if (!Array.isArray(data.rows) || data.partial === true) throw new Error('Incomplete HF leaderboard')
  return data.rows.flatMap(({ row }: RecordData) => {
    const average = row?.['Average ⬆️']
    if (!validRepo(row?.fullname) || typeof row.eval_name !== 'string' || row.Flagged !== false || row['Available on the hub'] !== true || typeof average !== 'number' || !Number.isFinite(average) || average < 0 || average > 100) return []
    const metrics = Object.fromEntries(['IFEval', 'BBH', 'MATH Lvl 5', 'GPQA', 'MUSR', 'MMLU-PRO'].flatMap(k => typeof row[k] === 'number' && Number.isFinite(row[k]) ? [[k, row[k]]] : []))
    return [{ id: row.eval_name, model: row.fullname, revision: row['Model sha'] ?? '', precision: row.Precision ?? '', submittedAt: row['Submission Date'] ?? null, average, metrics }]
  })
}
async function catalog(author: string, format: LocalFormat, now: string, fetcher: typeof fetch) {
  const lists = await Promise.all(['downloads', 'lastModified'].map(sort => json(`${HF}/api/models?author=${author}&pipeline_tag=text-generation&sort=${sort}&direction=-1&limit=4&full=true`, fetcher)))
  if (lists.some(list => !Array.isArray(list))) throw new Error('Invalid HF catalog')
  const ids = [...new Set(lists.flat().map(m => m.id).filter(validRepo))]
  const outcomes = await Promise.allSettled(ids.map(async id => {
    const raw = await json(`${HF}/api/models/${id}?blobs=true`, fetcher)
    let config: RecordData = {}
    try { config = await json(`${HF}/${id}/resolve/${raw.sha}/config.json`, fetcher) } catch { /* unknown memory overhead */ }
    if (!config.num_hidden_layers && !config.text_config) {
      const base = raw.cardData?.base_model
      const baseId = typeof base === 'string' ? base : Array.isArray(base) && base.length === 1 ? base[0] : null
      if (validRepo(baseId)) try { config = await json(`${HF}/${baseId}/resolve/main/config.json`, fetcher) } catch { /* gated or unpublished config */ }
    }
    return parseLocalModel(raw, config, format, now)
  }))
  // Retain a complete previous catalog if any model request failed.
  if (outcomes.some(o => o.status === 'rejected')) throw new Error('Incomplete HF catalog refresh')
  return outcomes.flatMap(o => o.status === 'fulfilled' ? o.value : [])
}
export async function refreshLocal(previous?: LocalSnapshot, fetcher: typeof fetch = fetch, now = new Date().toISOString()): Promise<LocalSnapshot> {
  const query = new URLSearchParams({ dataset: 'open-llm-leaderboard/contents', config: 'default', split: 'train', where: '"Flagged" = false AND "Available on the hub" = true', orderby: '"Average ⬆️" DESC', length: '100' })
  const outcomes = await Promise.allSettled([catalog('mlx-community', 'MLX', now, fetcher), catalog('bartowski', 'GGUF', now, fetcher), json(`https://datasets-server.huggingface.co/filter?${query}`, fetcher).then(parseLeaderboard)])
  const models: LocalModel[] = []; let benchmarks = previous?.benchmarks ?? []
  const sources = outcomes.map((o, i) => {
    const id = ['mlx', 'gguf', 'leaderboard'][i]
    const valid = o.status === 'fulfilled' && o.value.length > 0
    if (i < 2) models.push(...(valid ? o.value as LocalModel[] : previous?.models.filter(m => m.format === (i === 0 ? 'MLX' : 'GGUF')) ?? []))
    else if (valid) benchmarks = o.value as LocalBenchmark[]
    const old = previous?.sources.find(s => s.id === id)
    return { id, status: valid ? 'ok' as const : old?.fetchedAt ? 'stale' as const : 'unavailable' as const, fetchedAt: valid ? now : old?.fetchedAt ?? null }
  })
  return { models, benchmarks, checkedAt: now, sources }
}
export function localFresh(data: LocalSnapshot, now = Date.now()) {
  const age = now - Date.parse(data.checkedAt)
  return age >= 0 && age < (data.sources.every(s => s.status === 'ok') ? LOCAL_TTL : 3600000)
}
