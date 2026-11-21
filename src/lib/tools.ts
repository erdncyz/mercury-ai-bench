import type { PulsePayload, RepoItem } from '../../shared/pulse'
import { repoCategories, isAiRepository } from '../../shared/repoCategories.ts'

export type ToolKind = 'all' | 'skills' | 'agents' | 'mcp' | 'trendingDaily' | 'trendingWeekly'
export function parseToolKind(value: string | null): ToolKind {
  return ['all', 'skills', 'agents', 'mcp', 'trendingDaily', 'trendingWeekly'].includes(value ?? '') ? value as ToolKind : 'all'
}
export function toolRepos(repos: PulsePayload['repos'] | undefined, kind: ToolKind): RepoItem[] {
  if (!repos) return []
  const trending = kind === 'trendingDaily' || kind === 'trendingWeekly'
  const pool = trending ? repos[kind] : [...repos.skills, ...repos.agents, ...repos.mcp]
  const unique = new Map<string, RepoItem>()
  for (const repo of pool) {
    const key = repo.fullName.toLowerCase()
    const previous = unique.get(key)
    if (!previous) unique.set(key, repo)
    else unique.set(key, { ...(repo.stars > previous.stars ? repo : previous), topics: [...new Set([...previous.topics, ...repo.topics])] })
  }
  const rows = [...unique.values()].filter(repo => trending || (kind === 'all' ? repoCategories(repo).length > 0 : repoCategories(repo).includes(kind)))
  return trending ? rows.map(repo => ({ ...repo, ai: isAiRepository(repo) })) : rows.sort((a,b) => b.stars - a.stars || a.fullName.localeCompare(b.fullName))
}
