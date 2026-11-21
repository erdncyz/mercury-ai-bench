import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseToolKind, toolRepos } from '../src/lib/tools.ts'
import { repoCategories, isAiRepository } from '../shared/repoCategories.ts'
const repo = (fullName,stars,topics=[],description='') => ({id:fullName,name:fullName.split('/')[1],fullName,stars,topics,description})
const repos={skills:[repo('a/One',10,['agent-skills']),repo('shared/Repo',20,['agent-skills'])],agents:[repo('SHARED/repo',25,['agent-skills'])],mcp:[repo('a/Connection',30,['mcp-server'])],trendingDaily:[repo('fresh/First',1),repo('old/Second',500)],trendingWeekly:[]}
test('unified tools include all three categories once, sorted by stars',()=>{
 assert.deepEqual(toolRepos(repos,'all').map(r=>r.fullName),['a/Connection','SHARED/repo','a/One'])
})
test('category filters stay separate and trending preserves source order',()=>{
 assert.deepEqual(toolRepos(repos,'mcp').map(r=>r.fullName),['a/Connection'])
 assert.deepEqual(toolRepos(repos,'trendingDaily').map(r=>r.fullName),['fresh/First','old/Second'])
 assert.deepEqual(toolRepos(undefined,'all'),[])
 assert.equal(parseToolKind('trendingWeekly'),'trendingWeekly')
 assert.equal(parseToolKind('garbage'),'all')
})
test('discovery bucket and generic AI or Codex mentions cannot assign a category',()=>{
 const noise=repo('x/Stock',100,[],'Stock analysis with AI, Codex and MCP support')
 assert.deepEqual(repoCategories(noise),[])
 assert.deepEqual(toolRepos({...repos,skills:[noise],agents:[],mcp:[]},'all'),[])
})
test('real Gemini CLI metadata is an agent, not a skills pack or server despite overlapping tags',()=>{
 const gemini=repo('google-gemini/gemini-cli',100,['ai','ai-agents','cli','gemini','gemini-api','mcp-client','mcp-server'],'An open-source AI agent that brings the power of Gemini directly into your terminal.')
 assert.deepEqual(repoCategories(gemini),['agents'])
 assert.equal(toolRepos({...repos,skills:[gemini],agents:[],mcp:[]},'agents')[0].fullName,gemini.fullName)
 assert.deepEqual(toolRepos({...repos,skills:[gemini],agents:[],mcp:[]},'mcp'),[])
})
test('MCP server evidence beyond the first six topics is retained; serving agents does not make an agent',()=>{
 const context=repo('upstash/context7',100,['llm','mcp','vibe-coding','typescript','docs','search','mcp-server'],'Context7 Platform -- Up-to-date docs for AI agents')
 assert.deepEqual(repoCategories(context),['mcp'])
 const n8n=repo('n8n-io/n8n',100,['ai','mcp-client','mcp-server'],'Fair-code workflow automation platform with native AI capabilities.')
 assert.deepEqual(repoCategories(n8n),[])
})
test('explicit skills and server descriptions qualify without broad AI words',()=>{
 assert.deepEqual(repoCategories(repo('anthropics/skills',100,['agent-skills'],'Public repository for Agent Skills')),['skills'])
 assert.deepEqual(repoCategories(repo('x/db',10,[],'An MCP server for PostgreSQL')),['mcp'])
 assert.deepEqual(repoCategories(repo('x/agent',10,[],'An agent framework with reusable skills and an MCP server')),['skills','agents','mcp'])
})
test('deduplicating cached bucket entries preserves all category evidence',()=>{
 const d={...repos,skills:[repo('x/dual',10,['agent-skills'])],agents:[],mcp:[repo('X/dual',20,['mcp-server'],'An MCP server with agent skills')]}
 assert.equal(toolRepos(d,'skills').length,1)
 assert.equal(toolRepos(d,'mcp').length,1)
 assert.equal(toolRepos(d,'all').length,1)
})
test('AI trending heuristic does not confuse human skills or SSH agents with AI',()=>{
 assert.equal(isAiRepository(repo('x/skills',5,[],'Interview skills and personal development')),false)
 assert.equal(isAiRepository(repo('x/ssh-agent',5,[],'An SSH authentication agent')),false)
 assert.equal(isAiRepository(repo('x/model',5,[],'Local LLM inference')),true)
})
test('source pipeline preserves every topic and reclassifies search results before publishing',async()=>{
 const {fetchPulse,mergeWithPrevious}=await import('../shared/pulse.ts')
 const savedFetch=globalThis.fetch
 const server={id:1,name:'search-mcp',full_name:'x/search-mcp',html_url:'https://github.com/x/search-mcp',description:'Search documents for AI agents',stargazers_count:20,language:'TypeScript',topics:['search','docs','api','typescript','llm','database','mcp-server']}
 const noise={...server,id:2,name:'generic-app',full_name:'x/generic-app',description:'An app with Codex and MCP support',topics:['ai','mcp']}
 globalThis.fetch=async(url)=>String(url).startsWith('https://api.github.com/search/repositories?')?Response.json({items:[server,noise]}):new Response('',{status:503})
 let result
 try{ result=await fetchPulse() }finally{globalThis.fetch=savedFetch}
 assert.equal(result.repos.mcp.length,1)
 assert.equal(result.repos.mcp[0].topics.length,7)
 assert.equal(result.repos.skills.length,0)
 assert.equal(result.repos.agents.length,0)
 const empty={...result,repos:{skills:[],agents:[],mcp:[],trendingDaily:[],trendingWeekly:[]}}
 const old={...empty,repos:{...empty.repos,skills:[repo('x/generic-app',100,['ai'],'An app with Codex support')],agents:[result.repos.mcp[0]]}}
 const merged=mergeWithPrevious(empty,old)
 assert.equal(merged.repos.skills.length,0)
 assert.equal(merged.repos.agents.length,0)
 assert.equal(merged.repos.mcp.length,1)
})
test('skills for coding agents are not agent frameworks themselves',()=>{
 for(const [name,description] of [
  ['x/social-media-research-skills','AI agent skills for social media research. Works with Claude, Codex, Gemini CLI.'],
  ['x/logo-design-skill','A comprehensive logo-design skill for Claude, Gemini CLI, Codex and other AI agents.'],
  ['x/game-skills','Make games with your AI coding agent: 79 game-dev skills.'],
 ]) assert.deepEqual(repoCategories(repo(name,10,['agent-skills','ai-agents'],description)),['skills'])
})
test('memory plugins and code intelligence serving agents are not themselves agents',()=>{
 const examples=[
  ['x/codebase-memory-mcp','Local code intelligence for developers and AI agents. Connect code, docs and infrastructure.'],
  ['x/context-mode',"Free, local plugin that keeps tool output out of your coding agent's context window. Works with Claude Code, Codex, Gemini CLI."],
  ['x/Trail-Code','One shared memory for every coding agent on your team. Claude Code, Cursor and Codex get a map of your code.'],
 ]
 for(const [name,description] of examples) assert.equal(repoCategories(repo(name,10,['ai-agents'],description)).includes('agents'),false)
 assert.deepEqual(repoCategories(repo('langchain-ai/langgraph',100,['ai-agents'],'Build resilient agents.')),['agents'])
})
