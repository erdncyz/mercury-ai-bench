import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'

const bundle = await build({ entryPoints: ['src/lib/charts.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })
const { paretoFrontier } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const chartBundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { MemoryRouter } from 'react-router-dom';
      import { I18nProvider } from './src/i18n/I18nProvider';
      import { FrontierChart } from './src/components/charts/FrontierChart';
      import { RankBars } from './src/components/charts/RankBars';
      export const renderChart = (models) => renderToStaticMarkup(React.createElement(I18nProvider, null,
        React.createElement(MemoryRouter, null, React.createElement(FrontierChart, { models, task: 'coding' }))));
      export const renderRankBars = (models) => renderToStaticMarkup(React.createElement(I18nProvider, null,
        React.createElement(MemoryRouter, null, React.createElement(RankBars, { models, task: 'coding' }))));`,
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
})
const chartModule = { exports: {} }
new Function('require', 'module', 'exports', chartBundle.outputFiles[0].text)(createRequire(import.meta.url), chartModule, chartModule.exports)
const { renderChart, renderRankBars } = chartModule.exports

const point = (id, price, score) => ({ id, name: id, score, model_creator: { name: 'Test' }, pricing: { price_1m_blended_3_to_1: price } })

test('a worse model at the same price is never marked efficient', () => {
  const cheap = point('cheap', 1, 20)
  const worse = point('worse', 2, 30)
  const better = point('better', 2, 70)
  const expensive = point('expensive', 3, 60)
  const rows = [cheap, worse, better, expensive]
  assert.deepEqual(paretoFrontier(rows, 'coding').map((m) => m.id), ['cheap', 'better'])
  assert.deepEqual(paretoFrontier([...rows].reverse(), 'coding').map((m) => m.id), ['cheap', 'better'])
})

test('chart renders efficient candidates beyond the first 48 rows', () => {
  const dominated = Array.from({ length: 48 }, (_, i) => point(`dominated-${i}`, 10 + i, 40))
  const efficient = point('Efficient (high)', 1, 80)
  const markup = renderChart([...dominated, efficient])
  assert.match(markup, /aria-label="Efficient \(high\)"/)
  assert.equal((markup.match(/role="link"/g) ?? []).length, 49)
})

test('score ladder ranks by performance even when passed price order and keeps effort labels', () => {
  const cheap = point('Model (low)', 1, 20)
  const best = point('Model (high)', 4, 90)
  const markup = renderRankBars([cheap, best])
  assert.ok(markup.indexOf('Model (high)') < markup.indexOf('Model (low)'))
  assert.match(markup, /Model \(high\)/)
  assert.match(markup, /Model \(low\)/)
})
