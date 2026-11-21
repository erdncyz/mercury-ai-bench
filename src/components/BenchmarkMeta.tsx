import { useI18n } from '../i18n/I18nProvider'
import { benchmarkDigits } from '../lib/benchmarks'
import { formatScore } from '../lib/ranking'
import type { BenchmarkResult } from '../types/models'

export function BenchmarkMeta({ benchmark }: { benchmark?: BenchmarkResult }) {
  const { t, locale } = useI18n()
  if (!benchmark) return null
  const results = benchmark.components ?? [benchmark]
  const sources = [...new Set(results.map((result) => result.source))].join(', ')
  const date = (value: string | null | undefined) => {
    if (value && /^\d{4}-\d{2}(?:-\d{2})?$/.test(value)) return value
    const at = Date.parse(value ?? '')
    return Number.isFinite(at) ? new Date(at).toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US') : t('notPublished')
  }
  return (
    <details className="mt-1 max-w-md text-[11px] text-mercury-mute">
      <summary className="cursor-pointer">{benchmark.components ? `${t('combinedScore')} · ` : ''}{sources}{benchmark.historical ? ` · ${t('historicalData')}` : ''}</summary>
      {benchmark.components && <p className="mt-2 leading-relaxed">{t('combinedMethodology')}</p>}
      <ul className="mt-2 space-y-3 whitespace-normal">
        {results.map((result) => (
          <li key={result.id}>
            <a href={result.sourceUrl} target="_blank" rel="noreferrer" className="text-cyan hover:underline">{result.source} · {result.label}</a>
            {' · '}{formatScore(result.score, benchmarkDigits(result))} {result.unit}
            <p>{t('benchmarkVersion')}: {result.version ?? t('notPublished')}</p>
            {result.configuration && <p>{result.configuration}</p>}
            <p>{t('dataCollected')}: {date(result.collectedAt)}</p>
            <p>{t('evaluationDate')}: {date(result.evaluatedAt)}</p>
            {result.publishedAt && <p>{t('resultPublished')}: {result.publishedAt}</p>}
          </li>
        ))}
      </ul>
    </details>
  )
}
