import http from 'k6/http'

export default function () {
  http.get('http://127.0.0.1:' + __ENV.BENCH_PORT + '/health', { timeout: '2s' })
}
