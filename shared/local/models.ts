export type LocalFormat = 'MLX' | 'GGUF'
export interface LocalModel {
  id: string; repo: string; revision: string; format: LocalFormat; quant: string
  bytes: number; files: string[]; modifiedAt: string; collectedAt: string
  downloads: number; baseModel: string | null; license: string | null
  kvBytesPerToken: number | null; maxContext: number | null
}
export interface LocalBenchmark {
  id: string; model: string; revision: string; precision: string; submittedAt: string | null
  average: number; metrics: Record<string, number>
}
export interface LocalSnapshot {
  models: LocalModel[]; benchmarks: LocalBenchmark[]; checkedAt: string
  sources: { id: string; fetchedAt: string | null; status: 'ok' | 'stale' | 'unavailable' }[]
}
export interface Device { backend: 'apple' | 'gpu' | 'cpu'; ram: number; vram: number; reserve: number; context: number }
export const GIB = 1024 ** 3
export function estimateFit(model: LocalModel, device: Device) {
  const valid = [device.ram, device.vram, device.reserve, device.context].every(Number.isFinite) && device.ram > 0 && device.vram >= 0 && device.reserve >= 0 && device.context > 0
  const capacity = device.backend === 'gpu' ? device.vram : device.ram
  const available = Math.max(0, capacity - device.reserve)
  const weights = model.bytes / GIB
  const kv = model.kvBytesPerToken == null ? null : model.kvBytesPerToken * device.context / GIB
  const required = kv == null ? null : weights * 1.15 + kv + 0.5
  const compatible = model.format !== 'MLX' || device.backend === 'apple'
  const contextSupported = model.maxContext == null || device.context <= model.maxContext
  const status = !valid || !compatible || !contextSupported ? 'unsupported' : weights > available ? 'too-large' : required == null ? 'unknown' : required <= available * 0.85 ? 'comfortable' : required <= available ? 'tight' : 'too-large'
  return { status, available, weights, kv, required } as const
}
