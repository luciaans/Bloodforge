# Bloodforge release notes

## 0.1.0 — Windows x64

First public release. The Windows executable is unsigned. The package is intended for local and authorized internal HTTP testing.

### Included

- HTTP/1.1 closed-loop and open-loop benchmarking, staged rate changes and deterministic simulations.
- A Direct3D 12 dashboard with live throughput, selectable latency curves, response codes and errors.
- SQLite history, run comparisons, and JSON, Markdown, CSV and standalone HTML exports.
- Threshold checks for error percentage, throughput and latency. Exit code 2 means a configured threshold failed.
- A Windows executable, example scenarios, offline documentation and third-party notices. The source repository also contains the GitHub reporting action and a reproducible comparison with oha and k6.

### First run

Extract the complete ZIP, open PowerShell in the extracted directory and run the following.

```powershell
.\bloodforge.exe run --config examples/stages.json --dry-run --seed 42
```

Expect 120 simulated requests. Press Space to pause the globe and Esc to close the dashboard. Use `--no-ui` for unattended runs. See [README.md](README.md) for live HTTP testing, thresholds and history.

### Limitations

- No HTTPS or HTTP/2. Do not send private credentials in plain HTTP.
- The Windows build uses the Microsoft Visual C++ x64 runtime. The dashboard requires Direct3D 12.
- Blood 0.0.23 is experimental. Linux, macOS and prolonged load tests have not been validated.
- A passing result means configured limits passed. Set an error threshold explicitly.
- History is stored under `.bloodforge` in the current working directory. Choose a writable location.
