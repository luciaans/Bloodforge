# Contributing to Bloodforge

Start with the [build instructions](README.md#build-from-source). Use the compiler pinned in `package.blood` and keep `package.lock` in version control. Blood is pre-alpha. Confirm syntax against `blood guide`, `blood guide std` and `blood show SYMBOL` before relying on an API.

## Local checks

Run these from the repository root after fetching dependencies.

```powershell
blood check
blood test --frozen
blood lint --frozen
node --test .github/report.test.cjs
.\windows\build.ps1
.\bloodforge.exe run --config examples/health.json --dry-run --seed 42 --no-ui --out report.json
```

Node.js 24 is used for the report action tests. It is optional for the Blood executable. If you edit the workflow, run `actionlint .github/workflows/ci.yml`. Use a temporary SQLite database with `--db` when testing against a populated workspace.

## What to include in a pull request

- Describe the problem, the change and a command that demonstrates the result.
- Add a regression test for changed behavior. Use a fixed seed, an in-memory database or a loopback fixture as appropriate.
- For load scheduling changes, test cancellation, bounded concurrency and the boundary between stages. Check the simulated and live paths.
- For dashboard changes, include screenshots of a completed run and an error case. Check pause, zoom, reset, close and headless mode.
- For changes to reports, check the direct export and saved-run export. Keep old history readable or explain the migration.
- Report the OS, architecture, Blood version, tests run and any remaining gaps. Include hardware and workload details with performance claims.

## Data and automation

Use only local services or targets you have permission to test. Remove credentials, private URLs and personal information from examples, logs and screenshots. Never commit a real history database, generated executable or private benchmark report.

Keep the PR build read-only. The comment job uses trusted base-branch code and handles the PR report as data. Test comment creation and updates with mocks. Never use a real write token for local tests. If changing the seeded baseline, explain the expected difference in the PR.

See the [CI workflow](.github/workflows/ci.yml) and [benchmark fixture](docs/benchmarks.md) for reproducible examples.
