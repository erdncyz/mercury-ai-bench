import { useSearchParams } from 'react-router-dom'
import { PageShell } from '../components/PageShell'
import { RepoGrid } from '../components/RepoGrid'
import { usePulse } from '../hooks/usePulse'
import { useI18n } from '../i18n/I18nProvider'
import type { MessageKey } from '../i18n/messages'
import { parseToolKind, toolRepos, type ToolKind } from '../lib/tools'

const FILTERS: { kind: ToolKind; label: MessageKey; hint: MessageKey }[] = [
  { kind: 'all', label: 'toolsAll', hint: 'toolsAllHint' },
  { kind: 'skills', label: 'toolsSkills', hint: 'toolsSkillsHint' },
  { kind: 'agents', label: 'toolsAgents', hint: 'toolsAgentsHint' },
  { kind: 'mcp', label: 'toolsConnections', hint: 'toolsConnectionsHint' },
  { kind: 'trendingDaily', label: 'toolsTrending', hint: 'toolsTrendingHint' },
]
export function ToolsPage() {
  const { t } = useI18n()
  const { data, loading, error, refresh } = usePulse()
  const partial = data?.errors?.some(message => message.startsWith('GitHub'))
  const [params, setParams] = useSearchParams()
  const kind = parseToolKind(params.get('kind'))
  const trending = kind === 'trendingDaily' || kind === 'trendingWeekly'
  const active = FILTERS.find(filter => filter.kind === kind || (trending && filter.kind === 'trendingDaily'))!
  const setKind = (next: ToolKind) => {
    const p = new URLSearchParams(params)
    if (next === 'all') p.delete('kind')
    else p.set('kind', next)
    setParams(p, { replace: true })
  }
  return <PageShell fetchedAt={data?.fetchedAt} source={data?.source} wide>
    <header className="mb-6">
      <h1 className="font-display text-4xl text-mercury md:text-5xl">{t('navTools')}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mercury-mute">{t('toolsIntro')}</p>
      {partial && !error && <p className="mt-3 text-xs text-gold" role="status">{t('toolsPartialHint')}</p>}
      {error && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-mercury-mute"><p role="status">{t('pulseError')}</p><button className="min-h-11 rounded-lg border border-white/10 px-3 text-cyan" onClick={() => void refresh()}>{t('toolsRetry')}</button></div>}
    </header>
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('toolsCategory')}>
      {FILTERS.map(filter => <button key={filter.kind} type="button" aria-pressed={active.kind === filter.kind} onClick={() => setKind(filter.kind)} className={`min-h-11 rounded-full border px-4 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-cyan ${active.kind === filter.kind ? 'border-cyan/40 bg-cyan/10 text-cyan' : 'border-white/10 text-mercury-mute hover:text-mercury'}`}>
        {t(filter.label)}{!loading && data && <span className="ml-2 text-xs opacity-60">{toolRepos(data.repos, filter.kind === 'trendingDaily' && trending ? kind : filter.kind).length}</span>}
      </button>)}
    </div>
    <p className="mb-5 max-w-3xl text-sm leading-relaxed text-mercury-mute">{t(active.hint)}</p>
    {trending && <div className="mb-5 flex gap-2" role="group" aria-label={t('trendingShort')}>{(['trendingDaily', 'trendingWeekly'] as const).map(period => <button key={period} type="button" aria-pressed={kind === period} onClick={() => setKind(period)} className={`min-h-11 rounded-lg border px-3 text-xs ${kind === period ? 'border-cyan/40 text-cyan' : 'border-white/10 text-mercury-mute'}`}>{t(period)}</button>)}</div>}
    <RepoGrid key={kind} repos={toolRepos(data?.repos, kind)} loading={loading} aiFilter={trending} />
  </PageShell>
}
