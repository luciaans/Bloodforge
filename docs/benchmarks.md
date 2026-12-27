# Windows loopback measurements

## 0.1.0 comparison

Windows x64, AMD Ryzen 7 6800H, 8 cores, Node.js 24.22.1. Bloodforge was built with Blood 0.0.23 in release mode and `BLOOD_CPU=x86-64`. The other clients were the official Windows amd64 binaries for [oha 1.17.0](https://github.com/hatoo/oha/releases/tag/v1.17.0) (standard build) and [k6 2.4.0](https://github.com/grafana/k6/releases/tag/v2.4.0).

| Client | Median requests/s | Range across runs | Median of reported p95 (µs) |
| --- | ---: | ---: | ---: |
| Bloodforge | 35,117.6 | 34,920.4–35,651.0 | 289.0 |
| oha | 35,864.8 | 35,011.4–36,339.6 | 280.2 |
| k6 | 29,086.4 | 28,976.8–29,093.8 | 1,006.6 |

All nine measured runs completed without errors. Client request counts matched the fixture. The median throughput of Bloodforge was about 2.1% below oha in this sample, with overlapping ranges. Three runs on a shared machine cannot establish a general ranking.

The [raw measurements](comparison.csv) use completed requests divided by the scheduled five seconds for all clients. Each client ran alone against a separate Node process on the same machine. The fixture answered HTTP/1.1 GET requests to `/health` over loopback with status 200, Content-Length 2 and the body `ok`. Connections were reusable, timeouts were two seconds, and each tool used eight workers, connections or virtual users with no think time. The script runs one unrecorded one-second warm-up per tool, then rotates the tool order across three rounds. Each invocation launches a new client process. Requests in flight may finish after the deadline.

The p95 column uses each client's own timers and percentile implementation. k6 reports `http_req_duration`, oha reports `latencyPercentiles.p95`, and Bloodforge reports its histogram estimate. The displayed values are medians of per-run percentiles. The clients have different timing boundaries and clock precision. Treat latency as diagnostic. These results include server overhead and do not measure remote services, TLS, dashboard rendering or long-term stability.

### Reproduce the comparison

Build Bloodforge as described in the [README](../README.md#build-from-source). Put Node.js 24, oha and k6 on PATH, then run from the repository root.

```powershell
node --version
oha --version
k6 version
node bench/compare.cjs | Set-Content -Encoding ascii comparison-local.csv
if ($LASTEXITCODE) { throw 'Incomplete benchmark' }
Import-Csv comparison-local.csv | Format-Table
```

The [harness](../bench/compare.cjs) binds an ephemeral port on 127.0.0.1 and prints the temporary directory holding client reports to stderr. The [k6 script](../bench/k6.js) uses the same port. Set `BENCH_EXE` to select a different local Bloodforge build. Runs stop on a reported error or a count mismatch. Only update the checked-in CSV with a reviewed full set of measurements.

## Earlier single-client tests

The historical measurements below use a different fixture and build. Compare clients with the table above.

Windows x64, Ryzen 7 6800H (8 cores), Blood 0.0.23 release build. A separate Node.js 24 process on the same machine returned HTTP/1.1 200 with a two-byte body over keep-alive. All three runs recorded zero errors. These are individual observations. Server cost, OS scheduling, background work and payload size affect the results.

| Profile | Duration | Observed | First request |
| --- | ---: | --- | ---: |
| 8 VUs, immediate reply | 5 s | 268,470 requests, 53,694 req/s | 16.3 ms |
| 20,000/s, 50 in flight | 5 s | 99,987 requests, 19,997.4 req/s, p99 919 us | 13.3 ms |
| 1,000 VUs, 100 ms reply delay | 10 s | 1,000 simultaneous sockets, 88,279 requests | 14.1 ms |

First request measures process launch to the first request header at the server. The executable and OS caches may already be warm. The open-loop request count was 0.013% below target. Latency includes scheduling delay, transport and server time. The last run sampled 15.1 MB working set and 33.2 MB private bytes for the client. Ctrl+C during a separate blocked 1,000-VU run produced a partial report and exited in 14 ms. Long-duration memory stability and other operating systems remain untested.

For up to 64 workers each worker owns a pool. Larger runs share eight HTTP reactors. Redirect-following runs use the standard Blood client and remain subject to the native task carrier limit.

## Repeat the test on Windows

From the repository root, build with `.\windows\build.ps1`. In another terminal start this optional Node.js loopback fixture. It accepts only the bodyless GET workload below. Set `delay` to 100 and restart it before the third run. Stop it with Ctrl+C afterwards.

```powershell
@'
const delay = 0
const response = Buffer.from('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok')
require('node:net').createServer(socket => {
  let buffer = ''
  socket.on('error', () => {})
  socket.on('data', chunk => {
    buffer += chunk.toString()
    let end
    while ((end = buffer.indexOf('\r\n\r\n')) >= 0) {
      buffer = buffer.slice(end + 4)
      if (delay) setTimeout(() => socket.write(response), delay)
      else socket.write(response)
    }
  })
}).listen(18080, '127.0.0.1')
'@ | node
```

Run from the repository root.

```powershell
$url = 'http://127.0.0.1:18080/'
.\bloodforge.exe run $url --no-ui -c 8 -d 5s --min-rps 50000 --error-rate-pct-lt 1
.\bloodforge.exe run $url --no-ui --rate 20000/s --max-in-flight 50 -d 5s --min-rps 19601 --error-rate-pct-lt 1
# Restart the fixture with delay = 100 before this command.
.\bloodforge.exe run $url --no-ui -c 1000 -d 10s --error-rate-pct-lt 1
```

During the third run, sample the client in a separate PowerShell window.

```powershell
Get-Process bloodforge | Select-Object WorkingSet64,PeakWorkingSet64,PrivateMemorySize64
(Get-NetTCPConnection -LocalPort 18080 -State Established).Count
```
