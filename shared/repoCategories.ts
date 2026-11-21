import type { RepoItem } from './pulse.ts'

export type RepoCategory = 'skills' | 'agents' | 'mcp'
type RepoMetadata = Pick<RepoItem, 'name' | 'fullName' | 'description' | 'topics'>
const SKILL_TOPICS = new Set(['agent-skills', 'claude-skills', 'codex-skills', 'openclaw-skills', 'cursor-skills', 'ai-skills'])
const AGENT_TOPICS = new Set(['ai-agent', 'ai-agents', 'llm-agent', 'llm-agents', 'agent-framework', 'agentic-framework', 'agentic-ai', 'autonomous-agents', 'coding-agent'])
const MCP_TOPICS = new Set(['mcp-server', 'mcp-servers', 'model-context-protocol-server'])
const AI_CONTEXT = /\b(?:ai|llms?|mcp|claude|codex|openclaw|copilot|gemini|chatgpt|language models?|coding assistants?)\b/i

/** Categories require purpose-specific evidence; discovery query membership is never evidence. */
export function repoCategories(repo: RepoMetadata): RepoCategory[] {
  const name = repo.name.toLowerCase()
  const text = `${repo.name} ${repo.description ?? ''}`
  const topics = new Set((repo.topics ?? []).map(topic => topic.toLowerCase()))
  const has = (allowed: Set<string>) => [...topics].some(topic => allowed.has(topic))
  const skills = has(SKILL_TOPICS)
    || /\bskill\.md\b/i.test(text)
    || /(?:agent|claude|codex|openclaw|cursor)[-_ ]skills?\b/i.test(name)
    || (AI_CONTEXT.test(text) && /\b(?:reusable|installable|custom|agent)\s+skills?\b|\bskills?\s+(?:for|to teach)\b/i.test(text))
  const mcpPurpose = /\bmcp[-_\s]+servers?\b|\bservers?[-_\s]+(?:for[-_\s]+)?mcp\b|\bmodel context protocol[-_\s]+servers?\b/i.test(text)
  const agentSubject = text.replace(/\b(?:for|with|by|to|of)\s+(?:(?:developers\s+and|your|every|other|each|all|our|the|an?|any|external)\s+)*(?:ai|llm|coding|intelligent)[-_\s]+agents?\b/gi, '')
  const agentFramework = /\bagent(?:ic)?[-_\s]+(?:framework|platform|runtime|harness|orchestrat\w*)\b|\b(?:framework|platform|runtime|harness)\s+for\s+(?:ai\s+|llm\s+)?agents?\b/i.test(text)
  // Skills for an AI agent are not themselves an agent runtime.
  const agentPurpose = agentFramework || (!skills && /\b(?:ai|llm|autonomous|coding|intelligent)[-_\s]+agents?\b/i.test(agentSubject))
  const hostPurpose = /\bworkflow automation\b|\bcode editor\b|\bcoding assistant\b|\bmcp[-_\s]+(?:client|host)\b/i.test(text)
  // A client/host merely supporting MCP is not an MCP server.
  const mcp = mcpPurpose || (has(MCP_TOPICS) && !skills && !agentPurpose && !hostPurpose)
  // Generic agents/assistants and names of supported AI tools do not establish an agent runtime.
  const agents = agentPurpose || (has(AGENT_TOPICS) && !skills && !mcp && /\b(?:build|run|deploy|orchestrate|create)\b[^.!?]{0,45}\bagents?\b/i.test(text))
  return [...(skills ? ['skills' as const] : []), ...(agents ? ['agents' as const] : []), ...(mcp ? ['mcp' as const] : [])]
}

export function isAiRepository(repo: RepoMetadata): boolean {
  return repoCategories(repo).length > 0 || AI_CONTEXT.test(`${repo.name} ${repo.description ?? ''} ${repo.topics.join(' ')}`)
    || /\b(?:mcp|machine[- ]learning|deep[- ]learning|neural[- ]network|artificial[- ]intelligence|rag|diffusion|transformers)\b/i.test(`${repo.name} ${repo.description ?? ''} ${repo.topics.join(' ')}`)
}
