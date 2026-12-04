/**
 * Artificial Analysis performance v3 (methodology 3.0.0).
 * From 10 December 2026 the deprecated `performance` object returns null.
 * Docs: https://artificialanalysis.ai/data-api/docs/reference
 *
 * Headline fields on model and provider `performance_v3` are means, not medians:
 * `mean_output_tokens_per_second`, `mean_time_to_first_token_seconds`,
 * `mean_time_to_first_answer_token_seconds`.
 * When that object is present, a null metric stays missing. Older snapshots and
 * the bundled fallback still store medians on `performance` or the model itself.
 */

export type PerformanceSource = 'v3' | 'legacy'

export interface PerformanceMetric {
  value: number | null
  /** Upstream field name. History uses the v3 name so means are not drawn as the old median series. */
  field: string
  source: PerformanceSource
}

export interface LanguagePerformance {
  outputTokensPerSecond: PerformanceMetric
  timeToFirstTokenSeconds: PerformanceMetric
  timeToFirstAnswerTokenSeconds: PerformanceMetric
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function plainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function readV3(v3: Record<string, unknown>, field: string): PerformanceMetric {
  return { value: finiteNumber(v3[field]), field, source: 'v3' }
}

function readLegacy(raw: Record<string, unknown>, legacy: Record<string, unknown> | null, keys: readonly string[]): PerformanceMetric {
  for (const place of legacy ? [legacy, raw] : [raw]) {
    for (const key of keys) {
      const value = finiteNumber(place[key])
      if (value != null) return { value, field: key, source: 'legacy' }
    }
  }
  return { value: null, field: keys[0], source: 'legacy' }
}

export function readLanguagePerformance(raw: Record<string, unknown>): LanguagePerformance {
  const v3 = plainObject(raw.performance_v3)
  const legacy = plainObject(raw.performance)
  const metric = (v3Field: string, legacyKeys: readonly string[]) =>
    v3 ? readV3(v3, v3Field) : readLegacy(raw, legacy, legacyKeys)
  return {
    outputTokensPerSecond: metric('mean_output_tokens_per_second', ['median_output_tokens_per_second']),
    timeToFirstTokenSeconds: metric('mean_time_to_first_token_seconds', ['median_time_to_first_token_seconds']),
    timeToFirstAnswerTokenSeconds: metric('mean_time_to_first_answer_token_seconds', [
      'median_time_to_first_answer_token_seconds',
      'median_time_to_first_answer_token',
    ]),
  }
}
