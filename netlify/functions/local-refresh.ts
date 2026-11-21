import type { Config } from '@netlify/functions'
import { localSnapshot } from '../lib/localCache'
export default async () => { await localSnapshot(20 * 3600000) }
export const config: Config = { schedule: '40 4 * * *' }
