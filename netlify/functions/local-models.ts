import type { Config } from '@netlify/functions'
import { localSnapshot } from '../lib/localCache'
export default async (request: Request) => request.method !== 'GET' ? new Response(null, { status: 405 }) : Response.json(await localSnapshot(), { headers: { 'Cache-Control': 'public, max-age=300' } })
export const config: Config = { path: '/api/local-models' }
