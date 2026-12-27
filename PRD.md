# Product Requirements Document (PRD): Bloodforge

**Versi Dokumen:** 1.0  
**Tanggal:** 2026-12-27  
**Status:** Draft (Siap untuk Review & Inisiasi MVP)  
**Lisensi Target:** MIT License  
**Bahasa Implementasi:** Blood (`blood-lang.org` / `anomalyco/blood`)

---

## 1. Ringkasan Eksekutif & Visi Produk

**Bloodforge** adalah *HTTP load tester & API benchmarker* berbasis **single native binary** yang dilengkapi **Live GPU-Accelerated Dashboard** dan **CI/CD Regression Gate**, dibangun sepenuhnya menggunakan bahasa pemrograman **Blood** dengan **zero `unsafe`**, **tanpa Garbage Collector (GC)**, dan **tanpa runtime eksternal**.

Visi Bloodforge adalah menghadirkan tool benchmarking open-source yang menggabungkan:
1. **Kecepatan & presisi instrumen level sistem** (setara `wrk`/`oha`, bebas *GC pause* yang merusak pengukuran `p99`/`p99.9`).
2. **Observabilitas visual instan 60–120fps** langsung dari binary yang sama (tanpa harus menyusun stack Docker + Prometheus + Grafana atau menjalankan Electron yang boros RAM).
3. **Reliabilitas yang diverifikasi secara formal**: memakai *typed effects* (`needs`/`provide`) untuk simulasi deterministik offline dan *built-in model checker* (`verify`) untuk membuktikan scheduler bebas deadlock sebelum kode dirilis.

---

## 2. Latar Belakang & Pernyataan Masalah

Di ekosistem open-source saat ini, developer dan SRE sering dihadapkan pada kompromi yang tidak ideal saat menguji performa HTTP/API:

| Tool Saat Ini | Kekuatan | Kesenjangan / Masalah |
| :--- | :--- | :--- |
| **`wrk` / `hey` / `oha`** | Ringan, single-binary, cepat. | Minim visualisasi historis/interaktif; tidak ada *built-in diff* antar run; fitur skenario & CI gate terbatas. |
| **`k6`** | Skenario JS fleksibel, dukungan threshold CI. | Membutuhkan runtime JS; visualisasi live butuh integrasi eksternal (Grafana/InfluxDB); *overhead* memori per VU lebih tinggi. |
| **`JMeter` / `Locust`** | Kaya fitur, UI/Web UI tersedia. | Berat (JVM/Python), *GC pause* / GIL dapat mendistorsi metrik latensi ekor (`p99`/`p99.9`), lambat saat startup. |

Selain itu, banyak tool load testing mengalami masalah klasik:
- **Coordinated Omission:** Generator beban *closed-loop* melambat ketika server melambat, sehingga hasil `p99` tampak jauh lebih baik daripada kenyataan.
- **Observer Effect:** UI/logging yang berjalan di thread yang sama atau mengalokasikan memori secara agresif mengganggu akurasi pengukuran latensi.
- **Sulit Diuji di CI Tanpa Server Nyata:** Logika scheduler, backoff, dan threshold gate sulit diuji secara deterministik di unit test.

---

## 3. Proposisi Nilai & Inovasi Berbasis Blood

Bloodforge memanfaatkan fitur unik Blood yang tidak tersedia secara menyatu di bahasa lain:

1. **Zero-GC, Zero-`unsafe`, Sub-Second Incremental Build:**
   Tidak ada jeda GC yang mengotori tail latency (`p99`/`p99.9`), dan seluruh binary dikompilasi ke native machine code dengan keamanan memori compile-time tanpa anotasi lifetime `'a`.
2. **Built-in GPU-Accelerated Native UI (60–120fps):**
   Dashboard real-time terintegrasi langsung di binary tanpa Electron, Chromium, atau web server lokal. Startup instan dan jejak RAM minimal.
3. **Typed Effects (`needs` / `provide`) untuk Deterministic Dry-Run:**
   Engine request mendeklarasikan dependensi `needs { std.sys.Clock, ... }`. Dengan blok `provide`, Bloodforge dapat menjalankan mode **dry-run/simulasi deterministik** secara offline (mock jaringan & waktu) untuk memvalidasi skenario dan CI pipeline.
4. **Built-in Model Checker (`verify`) untuk Scheduler & Concurrency:**
   Logika kritis—seperti token bucket *open-loop*, *graceful cancellation*, dan *state transition* runner—diverifikasi secara formal menggunakan `verify.spec` agar bebas deadlock dan race condition.
5. **Structured Concurrency:**
   Setiap stage beban berjalan dalam scope konkuren terstruktur; pembatalan (`Ctrl+C`, timeout, atau fail-fast) dijamin membersihkan seluruh worker sebelum fungsi kembali.
6. **Batteries-Included (`@derive(std.Json)`, `@derive(sql.Row)`):**
   Serialisasi laporan JSON, CLI parsing, dan penyimpanan riwayat benchmark ke SQLite lokal menggunakan macro bawaan Blood tanpa ratusan dependensi pihak ketiga.

---

## 4. Target Pengguna & Persona

1. **Backend / API Engineer:**
   Ingin menguji endpoint lokal atau staging dengan cepat (`bloodforge run http://localhost:8080/api`) sambil melihat grafik latensi dan error secara real-time.
2. **SRE / DevOps Engineer:**
   Butuh mengukur *tail latency* (`p95`/`p99`/`p99.9`) di bawah beban *open-loop* (constant arrival rate) dan membandingkan performa sebelum vs sesudah optimasi (`bloodforge diff`).
3. **Open-Source Maintainer:**
   Ingin memasang *performance regression gate* otomatis di GitHub Actions dengan satu binary ringan, tanpa perlu setup database time-series eksternal, dan menempelkan ringkasan Markdown ke PR.
4. **Kontributor Ekosistem Blood:**
   Mencari proyek referensi idiomatik yang mendemonstrasikan gabungan `ui`, `http`, `sql`, `verify`, dan `needs`/`provide` di dunia nyata.

---

## 5. Ruang Lingkup (Scope & Non-Goals)

### In-Scope (MVP s.d. v1.0)
- CLI tunggal untuk menjalankan load test HTTP/1.1, melihat history, membandingkan dua run (`diff`), dan mengekspor laporan.
- Dua model beban: **Closed-Loop (Virtual Users)** dan **Open-Loop (Constant Arrival Rate)**.
- Live GPU-accelerated native dashboard dengan opsi `--no-ui` untuk mode headless/CI.
- Bounded-memory HDR Histogram untuk metrik latensi presisi tinggi.
- Penyimpanan riwayat lokal menggunakan SQLite bawaan.
- Threshold evaluation dengan exit code standar untuk CI/CD.
- Mode `--dry-run` deterministik berbasis `provide` mock effects dan suite verifikasi `verify`.

### Out-of-Scope / Non-Goals (Sengaja Dibatasi)
- **Tidak untuk Pengujian TLS/HTTPS Kritis Produksi di Fase Pre-Alpha:** Sesuai status resmi Blood pre-alpha, modul kriptografi/TLS bawaan Blood belum diaudit keamanannya. Target utama Bloodforge pada fase awal adalah pengujian **HTTP lokal, staging internal, atau di balik reverse proxy/tunnel tepercaya**. Dukungan HTTPS penuh baru akan diaktifkan secara default setelah TLS Blood diaudit atau di-wrap dengan layer yang tervalidasi.
- **Bukan Distributed Multi-Node Cluster (Fase Awal):** MVP fokus memaksimalkan satu mesin native secara optimal; koordinasi multi-node tidak masuk cakupan v1.0.
- **Bukan Full Browser Recording / Scripting Engine JS:** Skenario didefinisikan lewat CLI flags atau file konfigurasi deklaratif (JSON/TOML), bukan runtime scripting dinamis seperti JavaScript/Lua.

---

## 6. Persyaratan Fungsional

### FR-01: CLI Quick Run & Scenario Configuration
- Pengguna dapat menjalankan benchmark dengan satu perintah URL atau file skenario (`--config scenario.json`).
- **Kriteria Penerimaan:**
  - `bloodforge run <url> -c 50 -d 30s` langsung mengeksekusi benchmark tanpa file konfigurasi.
  - Flag CLI dapat menimpa (*override*) nilai di file skenario.
  - Konfigurasi yang tidak valid (durasi negatif, URL invalid, threshold salah) ditolak sebelum test dimulai dengan pesan error jelas dan exit code `1`.

### FR-02: Load Profiles (Closed-Loop & Open-Loop)
- Mendukung mode **Closed-Loop (`--vus N`)** di mana N worker mengirim request berurutan secepat mungkin (opsional dengan `--think-time`).
- Mendukung mode **Open-Loop (`--rate R/s`)** di mana request dijadwalkan pada laju kedatangan konstan agar bebas *coordinated omission*.
- Mendukung **Multi-Stage Profiles**: `ramp-up`, `sustain`, `spike`, dan `ramp-down`.
- **Kriteria Penerimaan:**
  - Pada mode open-loop, deviasi laju penjadwalan target tetap akurat (< 2% drift pada kapasitas CPU yang memadai).
  - Pembatalan via `SIGINT` (`Ctrl+C`) menghentikan seluruh worker secara bersih dalam < 500ms dan tetap mencetak ringkasan metrik parsial.

### FR-03: HTTP Request Engine
- Mendukung metode `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`.
- Mendukung custom headers (`-H`), request body inline atau dari file (`--body-file`), *connection pooling* (`keep-alive`), per-request timeout, dan kebijakan redirect (`--max-redirects`).
- **Kriteria Penerimaan:**
  - Connection pool digunakan ulang per worker untuk menghindari kehabisan ephemeral port.
  - Timeout per-request tercatat sebagai kategori error terpisah (`Timeout`), tidak memblokir keseluruhan test.

### FR-04: Live GPU-Accelerated Dashboard
- Saat dijalankan tanpa `--no-ui`, Bloodforge membuka jendela GPU native yang menampilkan:
  - **KPI Cards:** Elapsed time, Current RPS, Total Requests, Active VUs/Queue, Error Rate (%).
  - **Time-Series Chart:** Grafik RPS vs Latensi (`p50`, `p95`, `p99`) per detik secara real-time.
  - **Latency Distribution:** Bar/histogram distribusi latensi dari HDR Histogram.
  - **Status & Error Breakdown:** Proporsi `2xx`, `3xx`, `4xx`, `5xx`, `Timeout`, `ConnError`, plus stream 10 error unik terbaru.
  - **Kontrol Interaktif:** Tombol/shortcut Pause/Resume chart, Reset zoom, dan Stop test cleanly.
- **Kriteria Penerimaan:**
  - Rendering UI berjalan stabil di 60–120fps dan terisolasi dari worker thread sehingga tidak menambah latensi request.
  - Flag `--no-ui` menonaktifkan jendela GPU sepenuhnya dan menampilkan progress ringkas di terminal (cocok untuk SSH/CI).

### FR-05: Metric Engine & Bounded-Memory HDR Histogram
- Menghitung total request, throughput (req/s, bytes/s), error rate, min, mean, max, dan persentil `p50`, `p90`, `p95`, `p99`, `p99.9`.
- **Kriteria Penerimaan:**
  - Penggunaan memori metrik konstan (*bounded*) tidak peduli apakah benchmark berjalan 10 detik atau 24 jam (tidak menyimpan array mentah semua timestamp).
  - Setiap bucket time-series (resolusi 1 detik) diagregasi secara inkremental.

### FR-06: Thresholds & CI/CD Regression Gate
- Pengguna dapat mendefinisikan batas lulus (*assertions*), misalnya: `p99 < 120ms`, `error_rate < 0.5%`, `rps >= 2000`.
- **Kriteria Penerimaan:**
  - Exit code `0`: Benchmark selesai dan seluruh threshold terpenuhi.
  - Exit code `1`: Kesalahan konfigurasi atau kegagalan runtime internal.
  - Exit code `2`: Benchmark selesai, tetapi minimal satu threshold dilanggar (detail pelanggaran dicetak ke `stderr` dan laporan).

### FR-07: Local Run History & Diff Engine
- Setiap run otomatis tersimpan ke database SQLite lokal (`.bloodforge/history.db` atau path custom `--db`).
- Perintah `bloodforge history` menampilkan daftar run terakhir; `bloodforge diff <run_a> <run_b>` membandingkan dua run secara side-by-side.
- **Kriteria Penerimaan:**
  - `diff` menampilkan delta absolut & persentase untuk RPS, `p50`, `p95`, `p99`, dan `error_rate`, lengkap dengan indikator regresi/perbaikan.

### FR-08: Export & Shareable Reports
- Mendukung ekspor ke format **JSON** (machine-readable), **CSV** (time-series), **Markdown** (siap ditempel ke GitHub PR comment), dan **HTML** (single-file standalone report).
- **Kriteria Penerimaan:**
  - File ekspor valid secara skema dan dapat dihasilkan baik langsung saat `run` (`--out report.md`) maupun pasca-run via `bloodforge export <run_id> --format md`.

### FR-09: Deterministic Dry-Run & Simulation Mode
- Flag `--dry-run` mengganti effect `Net` dan `Clock` nyata dengan mock deterministik menggunakan `provide`.
- **Kriteria Penerimaan:**
  - Dengan `--seed` yang sama, `--dry-run` menghasilkan jumlah request, jadwal stage, dan evaluasi threshold yang 100% identik di setiap eksekusi.

### FR-10: Formal Verification Suite
- Menyertakan test suite `verify` untuk membuktikan properti state-machine internal:
  - Transisi stage tidak pernah melompati atau mengulang stage setelah `Completed`/`Aborted`.
  - Token bucket / rate scheduler tidak pernah melebihi batas *in-flight* maksimum atau mengalami integer underflow.
  - Pembatalan scope selalu mencapai state terminal `Drained`.

---

## 7. Persyaratan Non-Fungsional (NFR)

| Kategori | Target / Batasan |
| :--- | :--- |
| **Performa Engine** | Mampu menghasilkan minimal >= 50.000 req/s pada loopback HTTP/1.1 lokal (hardware modern 8-core) dengan overhead CPU generator minimal. |
| **Efisiensi Memori** | Footprint memori steady-state < 64 MB untuk 1.000 VUs tanpa pertumbuhan linear terhadap durasi test. |
| **Isolasi UI** | Loop render GPU UI berjalan terpisah dengan frame budget <= 8ms (120fps) atau <= 16ms (60fps), menggunakan snapshot read-only periodik (mis. tiap 100ms). |
| **Keamanan Memori** | 0 blok `unsafe` di seluruh codebase Bloodforge. |
| **Portabilitas** | Target utama: **Linux (x86-64 / arm64)** dan **macOS (Apple Silicon)**. Target sekunder: **Windows** (via WSL2 direkomendasikan selama toolchain Windows Blood masih eksperimental). |
| **Waktu Startup** | Cold start CLI hingga request pertama < 50ms (mode `--no-ui`). |

---

## 8. Arsitektur Teknis & Desain Modul (Idiomatik Blood)

### Diagram Aliran Data & Isolasi Komponen

```mermaid
flowchart TD
    CLI["CLI & Config Parser (@derive std.Json)"] --> Orchestrator["Scenario Orchestrator (Structured Concurrency)"]
    Orchestrator -->|"needs { Net, Clock }"| ModeSwitch{"Live atau --dry-run?"}
    ModeSwitch -->|"Live"| LiveLayer["Live Net & Clock Layer"]
    ModeSwitch -->|"--dry-run"| MockLayer["Mock Net & Clock (provide)"]
    LiveLayer --> Workers["Worker Pool / Open-Loop Scheduler"]
    MockLayer --> Workers
    Workers -->|"Sample Latency & Status"| Aggregator["Metric Aggregator & HDR Histogram"]
    Aggregator -->|"Snapshot Tiap 100ms"| GPU["GPU Native UI (ui.Cmds)"]
    Aggregator -->|"Akhir Run"| Gate["Threshold Evaluator (Exit 0/1/2)"]
    Aggregator -->|"Persist"| SQLite["SQLite Store (@derive sql.Row)"]
    SQLite --> DiffExport["Diff Engine & Exporter (MD/JSON/CSV/HTML)"]
```

### Struktur Direktori yang Diusulkan

```text
Bloodforge/
├── Blood.toml                  # Manifest package & dependencies
├── PRD.md                      # Dokumen PRD ini
├── src/
│   ├── main.blood              # Entry point CLI & routing subcommand
│   ├── config.blood            # Schema skenario, CLI args, threshold parser
│   ├── effects.blood           # Abstraksi capability (HttpClient, Clock) + Mock layers
│   ├── scheduler.blood         # Closed-loop VU & Open-loop rate scheduler
│   ├── metrics.blood           # Bounded HDR Histogram & time-series bucket aggregator
│   ├── gate.blood              # Evaluator threshold & exit code mapping
│   ├── storage.blood           # SQLite persistence (@derive(sql.Row)) & diff engine
│   ├── exporter.blood          # Generator JSON, CSV, Markdown, HTML
│   └── ui/
│       ├── app.blood           # State & update loop (ui.Cmds<Msg>)
│       └── charts.blood        # Komponen GPU chart (RPS, p50/p95/p99, histogram)
└── tests/
    ├── scheduler_verify.blood  # Formal model checking via verify.spec
    ├── metrics_prop.blood      # Property-based tests untuk HDR Histogram
    └── dry_run_test.blood      # Deterministic test dengan provide { Mock }
```

### Sketsa Pola Kode Idiomatik Blood

#### 1. Typed Effects untuk Isolasi Jaringan & Waktu
```blood
@derive(std.Json, Eq, Show)
struct Sample {
    latency_us: u64,
    status: u16,
    ok: bool,
}

fn execute_once(url: str, timeout_ms: u64) -> Sample
    needs { std.sys.Clock, HttpTransport }
    fails { RequestError }
{
    let start = std.sys.Clock.now_monotonic_us()
    let status = HttpTransport.send_get(url, timeout_ms)?
    let elapsed = std.sys.Clock.now_monotonic_us() - start
    Sample {
        latency_us: elapsed,
        status: status,
        ok: status >= 200 and status < 400,
    }
}
```

#### 2. Pengujian Deterministik dengan `provide`
```blood
test "dry-run scheduler produces deterministic sample count" {
    provide {
        std.sys.Clock.Mock,
        HttpTransport.Mock,
    } {
        // Seluruh request berjalan instan & deterministik tanpa socket nyata
        let summary = run_scenario(default_test_scenario())?
        assert summary.total_requests == 1000
    }
}
```

#### 3. Model Checking State Machine dengan `verify`
```blood
test "runner never leaks active workers after abort" {
    let init = RunnerState { phase: Phase.Idle, active_workers: 0 }
    let model = verify.spec<RunnerState, Step, Action>(init)
    let report = model.try_explore(.{ name: "runner-lifecycle" })

    assert report.verdict is verify.Proof.Proved { .. }
}
```

#### 4. GPU Native UI State Loop
```blood
fn on(mut s: UiState, move msg: Msg, move cmds: ui.Cmds<Msg>) -> ui.Cmds<Msg> {
    match msg {
        Msg.SnapshotTick(snap) => {
            s.push_point(snap)
            cmds
        }
        Msg.TogglePause => {
            s.paused = not s.paused
            cmds
        }
        Msg.RequestStop => {
            s.stopping = true
            cmds
        }
    }
}
```

---

## 9. Desain CLI & Contoh Konfigurasi

### Daftar Perintah Utama

```bash
# 1. Quick run dengan GPU Dashboard live
bloodforge run http://localhost:8080/health -c 100 -d 30s

# 2. Open-loop benchmark (anti coordinated omission) + headless CI mode
bloodforge run --config ./load/checkout.json --no-ui --out ./report.md

# 3. Dry-run deterministik tanpa menyentuh jaringan nyata
bloodforge run --config ./load/checkout.json --dry-run --seed 42

# 4. Lihat riwayat & bandingkan dua benchmark
bloodforge history --limit 10
bloodforge diff run_01J9A run_01J9B

# 5. Ekspor ulang hasil run lama ke format lain
bloodforge export run_01J9B --format html --out ./report.html
```

### Contoh File Skenario (`checkout.json`)

```json
{
  "name": "checkout-api-stress",
  "target": {
    "method": "POST",
    "url": "http://127.0.0.1:8080/api/v1/checkout",
    "headers": {
      "Content-Type": "application/json",
      "X-Load-Test": "bloodforge"
    },
    "body_file": "./payloads/order.json",
    "timeout_ms": 2000
  },
  "load": {
    "mode": "open_loop",
    "stages": [
      { "duration": "15s", "target_rps": 500 },
      { "duration": "60s", "target_rps": 2000 },
      { "duration": "15s", "target_rps": 0 }
    ],
    "max_in_flight": 1000
  },
  "thresholds": {
    "p95_ms_lt": 80,
    "p99_ms_lt": 150,
    "error_rate_pct_lt": 0.5,
    "min_rps": 1800
  }
}
```

### Contoh Output Markdown untuk PR Comment

```markdown
### Bloodforge Benchmark Report: `checkout-api-stress`
- **Status Gate:** PASS (Exit 0)
- **Mode:** Open-Loop | **Duration:** 90s | **Total Requests:** 135,000
- **Throughput:** 1,500.0 req/s (Peak: 2,004 req/s) | **Error Rate:** 0.02%
- **Latency:** `p50` 12.4ms | `p95` 48.1ms | `p99` 102.7ms | `p99.9` 141.0ms

| Threshold | Target | Actual | Result |
| :--- | :--- | :--- | :--- |
| `p95` latency | < 80ms | 48.1ms | PASS |
| `p99` latency | < 150ms | 102.7ms | PASS |
| Error rate | < 0.5% | 0.02% | PASS |
```

---

## 10. Skema Penyimpanan Lokal (SQLite)

Dipetakan menggunakan `@derive(sql.Row)`:

1. **`runs`**
   - `id` (TEXT PK), `name` (TEXT), `target_url` (TEXT), `mode` (TEXT), `started_at` (INTEGER), `duration_ms` (INTEGER), `total_requests` (INTEGER), `error_count` (INTEGER), `rps_avg` (REAL), `p50_us` (INTEGER), `p95_us` (INTEGER), `p99_us` (INTEGER), `p999_us` (INTEGER), `gate_passed` (INTEGER), `config_json` (TEXT).
2. **`timeseries_buckets`**
   - `run_id` (TEXT FK), `sec_offset` (INTEGER), `rps` (REAL), `errors` (INTEGER), `p50_us` (INTEGER), `p95_us` (INTEGER), `p99_us` (INTEGER).
3. **`histogram_buckets`**
   - `run_id` (TEXT FK), `upper_bound_us` (INTEGER), `count` (INTEGER).
4. **`error_samples`**
   - `run_id` (TEXT FK), `category` (TEXT), `message` (TEXT), `count` (INTEGER).

---

## 11. Strategi Pengujian & Verifikasi

1. **Formal Verification (`blood test` + `verify`):**
   Membuktikan *invariants* pada state machine scheduler (transisi stage, batas `max_in_flight`, dan jaminan pembersihan worker saat abort).
2. **Property-Based Testing:**
   Menguji HDR Histogram terhadap kumpulan sampel acak dengan automated shrinking untuk memastikan `min <= p50 <= p95 <= p99 <= p99.9 <= max` dan tidak terjadi overflow.
3. **Deterministic Effect Testing (`provide`):**
   Menguji seluruh pipeline eksekusi (`run` -> `gate` -> `exporter`) secara offline dalam hitungan milidetik menggunakan mock `Clock` dan `HttpTransport`.
4. **Local Integration Benchmark:**
   Menjalankan target HTTP server lokal ringan di test suite untuk memvalidasi akurasi connection pooling, timeout, dan exit code CI.

---

## 12. Roadmap Pengembangan Bertahap

### Fase 1: MVP — Headless CLI & Verified Core (Minggu 1–3)
- Setup project `Blood.toml` & struktur modul.
- Implementasi CLI parser, HTTP/1.1 client pool, Closed-loop & Open-loop scheduler.
- Bounded HDR Histogram + Threshold Gate (exit code `0/1/2`).
- Mode `--dry-run` (`provide`) dan formal verification `verify` untuk scheduler.
- Ekspor JSON & Markdown.

### Fase 2: Live GPU Dashboard & SQLite Diff Engine (Minggu 4–6)
- Implementasi jendela GPU UI (`ui.Cmds<Msg>`) dengan snapshot lock-free tiap 100ms.
- Grafik live RPS, multi-percentile latency (`p50`/`p95`/`p99`), HDR bar chart, dan error stream.
- Penyimpanan SQLite (`@derive(sql.Row)`), perintah `history` dan `diff <runA> <runB>`.

### Fase 3: Ekosistem OSS & Polish (Minggu 7–9)
- Multi-stage scenario profiles (`ramp-up`, `spike`, `ramp-down`) dan ekspor standalone HTML/CSV.
- Template GitHub Action resmi (`bloodforge-action`) yang otomatis komentar hasil benchmark & diff ke Pull Request.
- Dokumentasi kontributor, benchmark perbandingan melawan `oha` & `k6`, dan rilis `v0.1.0`.

---

## 13. Risiko, Batasan Blood Pre-Alpha & Mitigasi

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| **Breaking changes compiler Blood** (pre-1.0) | Kode gagal kompilasi saat upgrade versi `blood`. | Pin versi toolchain Blood di README & CI; isolasi penggunaan stdlib di modul adapter tipis (`effects.blood`, `storage.blood`). |
| **Ownership checker gaps** (pre-alpha) | Potensi edge-case bug memori tidak tertangkap di compile time. | Hindari pola pointer/aliasing kompleks; gunakan structured concurrency dengan ownership data yang sederhana dan jalankan stress test berdurasi panjang. |
| **TLS/Crypto Blood belum diaudit** | Risiko keamanan jika dipakai mengetes endpoint HTTPS sensitif/produksi. | Fokuskan rilis awal pada HTTP lokal/internal; beri peringatan eksplisit di CLI & dokumentasi bila target memakai TLS. |
| **Dukungan Windows masih eksperimental** | Kontributor Windows bisa mengalami kendala kompilasi/UI. | Prioritaskan CI pada Linux & macOS; dokumentasikan workflow **WSL2** sebagai jalur resmi untuk pengguna Windows. |

---

## 14. Metrik Keberhasilan Open Source

- **Teknis:** Overhead latensi generator < 1ms pada 20.000 req/s lokal; 100% suite `verify` dan property test lulus; 0 blok `unsafe`.
- **Adopsi OSS:** Binary release siap pakai (Linux/macOS), minimal 1 GitHub Action template yang langsung bisa dipakai repo lain, dan laporan benchmark transparan dibanding `oha`/`k6`.
- **Developer Experience:** Kontributor baru bisa menjalankan `blood check`, `blood test`, dan simulasi `--dry-run` dari nol dalam waktu < 5 menit.
