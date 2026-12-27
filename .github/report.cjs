const fs = require('node:fs')
const marker = '<!-- bloodforge-action:report -->'
const metrics = [
  ['Throughput (req/s)', 'rps'],
  ['p50 (us)', 'p50_us'],
  ['p95 (us)', 'p95_us'],
  ['p99 (us)', 'p99_us'],
  ['Error rate (%)', 'error_rate_pct']
]

function parseReport(input) {
  const r = JSON.parse(input)
  for (const key of ['total_requests', 'errors', 'timeouts', 'duration_us', ...metrics.map(m => m[1])]) {
    if (!Number.isFinite(r[key]) || r[key] < 0) throw Error('Invalid report field ' + key)
  }
  if (typeof r.dry_run !== 'boolean' || r.partial !== false ||
      !['open_loop', 'closed_loop'].includes(r.mode) || ![0, 2].includes(r.exit_code)) {
    throw Error('Expected a completed Bloodforge report')
  }
  return r
}

// Keep scenario names, URLs and free-form text out of public Markdown.
function summary(r, base) {
  if (base && (r.mode !== base.mode || r.dry_run !== base.dry_run || r.duration_us !== base.duration_us)) {
    throw Error('Use the same load mode, duration and simulation setting for both reports')
  }
  const fmt = n => String(Number(n.toFixed(3)))
  const lines = [
    marker, '### Bloodforge · ' + (r.dry_run ? 'Simulation' : 'Live HTTP'),
    '', '**Thresholds ' + (r.exit_code === 0 ? 'PASS' : 'FAIL') + '** · ' + r.mode +
      ' · ' + r.duration_us / 1e6 + ' s · ' + r.total_requests + ' requests · ' +
      r.errors + ' errors · ' + r.timeouts + ' timeouts', '',
    base ? 'Metric | Baseline | Current | Delta | Change | Result' : 'Metric | Current',
    base ? '--- | ---: | ---: | ---: | ---: | ---' : '--- | ---:'
  ]
  for (const [label, key] of metrics) {
    const now = r[key]
    if (!base) { lines.push(label + ' | ' + fmt(now)); continue }
    const old = base[key]
    const delta = now - old
    const better = (delta > 0) === (key === 'rps')
    const moreErrors = r.error_rate_pct > base.error_rate_pct || r.timeouts > base.timeouts
    const result = delta === 0 ? 'unchanged' : !better ? 'regressed'
      : moreErrors && key !== 'error_rate_pct' ? 'review' : 'improved'
    lines.push([label, fmt(old), fmt(now), fmt(delta), old ? fmt(100 * delta / old) + '%' : 'n/a', result].join(' | '))
  }
  if (r.errors > 0) {
    lines.push('', 'Failed requests count toward throughput and latency. Check errors and timeouts before interpreting a speedup.')
  }
  return lines.join('\n') + '\n'
}

async function comment(api, number, body) {
  for (let page = 1; ; page++) {
    const comments = await api('GET', '/issues/' + number + '/comments?per_page=100&page=' + page)
    const existing = comments.find(c => c.user?.login === 'github-actions[bot]' && c.body?.startsWith(marker))
    if (existing) return api('PATCH', '/issues/comments/' + existing.id, body)
    if (comments.length < 100) return api('POST', '/issues/' + number + '/comments', body)
  }
}

async function main() {
  const env = process.env
  const text = summary(parseReport(env.INPUT_REPORT), env.INPUT_BASELINE && parseReport(env.INPUT_BASELINE))
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text)
  if (!env.INPUT_TOKEN || env.GITHUB_EVENT_NAME !== 'pull_request') return
  const pr = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8')).pull_request
  if (pr.head.repo?.full_name !== env.GITHUB_REPOSITORY) return
  await comment(async (method, path, body) => {
    const response = await fetch(env.GITHUB_API_URL + '/repos/' + env.GITHUB_REPOSITORY + path, {
      method, redirect: 'error',
      headers: { Authorization: 'Bearer ' + env.INPUT_TOKEN, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify({ body }) : undefined
    })
    if (!response.ok) throw Error('GitHub comment request failed with HTTP ' + response.status)
    return response.json()
  }, pr.number, text)
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
module.exports = { parseReport, summary, comment }
