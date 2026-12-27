// Run from the project root. Only the ephemeral loopback fixture receives requests.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { execFile } = require('node:child_process')
const run = require('node:util').promisify(execFile)
const exe = process.env.BENCH_EXE || path.resolve(process.platform === 'win32' ? 'bloodforge.exe' : 'bloodforge')
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bloodforge-bench-'))
const tools = ['bloodforge', 'oha', 'k6']
let received = 0
const server = http.createServer((req, res) => {
  assert.equal(req.method, 'GET')
  assert.equal(req.url, '/health')
  assert.equal(req.httpVersion, '1.1')
  received++
  res.setHeader('Content-Length', '2')
  res.end('ok')
})

async function measure(tool, round) {
  const seconds = round ? 5 : 1
  const duration = seconds + 's'
  const port = String(server.address().port)
  const url = 'http://127.0.0.1:' + port + '/health'
  const file = path.join(dir, tool + '-' + round + '.json')
  const options = { timeout: 30000, windowsHide: true, env: { ...process.env, BENCH_PORT: port } }
  received = 0
  let count, p95
  if (tool === 'bloodforge') {
    await run(exe, ['run', url, '--no-ui', '-c', '8', '-d', duration, '--db', path.join(dir, 'runs.db'), '--out', file], options)
    const r = JSON.parse(fs.readFileSync(file))
    assert.equal(r.errors, 0)
    assert.equal(r.partial, false)
    count = r.total_requests
    p95 = r.p95_us
  } else if (tool === 'oha') {
    const { stdout } = await run('oha', ['-c', '8', '-z', duration, '-w', '-t', '2s', '--no-tui', '--output-format', 'json', url], options)
    fs.writeFileSync(file, stdout)
    const r = JSON.parse(stdout)
    assert.equal(r.summary.successRate, 1)
    count = r.statusCodeDistribution['200']
    p95 = r.latencyPercentiles.p95 * 1e6
  } else {
    await run('k6', ['run', '--no-usage-report', '--quiet', '--vus', '8', '--duration', duration, '--summary-export', file, 'bench/k6.js'], options)
    const { metrics } = JSON.parse(fs.readFileSync(file))
    assert.equal(metrics.http_req_failed.value, 0)
    count = metrics.http_reqs.count
    p95 = metrics.http_req_duration['p(95)'] * 1000
  }
  assert.ok(count > 0 && Number.isFinite(p95))
  assert.equal(count, received, tool + ' count disagrees with the fixture')
  if (round) console.log([round, tool, count, (count / seconds).toFixed(1), p95.toFixed(1)].join(','))
}

server.listen(0, '127.0.0.1', async () => {
  console.error('Raw reports in ' + dir)
  try {
    for (const tool of tools) await measure(tool, 0)
    console.log('round,tool,requests,requests_per_s,p95_us')
    for (let i = 0; i < tools.length; i++) {
      for (let j = 0; j < tools.length; j++) await measure(tools[(i + j) % tools.length], i + 1)
    }
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    server.close()
  }
})
