const test = require('node:test')
const assert = require('node:assert/strict')
const { parseReport, summary, comment } = require('./report.cjs')
const base = parseReport(JSON.stringify(require('../examples/health.baseline.json')))

test('standalone summary only includes known metrics', () => {
  const text = summary({ ...base, name: '@someone', violations: ['@team'] })
  assert.match(text, /Simulation/)
  assert.match(text, /Thresholds PASS/)
  assert.doesNotMatch(text, /Baseline|@/)
})

test('failed thresholds still produce a diff with correctly oriented changes', () => {
  const text = summary({ ...base, exit_code: 2, p95_us: base.p95_us + 100, rps: base.rps + 10 }, base)
  assert.match(text, /Thresholds FAIL/)
  assert.match(text, /Throughput .*improved/)
  assert.match(text, /p95 .*regressed/)
  assert.match(text, /p99 .*unchanged/)
})

test('short timeouts cannot be reported as a latency improvement', () => {
  const text = summary({ ...base, exit_code: 2, errors: 874, timeouts: 874,
    error_rate_pct: 87.4, p95_us: 1000 }, base)
  assert.match(text, /p95 .*review/)
  assert.match(text, /Error rate .*n\/a .*regressed/)
  assert.match(text, /Failed requests count/)
})

test('reject incomplete or incomparable reports', () => {
  for (const change of [{ partial: true }, { p95_us: 'invalid' }, { exit_code: 1 }]) {
    assert.throws(() => parseReport(JSON.stringify({ ...base, ...change })))
  }
  for (const change of [{ mode: 'closed_loop' }, { dry_run: false }, { duration_us: 1 }]) {
    assert.throws(() => summary({ ...base, ...change }, base))
  }
})

test('create one comment without overwriting a user comment', async () => {
  const body = summary(base)
  const api = async (method, path, data) => method === 'GET'
    ? [{ id: 1, user: { login: 'user' }, body }] : [method, path, data]
  assert.deepEqual(await comment(api, 7, body), ['POST', '/issues/7/comments', body])
})

test('update the bot comment even when it is on the next page', async () => {
  const body = summary(base)
  const api = async (method, path, data) => {
    if (method !== 'GET') return [method, path, data]
    if (path.endsWith('page=1')) return Array(100).fill({ body: 'other comment' })
    return [{ id: 42, user: { login: 'github-actions[bot]' }, body }]
  }
  assert.deepEqual(await comment(api, 7, body), ['PATCH', '/issues/comments/42', body])
})
